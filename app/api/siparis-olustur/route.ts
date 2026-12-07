import { NextRequest, NextResponse } from 'next/server'
import crypto from 'crypto'
import { createClient } from '@supabase/supabase-js'
import { musterionayHTML, adminBildirimHTML } from '@/lib/email'
import { sendEmail } from '@/lib/send-email'
import { siparisOlusturSchema } from '@/lib/api-schemas'
import { rateLimit } from '@/lib/rate-limit'
import { getClientIp } from '@/lib/request-ip'
import { calculateCouponDiscount, isCouponAlreadyUsedByUser } from '@/lib/coupon-helper'
import { calculateShippingFee } from '@/lib/shipping'
import { isQuoteOnlyProduct } from '@/lib/distributor-rules'
import { getSiteUrl } from '@/lib/site-url'
import { resolveStock, deductSescimStock } from '@/lib/product-stock'
import { DEFAULT_KUR, getKur } from '@/lib/kur'
import { getProductVariantsMap, validateVariantSelections } from '@/lib/product-variants'

const supabaseAdmin = () =>
  createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, {
    auth: { autoRefreshToken: false, persistSession: false },
  })

const akdagAdmin = () =>
  createClient(process.env.NEXT_PUBLIC_AKDAG_SUPABASE_URL!, process.env.AKDAG_SERVICE_ROLE_KEY!, {
    auth: { autoRefreshToken: false, persistSession: false },
  })

