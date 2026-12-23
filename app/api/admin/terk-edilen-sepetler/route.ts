import { NextRequest, NextResponse } from 'next/server'
import { NO_STORE_HEADERS, verifyAdminRequest } from '@/lib/admin-api-auth'
import { hydrateProductsWithStorefrontPricing } from '@/lib/cart-pricing-server'
import { isCancelledOrRefundedOrder } from '@/lib/order-accounting'
import { sendEmail } from '@/lib/send-email'
import { terkedilmisSepetHTML } from '@/lib/email'
import { getSiteUrl } from '@/lib/site-url'

export const dynamic = 'force-dynamic'
export const revalidate = 0

export async function GET(req: NextRequest) {
  try {
    const auth = await verifyAdminRequest(req)
    if (!auth.ok) {
      return NextResponse.json({ error: auth.error }, { status: auth.status })
    }
    const { db } = auth

    const fourteenDaysAgo = new Date(Date.now() - 14 * 86400000).toISOString()

    const [{ data: sepetEntries, error: sepetErr }, { data: coupons }] = await Promise.all([
      db
        .from('sepet')
        .select('user_id, urun_id, adet, created_at')
        .gt('created_at', fourteenDaysAgo)
        .order('created_at', { ascending: false })
        .limit(1000),
      db
        .from('kuponlar')
        .select('kod, indirim_tipi, indirim_miktari, min_tutar')
        .eq('aktif', true)
        .order('created_at', { ascending: false })
        .limit(20),
    ])

    if (sepetErr) {
      return NextResponse.json({ error: sepetErr.message }, { status: 500 })
    }

    const entries = sepetEntries || []
    if (entries.length === 0) {
      return NextResponse.json(
        { carts: [], coupons: coupons || [], summary: { count: 0, potentialRevenue: 0 } },
        { headers: NO_STORE_HEADERS }
      )
    }

    const byUser = new Map<
      string,
      { items: Array<{ urun_id: string; adet: number; created_at: string }>; latestAt: string }
    >()
    const allProductIds = new Set<string>()

    for (const row of entries) {
      if (!row.user_id || !row.urun_id) continue
      allProductIds.add(row.urun_id)
      const current: {
        items: Array<{ urun_id: string; adet: number; created_at: string }>
        latestAt: string
      } = byUser.get(row.user_id) || { items: [], latestAt: row.created_at }

      const existingItem = current.items.find((i) => i.urun_id === row.urun_id)
      if (existingItem) {
        existingItem.adet = Math.max(existingItem.adet, Number(row.adet) || 1)
        if (new Date(row.created_at).getTime() > new Date(existingItem.created_at).getTime()) {
          existingItem.created_at = row.created_at
        }
      } else {
        current.items.push({
          urun_id: row.urun_id,
          adet: Number(row.adet) || 1,
          created_at: row.created_at,
        })
      }
      if (new Date(row.created_at).getTime() > new Date(current.latestAt).getTime()) {
        current.latestAt = row.created_at
      }
      byUser.set(row.user_id, current)
    }

    const userIds = Array.from(byUser.keys())
    const urunIds = Array.from(allProductIds)

    const [ordersRes, profilesRes, hydratedMap] = await Promise.all([
      db
        .from('siparisler')
        .select('id, user_id, durum, odeme_durumu, created_at')
        .in('user_id', userIds)
        .gt('created_at', fourteenDaysAgo),
      db.from('uye_profiller').select('user_id, ad, soyad, email, telefon').in('user_id', userIds),
      hydrateProductsWithStorefrontPricing(urunIds),
    ])

    const latestOrderByUser = new Map<string, number>()
    for (const o of ordersRes.data || []) {
      if (!o.user_id || isCancelledOrRefundedOrder(o)) continue
      const ms = new Date(o.created_at).getTime()
      if (ms > (latestOrderByUser.get(o.user_id) || 0)) {
        latestOrderByUser.set(o.user_id, ms)
      }
    }

    const profileMap = new Map((profilesRes.data || []).map((p: any) => [p.user_id, p]))

    const carts: any[] = []
    let potentialRevenue = 0

    for (const [userId, group] of Array.from(byUser.entries())) {
      const lastCartMs = new Date(group.latestAt).getTime()
      const lastOrderMs = latestOrderByUser.get(userId) || 0
      if (lastOrderMs >= lastCartMs) continue

      const profile = profileMap.get(userId)
      let email = profile?.email || ''
      let telefon = profile?.telefon || ''
      let adSoyad = profile ? `${profile.ad || ''} ${profile.soyad || ''}`.trim() : ''

      if (!email || !adSoyad || !telefon) {
        try {
          const authRes = await db.auth.admin.getUserById(userId)
          const u = authRes?.data?.user
          if (u) {
            if (!email) email = u.email || ''
            if (!adSoyad) adSoyad = u.user_metadata?.full_name || u.user_metadata?.name || ''
            if (!telefon) telefon = u.user_metadata?.phone || u.user_metadata?.telefon || ''
          }
        } catch {}
      }

      let cartTotal = 0
      const urunler = group.items
        .map((item) => {
          const hp = hydratedMap.get(item.urun_id)
          if (!hp) return null
          const unitTL = hp.pricing.effectivePriceTL
          const lineTotal = unitTL * item.adet
          cartTotal += lineTotal
          return {
            id: hp.id,
            ad: hp.ad,
            slug: hp.slug,
            adet: item.adet,
            birim_fiyat_tl: unitTL,
            normal_fiyat_tl: hp.pricing.normalFiyatTL,
            has_discount: hp.pricing.hasDiscount,
            satir_toplam_tl: lineTotal,
            fotograf: hp.fotograf || null,
          }
        })
        .filter(Boolean)

      if (urunler.length === 0) continue

      potentialRevenue += cartTotal
      carts.push({
        user_id: userId,
        ad_soyad: adSoyad || 'Üye',
        email: email || '',
        telefon: telefon || '',
        latest_at: group.latestAt,
        total_tl: cartTotal,
        item_count: urunler.reduce((sum: number, u: any) => sum + u.adet, 0),
        urunler,
      })
    }

    carts.sort((a, b) => new Date(b.latest_at).getTime() - new Date(a.latest_at).getTime())

    return NextResponse.json(
      {
        carts,
        coupons: coupons || [],
        summary: {
          count: carts.length,
          potentialRevenue,
        },
      },
      { headers: NO_STORE_HEADERS }
    )
  } catch (err: any) {
    console.error('[admin/terk-edilen-sepetler] GET hata:', err)
    return NextResponse.json({ error: err?.message || 'Sunucu hatası' }, { status: 500 })
  }
}

