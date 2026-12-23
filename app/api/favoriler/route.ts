import { NextRequest, NextResponse } from 'next/server'
import { createAdminDb, NO_STORE_HEADERS } from '@/lib/admin-api-auth'
import { hydrateProductsWithStorefrontPricing } from '@/lib/cart-pricing-server'
import { rateLimit } from '@/lib/rate-limit'
import { getClientIp } from '@/lib/request-ip'

export const dynamic = 'force-dynamic'
export const revalidate = 0

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const MAX_FAVORITES = 100
const MAX_SHARED_IDS = 60

function sanitizeIds(raw: unknown, max = MAX_FAVORITES): string[] {
  if (!Array.isArray(raw)) return []
  const seen = new Set<string>()
  const out: string[] = []
  for (const val of raw) {
    const id = String(val || '').trim()
    if (!UUID_RE.test(id) || seen.has(id)) continue
    seen.add(id)
    out.push(id)
    if (out.length >= max) break
  }
  return out
}

async function getAuthenticatedUser(req: NextRequest) {
  const db = createAdminDb()
  const authHeader = req.headers.get('Authorization')
  let token = authHeader ? authHeader.replace(/^Bearer\s+/i, '').trim() : ''

  if (!token) {
    for (const cookie of req.cookies.getAll()) {
      if (cookie.name.includes('auth-token') || cookie.name.includes('access-token')) {
        try {
          const parsed = JSON.parse(cookie.value)
          if (Array.isArray(parsed) && parsed[0]) token = parsed[0]
          else if (parsed?.access_token) token = parsed.access_token
        } catch {
          token = cookie.value
        }
        if (token) break
      }
    }
  }

  if (!token) return { user: null, db }
  const { data, error } = await db.auth.getUser(token)
  if (error || !data?.user) return { user: null, db }
  return { user: data.user, db }
}

async function hydrateSavedProducts(ids: string[]) {
  if (ids.length === 0) return []
  const hydratedMap = await hydrateProductsWithStorefrontPricing(ids)

  return ids
    .map((id) => {
      const hp = hydratedMap.get(id)
      if (!hp || !hp.sescimAktif) return null

      // Distribütör engel / Fiyat Sorunuz kuralı: asla fiyat sızdırma!
      return {
        id: hp.id,
        slug: hp.slug,
        ad: hp.ad,
        kategori: hp.kategori,
        marka: hp.marka,
        fotograf: hp.fotograf || null,
        fotograflar: hp.fotograf ? [hp.fotograf] : [],
        fiyat: hp.quoteOnly ? undefined : hp.pricing.normalFiyatTL,
        fiyat_doviz: hp.quoteOnly ? null : hp.fiyat_doviz,
        para_birimi: 'TRY',
        orijinal_para_birimi: hp.para_birimi,
        indirimli_fiyat: hp.quoteOnly ? null : hp.pricing.indirimliFiyatTL,
        has_discount: !hp.quoteOnly && hp.pricing.hasDiscount,
        stok_durumu: hp.stock.durum,
        stok_adedi: hp.stock.adet,
        can_order: hp.stock.canOrder,
        stok_etiketi: hp.stock.badgeLabel,
        fiyat_sorunuz: hp.quoteOnly,
        fiyat_acik: hp.fiyatAcik,
        has_variants: hp.hasVariants,
        flas_kampanya: hp.flasKampanya || null,
        is_live_tl: true,
      }
    })
    .filter(Boolean)
}

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url)
    const idsParam = searchParams.get('ids')

    // 1. Paylaşılan Liste Modu (`?ids=uuid1,uuid2,...`)
    if (idsParam !== null) {
      const ip = getClientIp(req)
      if (!(await rateLimit(`fav_shared:${ip}`, 30, 60_000))) {
        return NextResponse.json({ error: 'Çok fazla istek' }, { status: 429 })
      }
      const ids = sanitizeIds(
        idsParam.split(',').map((s) => s.trim()),
        MAX_SHARED_IDS
      )
      const items = await hydrateSavedProducts(ids)
      return NextResponse.json(
        { items, ids, mode: 'shared', synced: false },
        { headers: NO_STORE_HEADERS }
      )
    }

    // 2. Oturum Açmış Üye Senkronizasyon Modu
    const { user } = await getAuthenticatedUser(req)
    if (!user) {
      return NextResponse.json({ error: 'Oturum gerekli' }, { status: 401 })
    }

    const favoriteIds = sanitizeIds(user.user_metadata?.favorite_ids, MAX_FAVORITES)
    const items = await hydrateSavedProducts(favoriteIds)

    return NextResponse.json(
      { items, ids: favoriteIds, synced: true },
      { headers: NO_STORE_HEADERS }
    )
  } catch (err: any) {
    console.error('[api/favoriler] GET hata:', err)
    return NextResponse.json({ error: err?.message || 'Sunucu hatası' }, { status: 500 })
  }
}

export async function POST(req: NextRequest) {
  try {
    // Misafir kullanıcılar için canlı fiyat/stok/distribütör-kuralı yenileme uç noktası
    const ip = getClientIp(req)
    if (!(await rateLimit(`fav_hydrate:${ip}`, 30, 60_000))) {
      return NextResponse.json({ error: 'Çok fazla istek' }, { status: 429 })
    }

    const body = await req.json().catch(() => ({}))
    const ids = sanitizeIds(body?.ids, MAX_SHARED_IDS)
    const items = await hydrateSavedProducts(ids)

    return NextResponse.json({ items, ids }, { headers: NO_STORE_HEADERS })
  } catch (err: any) {
    console.error('[api/favoriler] POST hata:', err)
    return NextResponse.json({ error: err?.message || 'Sunucu hatası' }, { status: 500 })
  }
}

export async function PUT(req: NextRequest) {
  try {
    const { user, db } = await getAuthenticatedUser(req)
    if (!user) {
      return NextResponse.json({ error: 'Oturum gerekli' }, { status: 401 })
    }

    const body = await req.json().catch(() => ({}))
    const cleanIds = sanitizeIds(body?.ids, MAX_FAVORITES)

    const { error } = await db.auth.admin.updateUserById(user.id, {
      user_metadata: {
        ...(user.user_metadata || {}),
        favorite_ids: cleanIds,
      },
    })

    if (error) {
      console.error('[api/favoriler] PUT hata:', error)
      return NextResponse.json({ error: error.message }, { status: 500 })
    }

    return NextResponse.json(
      { success: true, count: cleanIds.length, ids: cleanIds },
      { headers: NO_STORE_HEADERS }
    )
  } catch (err: any) {
    console.error('[api/favoriler] PUT hata:', err)
    return NextResponse.json({ error: err?.message || 'Sunucu hatası' }, { status: 500 })
  }
}
