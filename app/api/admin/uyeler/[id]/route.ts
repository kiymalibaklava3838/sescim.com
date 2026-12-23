import { NextRequest, NextResponse } from 'next/server'
import { NO_STORE_HEADERS, verifyAdminRequest } from '@/lib/admin-api-auth'
import { summarizeOrdersForMember } from '@/lib/order-accounting'

export const dynamic = 'force-dynamic'
export const revalidate = 0

export async function GET(
  req: NextRequest,
  context: { params: { id: string } }
) {
  try {
    const auth = await verifyAdminRequest(req)
    if (!auth.ok) {
      return NextResponse.json({ error: auth.error }, { status: auth.status })
    }
    const { db } = auth
    const id = (context.params?.id || '').trim()

    if (!id) {
      return NextResponse.json({ error: 'Üye ID zorunludur' }, { status: 400 })
    }

    const [
      authUserRes,
      profileRes,
      legacyProfileRes,
      adreslerRes,
      kullaniciKuponlariRes,
      kuponKullanimlariRes,
      destekRes,
    ] = await Promise.all([
      db.auth.admin.getUserById(id).catch(() => ({ data: { user: null }, error: null })),
      db.from('uye_profiller').select('*').or(`user_id.eq.${id},id.eq.${id}`).maybeSingle(),
      db.from('profiles').select('*').or(`id.eq.${id}`).maybeSingle(),
      db.from('adresler').select('*').eq('user_id', id).order('created_at', { ascending: false }),
      db.from('kullanici_kuponlari').select('*').eq('user_id', id).order('created_at', { ascending: false }),
      db.from('kupon_kullanimlari').select('*').eq('user_id', id).order('created_at', { ascending: false }),
      db
        .from('destek_talepleri')
        .select('id, konu, mesaj, durum, yanit, kargo_kodu, created_at')
        .eq('user_id', id)
        .order('created_at', { ascending: false })
        .limit(50),
    ])

    const authUser = authUserRes?.data?.user || null
    const profile = profileRes.data || legacyProfileRes.data || null
    const meta = authUser?.user_metadata || {}

    const profileName = profile ? `${profile.ad || ''} ${profile.soyad || ''}`.trim() : ''
    const adSoyad = (meta.full_name || meta.name || profileName || meta.ad_soyad || '').trim()
    const telefon = (meta.phone || meta.telefon || profile?.telefon || '').trim()
    const email = (authUser?.email || profile?.email || '').trim().toLowerCase()

    // Siparişleri hem user_id hem email ile çekip id bazında tekilleştir
    const orFilter = email
      ? `user_id.eq.${id},email.ilike.${email}`
      : `user_id.eq.${id}`

    const { data: rawOrders } = await db
      .from('siparisler')
      .select('id, siparis_no, ad_soyad, email, telefon, toplam_tutar, indirim_tutari, kupon_kodu, kargo_ucreti, durum, odeme_tipi, odeme_durumu, teslimat_tipi, kargo_takip_no, kargo_firmasi, notlar, created_at, siparis_kalemleri(id, urun_id, urun_adi, adet, birim_fiyat)')
      .or(orFilter)
      .neq('durum', 'odeme_bekliyor')
      .order('created_at', { ascending: false })
      .limit(100)

    const orderMap = new Map<string, any>()
    for (const o of rawOrders || []) {
      if (o?.id && !orderMap.has(o.id)) {
        orderMap.set(o.id, o)
      }
    }
    const siparisler = Array.from(orderMap.values()).sort(
      (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
    )

    const summary = summarizeOrdersForMember(siparisler)

    // Tanımlı kuponların detaylarını çek
    const userCoupons = kullaniciKuponlariRes.data || []
    const couponIds = Array.from(new Set(userCoupons.map((c: any) => c.kupon_id).filter(Boolean)))
    const couponCodes = Array.from(
      new Set(userCoupons.map((c: any) => String(c.kupon_kodu || '').trim().toUpperCase()).filter(Boolean))
    )

    const kuponDetailMap = new Map<string, any>()
    if (couponIds.length > 0) {
      const { data: kRows } = await db.from('kuponlar').select('*').in('id', couponIds)
      for (const k of kRows || []) {
        kuponDetailMap.set(k.id, k)
        if (k.kod) kuponDetailMap.set(String(k.kod).toUpperCase(), k)
      }
    } else if (couponCodes.length > 0) {
      const { data: kRows } = await db.from('kuponlar').select('*').in('kod', couponCodes)
      for (const k of kRows || []) {
        if (k.kod) kuponDetailMap.set(String(k.kod).toUpperCase(), k)
      }
    }

    const usedCodes = new Set(
      (kuponKullanimlariRes.data || [])
        .filter((u: any) => u.durum !== 'iptal')
        .map((u: any) => String(u.kupon_kodu || '').trim().toUpperCase())
    )

    const kuponlar = userCoupons.map((uc: any) => {
      const code = String(uc.kupon_kodu || '').trim().toUpperCase()
      const detail = kuponDetailMap.get(uc.kupon_id) || kuponDetailMap.get(code) || null
      return {
        id: uc.id,
        kupon_id: uc.kupon_id || detail?.id || null,
        kod: code,
        indirim_tipi: detail?.indirim_tipi || null,
        indirim_miktari: detail?.indirim_miktari ?? null,
        min_tutar: detail?.min_tutar ?? null,
        gecerlilik_tarihi: detail?.gecerlilik_tarihi ?? null,
        aciklama: detail?.aciklama ?? null,
        aktif: detail?.aktif ?? true,
        kullanildi: !!uc.kullanildi || usedCodes.has(code),
        created_at: uc.created_at,
      }
    })

    const destekTalepleri = (destekRes.data || []).map((row: any) => {
      const isReturn = /\[(IADE|DEGISIM|IPTAL)\]/i.test(row.konu || '')
      let parsedMeta: any = null
      if (isReturn && typeof row.mesaj === 'string' && row.mesaj.trim().startsWith('{')) {
        try {
          parsedMeta = JSON.parse(row.mesaj)
        } catch {}
      }
      return {
        id: row.id,
        tip: isReturn ? (parsedMeta?.talep_tipi || 'iade') : 'destek',
        konu: row.konu,
        durum: parsedMeta?.durum || row.durum,
        mesaj: parsedMeta?.sebep
          ? `${parsedMeta.sebep}${parsedMeta.aciklama ? ' — ' + parsedMeta.aciklama : ''}`
          : row.mesaj,
        siparis_no: parsedMeta?.siparis_no || null,
        iade_kodu: parsedMeta?.iade_kodu || null,
        yanit: parsedMeta?.admin_notu || row.yanit || null,
        created_at: row.created_at,
      }
    })

    return NextResponse.json(
      {
        user: {
          id,
          email: email || '—',
          ad_soyad: adSoyad || 'İsimsiz Üye',
          telefon: telefon || '—',
          created_at: authUser?.created_at || profile?.created_at || new Date().toISOString(),
          last_sign_in_at: authUser?.last_sign_in_at || null,
          email_confirmed: !!(
            authUser?.email_confirmed_at ||
            (authUser as any)?.email_verified ||
            meta.email_verified
          ),
        },
        summary,
        siparisler,
        adresler: adreslerRes.data || [],
        kuponlar,
        destekTalepleri,
      },
      { headers: NO_STORE_HEADERS }
    )
  } catch (err: any) {
    console.error('[admin/uyeler/[id]] GET hata:', err)
    return NextResponse.json({ error: err?.message || 'Sunucu hatası' }, { status: 500 })
  }
}