export async function POST(req: NextRequest) {
  try {
    const auth = await verifyAdminRequest(req)
    if (!auth.ok) {
      return NextResponse.json({ error: auth.error }, { status: auth.status })
    }
    const { db } = auth
    const body = await req.json().catch(() => ({}))
    const userId = String(body.user_id || '').trim()
    const kuponKodu = String(body.kupon_kodu || '').trim().toUpperCase() || undefined

    if (!userId) {
      return NextResponse.json({ error: 'Kullanıcı ID zorunludur' }, { status: 400 })
    }

    const [{ data: sepetRows }, { data: profile }, authRes] = await Promise.all([
      db.from('sepet').select('urun_id, adet').eq('user_id', userId),
      db.from('uye_profiller').select('ad, soyad, email').eq('user_id', userId).maybeSingle(),
      db.auth.admin.getUserById(userId).catch(() => ({ data: { user: null } })),
    ])

    const userEmail = (authRes?.data?.user?.email || profile?.email || '').trim()
    if (!userEmail || !userEmail.includes('@')) {
      return NextResponse.json({ error: 'Kullanıcının geçerli bir e-posta adresi bulunamadı.' }, { status: 400 })
    }

    if (!sepetRows || sepetRows.length === 0) {
      return NextResponse.json({ error: 'Kullanıcının sepeti boş görünüyor.' }, { status: 404 })
    }

    const urunIds = Array.from(new Set(sepetRows.map((s: any) => s.urun_id).filter(Boolean)))
    const hydratedMap = await hydrateProductsWithStorefrontPricing(urunIds)

    let totalTL = 0
    const formatted = sepetRows
      .map((item: any) => {
        const hp = hydratedMap.get(item.urun_id)
        if (!hp) return null
        const unitTL = hp.pricing.effectivePriceTL
        const adet = Number(item.adet) || 1
        totalTL += unitTL * adet
        return {
          ad: hp.ad,
          fiyat: unitTL,
          adet,
          fotograf: hp.fotograf || undefined,
        }
      })
      .filter(Boolean) as Array<{ ad: string; fiyat: number; adet: number; fotograf?: string }>

    if (formatted.length === 0) {
      return NextResponse.json({ error: 'Sepette geçerli ürün bulunamadı.' }, { status: 404 })
    }

    const userName = (
      authRes?.data?.user?.user_metadata?.full_name ||
      (profile ? `${profile.ad || ''} ${profile.soyad || ''}`.trim() : '')
    ).trim()

    const html = terkedilmisSepetHTML({
      ad_soyad: userName || undefined,
      urunler: formatted,
      toplam_tutar: totalTL,
      sepet_url: kuponKodu
        ? `${getSiteUrl()}/sepet?kupon=${encodeURIComponent(kuponKodu)}`
        : `${getSiteUrl()}/sepet`,
      kupon_kodu: kuponKodu,
    })

    await sendEmail(userEmail, 'Sepetinizde kalan ürünleri sizin için ayırdık! 🎵 | sescim.com', html)

    return NextResponse.json({
      success: true,
      sentTo: userEmail,
      message: `Hatırlatma e-postası ${userEmail} adresine gönderildi.`,
    })
  } catch (err: any) {
    console.error('[admin/terk-edilen-sepetler] POST hata:', err)
    return NextResponse.json({ error: err?.message || 'E-posta gönderilemedi' }, { status: 500 })
  }
}