export async function POST(req: NextRequest) {
  try {
    const ip = getClientIp(req)
    if (!(await rateLimit(`siparis:${ip}`, 15, 60_000))) {
      return NextResponse.json({ error: 'Çok fazla istek. Lütfen bir dakika sonra deneyin.' }, { status: 429 })
    }

    const raw = await req.json()
    const parsed = siparisOlusturSchema.safeParse(raw)
    if (!parsed.success) {
      console.error('[siparis-olustur] Zod validation error:', parsed.error.format())
      const firstIssue = parsed.error.issues[0]
      const field = firstIssue?.path?.join('.') || 'form'
      const msg = firstIssue?.message || 'Geçersiz veri'
      return NextResponse.json({ 
        error: `Geçersiz veri (${field}: ${msg})`, 
        details: parsed.error.flatten() 
      }, { status: 400 })
    }

    const {
      user_id,
      urunler,
      toplam_tutar,
      ad_soyad,
      email,
      telefon,
      notlar,
      odeme_tipi,
      teslimat_tipi,
      fatura_tipi,
      firma_unvani,
      vergi_dairesi,
      vergi_no,
      teslimat_adresi,
      kupon_kodu,
      indirim_tutari,
      previous_siparis_no,
    } = parsed.data

    const db = supabaseAdmin()
    const akdagDb = akdagAdmin()

    // 1. Döviz kurlarını doğrudan ortak önbellekten al (sunucu içi döngüsel HTTP çağrısı kaldırıldı)
    const kurData = await getKur().catch(() => DEFAULT_KUR)
    const dolarKuru = kurData.USD || DEFAULT_KUR.USD
    const euroKuru = kurData.EUR || DEFAULT_KUR.EUR

    const kurObj = { USD: dolarKuru, EUR: euroKuru }

    // 2. Sepetteki ürünlerin veritabanından yetkili gerçek fiyatlarını çek
    const rawUrunIds = urunler.map((u) => u.urun_id).filter((id): id is string => Boolean(id))
    const urunIds = Array.from(new Set(rawUrunIds))
    if (urunIds.length === 0) {
      return NextResponse.json({ error: 'Sepette geçerli ürün bulunamadı' }, { status: 400 })
    }

    const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
    const uuidIds = urunIds.filter((id) => uuidRegex.test(id))
    const slugIds = urunIds.filter((id) => !uuidRegex.test(id))

    const [akdagUuidRes, akdagSlugRes, sescimUuidRes, sescimSlugRes] = await Promise.all([
      uuidIds.length > 0
        ? akdagDb.from('urunler').select('id, slug, ad, kategori, alt_kategori, fiyat, indirimli_fiyat, para_birimi, stok_durumu, stok_adedi, marka').in('id', uuidIds)
        : Promise.resolve({ data: [] as any[], error: null }),
      slugIds.length > 0
        ? akdagDb.from('urunler').select('id, slug, ad, kategori, alt_kategori, fiyat, indirimli_fiyat, para_birimi, stok_durumu, stok_adedi, marka').in('slug', slugIds)
        : Promise.resolve({ data: [] as any[], error: null }),
      uuidIds.length > 0
        ? db.from('urunler').select('id, slug, ad, kategori:kategori_id, alt_kategori:alt_kategori_id, fiyat, indirimli_fiyat, sescim_fiyat, sescim_indirimli_fiyat, para_birimi, stok_durumu, stok_adedi, marka').in('id', uuidIds)
        : Promise.resolve({ data: [] as any[], error: null }),
      slugIds.length > 0
        ? db.from('urunler').select('id, slug, ad, kategori:kategori_id, alt_kategori:alt_kategori_id, fiyat, indirimli_fiyat, sescim_fiyat, sescim_indirimli_fiyat, para_birimi, stok_durumu, stok_adedi, marka').in('slug', slugIds)
        : Promise.resolve({ data: [] as any[], error: null }),
    ])

    // Akdağ ana ürün kataloğudur ve fiziksel depo stoğunu taşır.
    // Akdağ'da bulunan ürünler temel katalog ve stok için KESİNLİKLE önceliklidir:
    const dbProductMap = new Map<string, any>()
    ;(akdagUuidRes.data || []).forEach((p: any) => dbProductMap.set(p.id, { ...p, kaynak: 'akdag' }))
    ;(akdagSlugRes.data || []).forEach((p: any) => dbProductMap.set(p.id, { ...p, kaynak: 'akdag' }))

    // Sescim'e özel bağımsız ürünleri yalnızca Akdağ'da hiç yoksa ekle
    ;(sescimUuidRes.data || []).forEach((p: any) => {
      if (!dbProductMap.has(p.id)) dbProductMap.set(p.id, { ...p, kaynak: 'sescim' })
    })
    ;(sescimSlugRes.data || []).forEach((p: any) => {
      if (!dbProductMap.has(p.id)) dbProductMap.set(p.id, { ...p, kaynak: 'sescim' })
    })

    const dbProducts = Array.from(dbProductMap.values())

    if (dbProducts.length === 0) {
      console.error('[siparis-olustur] dbProducts empty for urunIds:', urunIds, {
        akdagErr: akdagUuidRes.error || akdagSlugRes.error,
        sescimErr: sescimUuidRes.error || sescimSlugRes.error
      })
      return NextResponse.json({
        error: 'Sepetinizdeki ürünün güncel fiyatı doğrulanamadı. Lütfen sepeti temizleyip ürünü tekrar sepete ekleyiniz.'
      }, { status: 400 })
    }

    // Sescim fiyat, aktif flaş indirim ve özel stok atamalarını ürünlerin gerçek UUID'leri üzerinden çek
    const allResolvedUuids = Array.from(new Set([...dbProducts.map((p: any) => p.id), ...uuidIds]))
    const { getSescimPricingMap } = await import('@/lib/sescim-pricing')
    const [sescimFiyatlarMap, variantsMap] = await Promise.all([
      getSescimPricingMap(allResolvedUuids),
      getProductVariantsMap(),
    ])

    // Ürünlerin gerçek fiyatlarını hesapla ve doğrulanmış sepet dizisini oluştur
    // Fiyat Hiyerarşisi:
    // 1. Öncelik: sescim_fiyat (veya sescim_indirimli_fiyat)
    // 2. Öncelik: fiyat (liste satış fiyatı) - Bayi fiyatı ASLA kullanılmaz
    let serverAraToplam = 0
    const verifiedUrunler: any[] = []
    const requestedQtyByProductId = new Map<string, number>()

    for (const item of urunler) {
      const dbProd = dbProducts.find((p) => p.id === item.urun_id || p.slug === item.urun_id)
      if (!dbProd) {
        return NextResponse.json({ error: `Ürün bulunamadı: ${item.ad}` }, { status: 400 })
      }

      const sescimPricing = sescimFiyatlarMap.get(dbProd.id)
      const quoteOnly = isQuoteOnlyProduct({
        marka: dbProd.marka,
        ad: dbProd.ad,
        fiyat_sorunuz: sescimPricing?.fiyat_sorunuz === true,
        fiyat_acik: sescimPricing?.fiyat_acik === true,
      })

      if (quoteOnly) {
        return NextResponse.json({
          error: `"${dbProd.ad}" distribütör kuralları gereği doğrudan internet üzerinden satılamaz. Lütfen fiyat teklifi alınız.`
        }, { status: 400 })
      }

      // Stok Doğrulama: Sescim'e özel ayrılan stok varsa onu, yoksa Akdağ stoğunu kontrol et
      // Aynı ürünün farklı varyantları sepette ayrı satırlarda olabileceğinden toplam adedi ürün bazında birleştir
      const stockInfo = resolveStock({
        stok_durumu: dbProd.stok_durumu,
        stok_adedi: dbProd.stok_adedi,
        kritik_stok: dbProd.kritik_stok,
        sescim_stok: sescimPricing?.sescim_stok,
        sescim_stok_durumu: sescimPricing?.sescim_stok_durumu,
      })

      if (stockInfo.isTukendi) {
        return NextResponse.json({
          error: `"${dbProd.ad}" tükendiği için sipariş verilemez.`
        }, { status: 400 })
      }

      const totalProductQty = (requestedQtyByProductId.get(dbProd.id) || 0) + item.adet
      requestedQtyByProductId.set(dbProd.id, totalProductQty)

      if (!stockInfo.isSipariseGore && stockInfo.adet !== null && totalProductQty > stockInfo.adet) {
        return NextResponse.json({
          error: `"${dbProd.ad}" için toplam sipariş adedi (${totalProductQty}) mevcut stoku (${stockInfo.adet} adet) aşıyor.`
        }, { status: 400 })
      }

      const pb = dbProd.para_birimi || 'TRY'
      const indirimPB = sescimPricing?.sescim_indirimli_fiyat_pb || pb

      // 1. Liste / Normal Fiyatı (TL'ye çevrilmiş)
      const rawNormal = sescimPricing?.sescim_fiyat ?? dbProd.sescim_fiyat ?? dbProd.fiyat ?? 0
      let normalPriceTL = Number(rawNormal)
      if (pb === 'USD') normalPriceTL = Math.ceil(normalPriceTL * kurObj.USD)
      else if (pb === 'EUR') normalPriceTL = Math.ceil(normalPriceTL * kurObj.EUR)
      else normalPriceTL = Math.ceil(normalPriceTL)

      // 2. İndirimli Fiyat (Flaş indirim, outlet veya özel indirim)
      const rawDiscount = sescimPricing?.sescim_indirimli_fiyat ?? dbProd.sescim_indirimli_fiyat ?? dbProd.indirimli_fiyat ?? null
      let discountPriceTL: number | null = null
      if (rawDiscount !== null && rawDiscount !== undefined && Number(rawDiscount) > 0) {
        let dTL = Number(rawDiscount)
        if (indirimPB === 'USD') dTL = Math.ceil(dTL * kurObj.USD)
        else if (indirimPB === 'EUR') dTL = Math.ceil(dTL * kurObj.EUR)
        else dTL = Math.ceil(dTL)

        if (dTL > 0 && normalPriceTL > 0 && dTL < normalPriceTL) {
          discountPriceTL = dTL
        }
      }

      // Varyant / Seçenek Doğrulaması (Zorunlu seçim, stokta olma ve sunucu taraflı fiyat farkı)
      const productVariants = variantsMap[dbProd.id] || []
      const variantCheck = validateVariantSelections(productVariants, item.varyant_secimleri)
      if (!variantCheck.ok) {
        return NextResponse.json({
          error: `"${dbProd.ad}": ${variantCheck.error || 'Lütfen ürün seçeneğini belirleyiniz.'}`
        }, { status: 400 })
      }

      const unitPriceTL = (discountPriceTL !== null ? discountPriceTL : normalPriceTL) + variantCheck.priceDiffTL
      const finalUnitCurrencyPrice = discountPriceTL !== null ? Number(rawDiscount) : Number(rawNormal)
      const finalCurrency = discountPriceTL !== null ? indirimPB : pb

      const itemTotalTL = unitPriceTL * item.adet
      serverAraToplam += itemTotalTL

      const baseAd = dbProd.ad || item.ad
      const displayAd = variantCheck.label ? `${baseAd} [${variantCheck.label}]` : baseAd

      verifiedUrunler.push({
        ...item,
        ad: displayAd,
        kategori: dbProd.kategori || (item as any).kategori || null,
        alt_kategori: dbProd.alt_kategori || (item as any).alt_kategori || null,
        fiyat: unitPriceTL,
        birim_fiyat_doviz: finalUnitCurrencyPrice,
        para_birimi: finalCurrency,
      })
    }

    // 3. Kullanıcı Kimlik Doğrulaması (Token veya Parametre)
    const authHeader = req.headers.get('Authorization')
    const token = authHeader?.replace('Bearer ', '').trim()
    let authUser: any = null
    if (token) {
      try {
        const { data: aData, error: aErr } = await db.auth.getUser(token)
        if (!aErr && aData?.user) {
          authUser = aData.user
        }
      } catch {}
    }

    let validUserId = authUser?.id || user_id || null
    if (validUserId) {
      try {
        const { data: existingProfile } = await db
          .from('uye_profiller')
          .select('id, user_id')
          .eq('user_id', validUserId)
          .maybeSingle()

        if (!existingProfile) {
          const parts = (ad_soyad || '').trim().split(' ')
          const ad = parts[0] || 'Müşteri'
          const soyad = parts.slice(1).join(' ') || ''
          
          await db.from('uye_profiller').upsert({
            user_id: validUserId,
            ad,
            soyad,
            telefon: telefon || null,
          })

          // Geriye dönük uyumluluk için profiles tablosuna da yaz
          try {
            await db.from('profiles').upsert({
              id: validUserId,
              ad,
              soyad,
              telefon: telefon || null,
              rol: 'user'
            })
          } catch {}
        }
      } catch (pErr) {
        console.warn('[siparis-olustur] profil kontrol hatası:', pErr)
      }
    }

    let hesaplanan = serverAraToplam
    let appliedDiscount = 0
    let validatedKuponId: string | null = null
    const cleanKuponKodu = kupon_kodu ? kupon_kodu.trim().toUpperCase() : null

    // Müşteri aynı oturumda sepet/adres değiştirip yeni ödeme başlattıysa,
    // önceki ödenmemiş taslak siparişi (yalnızca aynı e-posta + son 45 dk + odeme_bekliyor) sessizce kapat ve kupon kilidini çöz
    if (previous_siparis_no && previous_siparis_no.trim() && email) {
      try {
        const fortyFiveMinAgo = new Date(Date.now() - 45 * 60 * 1000).toISOString()
        const { data: prevDraft } = await db
          .from('siparisler')
          .select('id, kupon_kodu, user_id')
          .eq('siparis_no', previous_siparis_no.trim())
          .ilike('email', email.trim())
          .eq('durum', 'odeme_bekliyor')
          .eq('odeme_durumu', 'odeme_bekliyor')
          .gte('created_at', fortyFiveMinAgo)
          .maybeSingle()

        if (prevDraft?.id) {
          await db
            .from('siparisler')
            .update({
              durum: 'iptal',
              odeme_durumu: 'zaman_asimi',
              odeme_hata_mesaji: 'Yeni ödeme denemesiyle değiştirildi.',
              odeme_hata_maili_gonderildi: true,
              updated_at: new Date().toISOString(),
            })
            .eq('id', prevDraft.id)
            .eq('odeme_durumu', 'odeme_bekliyor')

          if (prevDraft.kupon_kodu) {
            await db
              .from('kupon_kullanimlari')
              .delete()
              .eq('siparis_id', prevDraft.id)
              .eq('durum', 'beklemede')
          }
        }
      } catch (prevErr) {
        console.warn('[siparis-olustur] Önceki taslak temizleme uyarısı:', prevErr)
      }
    }

    if (cleanKuponKodu) {
      // 1. KURAL: İndirim kuponu kullanabilmek için üye girişi ZORUNLUDUR!
      if (!validUserId) {
        return NextResponse.json({
          error: 'İndirim kuponu kullanabilmek için üye girişi yapmanız gerekmektedir. Lütfen giriş yapınız veya kupon kodunu kaldırınız.'
        }, { status: 401 })
      }

      const { data: kupon, error: kErr } = await db.from('kuponlar').select('*').ilike('kod', cleanKuponKodu).eq('aktif', true).maybeSingle()
      if (kErr || !kupon) {
        return NextResponse.json({ error: 'Geçersiz veya süresi dolmuş kupon' }, { status: 400 })
      }
      
      const isExpired = kupon.gecerlilik_tarihi && new Date(kupon.gecerlilik_tarihi).getTime() < Date.now()
      if (isExpired) return NextResponse.json({ error: 'Kuponun süresi dolmuş' }, { status: 400 })
      
      if (kupon.max_kullanim && kupon.kullanim_sayisi >= kupon.max_kullanim) {
        return NextResponse.json({ error: 'Kupon kullanım limiti dolmuş' }, { status: 400 })
      }

      // 2. KURAL: Kupon hesap başına YALNIZCA 1 KEZ kullanılabilir!
      const alreadyUsed = await isCouponAlreadyUsedByUser(db, {
        userId: validUserId,
        email: email,
        couponCode: cleanKuponKodu,
      })
      if (alreadyUsed) {
        return NextResponse.json({
          error: `"${cleanKuponKodu}" kupon kodu bu hesap tarafından daha önce kullanılmıştır. Her kupon hesap başına yalnızca 1 kez kullanılabilir.`
        }, { status: 400 })
      }

      validatedKuponId = kupon.id

      // Kategoriye ve minimum tutara göre doğrulanmış indirim tutarını hesapla
      const discountResult = calculateCouponDiscount(kupon, verifiedUrunler, serverAraToplam)
      if (discountResult.error) {
        return NextResponse.json({ error: discountResult.error }, { status: 400 })
      }

      appliedDiscount = discountResult.discount
      hesaplanan = Math.max(0, serverAraToplam - appliedDiscount)
    }

    const serverKargoUcreti = calculateShippingFee(hesaplanan)
    const serverGenelToplam = hesaplanan + serverKargoUcreti

    if (Math.abs(serverGenelToplam - toplam_tutar) > 2) {
      return NextResponse.json({ 
        error: 'Tutar doğrulanamadı. Sepetinizdeki ürün fiyatları veya kurlar güncellenmiş olabilir.',
        guncel_tutar: serverGenelToplam
      }, { status: 400 })
    }

    let derlenmisFaturaAdresi = teslimat_adresi || ''
    if (fatura_tipi === 'kurumsal') {
      derlenmisFaturaAdresi = `[Kurumsal Fatura] Firma: ${firma_unvani || '-'} | VD: ${vergi_dairesi || '-'} | VN: ${vergi_no || '-'} | Adres: ${teslimat_adresi || ''}`
    }

    let compiledNotlar = notlar || ''
    const ekNot = `[Kurlar: USD=${dolarKuru}, EUR=${euroKuru}] [IP: ${ip}]`
    compiledNotlar = compiledNotlar ? `${compiledNotlar} | ${ekNot}` : ekNot

    const insertPayload: any = {
      user_id: validUserId,
      toplam_tutar: serverGenelToplam,
      ad_soyad: ad_soyad || 'Müşteri',
      email: email,
      telefon: telefon || '',
      notlar: compiledNotlar,
      odeme_tipi: 'kart',
      odeme_durumu: 'odeme_bekliyor',
      durum: 'odeme_bekliyor',
      teslimat_adresi: teslimat_adresi || null,
      fatura_adresi: derlenmisFaturaAdresi || null,
      kupon_kodu: cleanKuponKodu || null,
      indirim_tutari: appliedDiscount,
      kargo_ucreti: serverKargoUcreti,
    }

    let { data: siparis, error: dbErr } = await db
      .from('siparisler')
      .insert(insertPayload)
      .select('siparis_no, id')
      .single()

    // Eğer 'urunler' kolonu hatası verirse silip tekrar dene
    if (dbErr && (dbErr.message?.includes('urunler') || dbErr.message?.includes('schema cache'))) {
      delete insertPayload.urunler
      const retry = await db
        .from('siparisler')
        .insert(insertPayload)
        .select('siparis_no, id')
        .single()
      siparis = retry.data
      dbErr = retry.error
    }

    // Eğer user_id foreign key hatası verirse user_id olmadan hemen tekrar dene (sipariş asla bloke olmasın)
    if (dbErr && (dbErr.message?.includes('user_id_fkey') || dbErr.message?.includes('foreign key') || dbErr.message?.includes('profiles'))) {
      console.warn('[siparis-olustur] user_id foreign key hatası, user_id null olarak tekrar deneniyor:', dbErr.message)
      insertPayload.user_id = null
      const retry = await db
        .from('siparisler')
        .insert(insertPayload)
        .select('siparis_no, id')
        .single()
      siparis = retry.data
      dbErr = retry.error
    }

    // Eğer kargo_ucreti kolonu henüz DB'de yoksa sütunsuz tekrar dene
    if (dbErr && dbErr.message?.includes('kargo_ucreti')) {
      delete insertPayload.kargo_ucreti
      const retry = await db
        .from('siparisler')
        .insert(insertPayload)
        .select('siparis_no, id')
        .single()
      siparis = retry.data
      dbErr = retry.error
    }

    // Eğer siparis_no unique sequence çakışması olursa bir sonraki numarayla tekrar dene
    if (dbErr && (dbErr.message?.includes('siparis_no_key') || dbErr.message?.includes('unique constraint'))) {
      console.warn('[siparis-olustur] siparis_no çakışması, sequence ilerletilerek tekrar deneniyor:', dbErr.message)
      const retry = await db
        .from('siparisler')
        .insert(insertPayload)
        .select('siparis_no, id')
        .single()
      siparis = retry.data
      dbErr = retry.error
    }

    if (dbErr || !siparis) {
      console.error('[siparis-olustur] siparisler insert error:', dbErr)
      return NextResponse.json({ error: dbErr?.message || 'Sipariş oluşturulamadı' }, { status: 400 })
    }

    // Sipariş kalemlerini siparis_kalemleri tablosuna ekle
    const kalemlerPayload = verifiedUrunler.map((u) => ({
      siparis_id: siparis.id,
      urun_id: u.kaynak === 'sescim' ? u.urun_id : null,
      urun_adi: u.ad || 'Ürün',
      adet: Number(u.adet) || 1,
      birim_fiyat: Number(u.fiyat) || 0,
    }))

    try {
      const { error: kalErr } = await db.from('siparis_kalemleri').insert(kalemlerPayload)
      if (kalErr) {
        // FK hatası durumunda urun_id null olarak tekrar dene
        console.warn('[siparis-olustur] siparis_kalemleri ilk deneme hatası, urun_id null deneniyor:', kalErr.message)
        await db.from('siparis_kalemleri').insert(kalemlerPayload.map(k => ({ ...k, urun_id: null })))
      }
    } catch (kErr) {
      console.error('[siparis-olustur] siparis_kalemleri ekleme hatası:', kErr)
    }

    // PayTR token'ını anında burada üretip tek yanıtta döndür (Gecikmeyi önler)
    let paytrToken: string | null = null
    try {
      const PAYTR_MERCHANT_ID = process.env.PAYTR_MERCHANT_ID
      const PAYTR_MERCHANT_KEY = process.env.PAYTR_MERCHANT_KEY
      const PAYTR_MERCHANT_SALT = process.env.PAYTR_MERCHANT_SALT

      if (PAYTR_MERCHANT_ID && PAYTR_MERCHANT_KEY && PAYTR_MERCHANT_SALT) {
        const tutarKurus = Math.round(serverGenelToplam * 100).toString()
        const itemsSum = verifiedUrunler.reduce((sum, u) => sum + (Number(u.fiyat || 0) * Number(u.adet || 1)), 0)

        let basketArray: [string, string, number][] = []
        if (Math.abs(itemsSum - serverGenelToplam) < 0.05) {
          basketArray = verifiedUrunler.map((u) => [
            String(u.ad || 'Ürün').slice(0, 100).replace(/[^\w\s\-\.\,\(\)çğıöşüÇĞİÖŞÜ]/gi, ''),
            Number(u.fiyat).toFixed(2),
            Number(u.adet || 1)
          ])
        } else {
          const ozet = verifiedUrunler.map((u) => `${u.ad} (x${u.adet})`).join(', ').slice(0, 90)
          basketArray = [
            [`${ozet || 'Sipariş Bedeli'}`, serverGenelToplam.toFixed(2), 1]
          ]
        }

        const sepetIcerik = JSON.stringify(basketArray)
        const sepetBase64 = Buffer.from(sepetIcerik).toString('base64')
        const test_mode = process.env.PAYTR_TEST_MODE === '1' ? '1' : '0'
        const merchant_oid = siparis.siparis_no.replace(/[^a-zA-Z0-9]/g, '')
        const siteUrl = getSiteUrl()

        const hashStr = [
          PAYTR_MERCHANT_ID,
          ip,
          merchant_oid,
          email,
          tutarKurus,
          sepetBase64,
          '0', // no_installment: 0 (taksitli satış aktif)
          '6', // max_installment: BDDK & PayTR mağaza taksit kısıtlaması uyarınca maksimum 6 taksit
          'TL',
          test_mode,
          PAYTR_MERCHANT_SALT,
        ].join('')

        const tokenSig = crypto.createHmac('sha256', PAYTR_MERCHANT_KEY).update(hashStr).digest('base64')

        const params = new URLSearchParams({
          merchant_id: PAYTR_MERCHANT_ID,
          user_ip: ip,
          merchant_oid,
          email,
          payment_amount: tutarKurus,
          paytr_token: tokenSig,
          user_basket: sepetBase64,
          user_address: teslimat_adresi || 'Türkiye',
          debug_on: '1',
          no_installment: '0',
          max_installment: '6',
          user_name: ad_soyad || 'Müşteri',
          user_phone: telefon || '',
          merchant_ok_url: `${siteUrl}/odeme/basarili?siparis_no=${siparis.siparis_no}`,
          merchant_fail_url: `${siteUrl}/odeme/hata?siparis_no=${siparis.siparis_no}`,
          timeout_limit: '30',
          currency: 'TL',
          test_mode,
          lang: 'tr',
        })

        const paytrRes = await fetch('https://www.paytr.com/odeme/api/get-token', {
          method: 'POST',
          headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
          body: params.toString(),
        })

        const paytrData = await paytrRes.json()
        if (paytrData.status === 'success') {
          paytrToken = paytrData.token
        } else {
          console.error('[siparis-olustur] PayTR get-token hatası:', paytrData.reason)
        }
      }
    } catch (paytrErr) {
      console.error('[siparis-olustur] PayTR bağlantı hatası:', paytrErr)
    }

    // Kupon kullanımını 'beklemede' olarak kaydet ve kilitle
    // PayTR callback onayı (paytr-callback) geldiğinde kupon kullanımı kesinleştirilir
    if (cleanKuponKodu && validUserId && siparis?.id) {
      try {
        await db.from('kupon_kullanimlari').upsert({
          kupon_id: validatedKuponId,
          kupon_kodu: cleanKuponKodu,
          user_id: validUserId,
          siparis_id: siparis.id,
          email: email.trim().toLowerCase(),
          durum: 'beklemede',
        }, { onConflict: 'user_id, kupon_kodu' })
      } catch (kkErr: any) {
        console.warn('[siparis-olustur] kupon_kullanimlari upsert uyarısı:', kkErr?.message)
      }
    }

    return NextResponse.json({
      success: true,
      siparis_no: siparis.siparis_no,
      id: siparis.id,
      paytr_token: paytrToken,
    })
  } catch (e) {
    console.error('Sipariş oluşturma hatası:', e)
    return NextResponse.json({ error: 'Sunucu hatası' }, { status: 500 })
  }
}
