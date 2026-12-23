import { NextRequest, NextResponse } from 'next/server'
import { createAkdagAdminDb, verifyAdminRequest } from '@/lib/admin-api-auth'
import { sendEmail } from '@/lib/send-email'
import { stokBildirimHTML } from '@/lib/email'
import { getSiteUrl } from '@/lib/site-url'
import { resolveStock } from '@/lib/product-stock'

export const dynamic = 'force-dynamic'

export async function POST(req: NextRequest) {
  try {
    const auth = await verifyAdminRequest(req)
    if (!auth.ok) {
      return NextResponse.json({ error: auth.error }, { status: auth.status })
    }
    const { db } = auth
    const akdagDb = createAkdagAdminDb()
    const siteUrl = getSiteUrl()

    const body = await req.json().catch(() => ({}))
    const targetUrunId = typeof body?.urun_id === 'string' ? body.urun_id.trim() : ''

    let talepQuery = db
      .from('stok_talepleri')
      .select('id, urun_id, email, telefon')
      .eq('durum', 'bekliyor')

    if (targetUrunId) {
      talepQuery = talepQuery.eq('urun_id', targetUrunId)
    }

    const { data: talepler, error } = await talepQuery
    if (error) throw error

    if (!talepler || talepler.length === 0) {
      return NextResponse.json({ success: true, message: 'Bekleyen stok talebi bulunamadı.', islenen: 0 })
    }

    const urunIds = Array.from(new Set(talepler.map((t) => t.urun_id).filter(Boolean)))

    const [{ data: akdagUrunler }, { data: sescimUrunler }, { data: pricingData }] = await Promise.all([
      akdagDb
        .from('urunler')
        .select('id, slug, ad, stok_durumu, stok_adedi, kritik_stok, fiyat')
        .in('id', urunIds),
      db
        .from('urunler')
        .select('id, slug, ad, stok_durumu, stok_adedi, kritik_stok, fiyat')
        .in('id', urunIds),
      db
        .from('sescim_fiyatlar')
        .select('urun_id, sescim_stok, sescim_stok_durumu, sescim_aktif, sescim_fiyat')
        .in('urun_id', urunIds),
    ])

    const productMap = new Map<string, any>()
    for (const u of akdagUrunler || []) productMap.set(u.id, u)
    for (const u of sescimUrunler || []) {
      if (!productMap.has(u.id)) productMap.set(u.id, u)
    }

    const pricingMap = new Map((pricingData || []).map((p: any) => [p.urun_id, p]))

    const orderableMap = new Map<string, any>()
    for (const id of urunIds) {
      const u = productMap.get(id)
      if (!u) continue
      const pricing = pricingMap.get(id)
      if (pricing && pricing.sescim_aktif === false) continue
      const stock = resolveStock({
        ...u,
        sescim_stok: pricing?.sescim_stok,
        sescim_stok_durumu: pricing?.sescim_stok_durumu,
      })
      if (stock.isOrderable) {
        orderableMap.set(id, {
          ...u,
          fiyat: pricing?.sescim_fiyat ?? u.fiyat,
        })
      }
    }

    const gonderilecekTalepler = talepler.filter((t) => orderableMap.has(t.urun_id))
    let islenenAdet = 0

    for (const talep of gonderilecekTalepler) {
      const urun = orderableMap.get(talep.urun_id)
      if (talep.email && urun) {
        try {
          const urunSlug = urun.slug || urun.id
          await sendEmail(
            talep.email,
            `Müjde! "${urun.ad}" Yeniden Stoklarımızda! 🔔 | sescim.com`,
            stokBildirimHTML({
              urun_adi: urun.ad,
              urun_url: `${siteUrl}/urun/${urunSlug}`,
              fiyat: urun.fiyat,
            })
          )
        } catch (mailErr) {
          console.error('[STOK BİLDİRİMİ] E-posta gönderilemedi:', mailErr)
        }
      }

      await db
        .from('stok_talepleri')
        .update({ durum: 'bildirildi', updated_at: new Date().toISOString() })
        .eq('id', talep.id)

      islenenAdet += 1
    }

    return NextResponse.json({
      success: true,
      message:
        islenenAdet > 0
          ? `${islenenAdet} adet stok uyarısı e-postası müşterilere başarıyla gönderildi.`
          : 'Seçili bekleyen ürünler henüz stoğa girmemiş görünüyor.',
      islenen: islenenAdet,
    })
  } catch (error: any) {
    console.error('Stok uyarı API hatası:', error)
    return NextResponse.json({ error: error?.message || 'Sunucu hatası' }, { status: 500 })
  }
}
