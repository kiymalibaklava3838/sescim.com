import { NextRequest, NextResponse } from 'next/server'
import { createAdminDb, createAkdagAdminDb, NO_STORE_HEADERS } from '@/lib/admin-api-auth'
import { hydrateProductsWithStorefrontPricing } from '@/lib/cart-pricing-server'

export const dynamic = 'force-dynamic'
export const revalidate = 0

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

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

/**
 * Akdağ'dan gelen bir ürünün Sescim `urunler` tablosunda foreign-key karşılığı yoksa
 * minimal ayna (mirror) kaydı oluşturur; böylece cihazlar arası sepet senkronizasyonu FK hatasına takılmaz.
 */
async function ensureMirrorProducts(db: any, urunIds: string[]) {
  if (urunIds.length === 0) return
  const akdagDb = createAkdagAdminDb()
  const [{ data: existingRows }, { data: akdagProducts }] = await Promise.all([
    db.from('urunler').select('id').in('id', urunIds),
    akdagDb
      .from('urunler')
      .select('id, ad, aciklama, fotograflar, fiyat, para_birimi, marka, model_kodu, slug, stok_adedi, stok_durumu, kategori, alt_kategori')
      .in('id', urunIds),
  ])

  const existingIds = new Set((existingRows || []).map((r: any) => r.id))
  for (const product of akdagProducts || []) {
    if (!product?.id || existingIds.has(product.id)) continue
    const stokAdedi = typeof product.stok_adedi === 'number' ? product.stok_adedi : parseInt(product.stok_adedi) || 0
    const stokDurumu = product.stok_durumu || (stokAdedi > 0 ? 'stokta' : 'tukendi')
    try {
      await db.from('urunler').insert({
        id: product.id,
        ad: product.ad || 'Ürün',
        aciklama: product.aciklama || product.ad || 'Profesyonel Ses Ekipmanı',
        fotograflar: Array.isArray(product.fotograflar) ? product.fotograflar : [],
        fiyat: Number(product.fiyat) || 0,
        para_birimi: product.para_birimi || 'TRY',
        marka: product.marka || null,
        model_kodu: product.model_kodu || null,
        slug: product.slug || null,
        stok_adedi: stokAdedi,
        stok_durumu: stokDurumu,
        aktif: true,
        sescim_aktif: true,
        kategori_id: product.kategori || null,
        alt_kategori_id: product.alt_kategori || null,
      })
    } catch {}
  }
}

export async function GET(req: NextRequest) {
  try {
    const { user, db } = await getAuthenticatedUser(req)
    if (!user) {
      return NextResponse.json({ error: 'Oturum gerekli' }, { status: 401 })
    }

    const { data: rows, error } = await db
      .from('sepet')
      .select('urun_id, adet, created_at')
      .eq('user_id', user.id)
      .order('created_at', { ascending: false })

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 })
    }

    if (!rows || rows.length === 0) {
      return NextResponse.json({ items: [], dbProductIds: [] }, { headers: NO_STORE_HEADERS })
    }

    const urunIds = Array.from(new Set(rows.map((r: any) => r.urun_id).filter(Boolean)))
    const hydratedMap = await hydrateProductsWithStorefrontPricing(urunIds)

    const items = rows
      .map((row: any) => {
        const hp = hydratedMap.get(row.urun_id)
        if (!hp) return null
        if (!hp.sescimAktif || hp.quoteOnly || !hp.stock.canOrder) return null

        const maxStock =
          typeof hp.stock.adet === 'number' && Number.isFinite(hp.stock.adet) && hp.stock.adet > 0
            ? Math.floor(hp.stock.adet)
            : null
        const rawQty = Math.max(1, Math.floor(Number(row.adet) || 1))
        const qty = maxStock !== null ? Math.min(rawQty, maxStock) : rawQty

        return {
          id: hp.id,
          slug: hp.slug,
          ad: hp.ad,
          kategori: hp.kategori,
          fotograf: hp.fotograf,
          fiyat: hp.pricing.normalFiyatTL,
          fiyat_doviz: hp.fiyat_doviz,
          para_birimi: hp.para_birimi,
          indirimli_fiyat: hp.pricing.indirimliFiyatTL,
          indirimli_fiyat_doviz: hp.indirimli_fiyat_doviz,
          indirimli_fiyat_pb: hp.indirimli_fiyat_pb,
          adet: qty,
          stok_adedi: maxStock,
          marka: hp.marka,
          fiyat_sorunuz: hp.fiyatSorunuz,
          fiyat_acik: hp.fiyatAcik,
        }
      })
      .filter(Boolean)

    return NextResponse.json(
      { items, dbProductIds: urunIds },
      { headers: NO_STORE_HEADERS }
    )
  } catch (err: any) {
    console.error('[api/sepet] GET hata:', err)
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
    const incoming: Array<{ urun_id?: string; adet?: number }> = Array.isArray(body?.items)
      ? body.items
      : []

    const qtyByProductId = new Map<string, number>()
    for (const item of incoming) {
      const id = String(item?.urun_id || '').trim()
      if (!UUID_RE.test(id)) continue
      const qty = Math.max(1, Math.floor(Number(item?.adet) || 1))
      qtyByProductId.set(id, (qtyByProductId.get(id) || 0) + qty)
    }

    const itemIds = Array.from(qtyByProductId.keys())

    if (itemIds.length === 0) {
      await db.from('sepet').delete().eq('user_id', user.id)
      return NextResponse.json({ success: true, count: 0 }, { headers: NO_STORE_HEADERS })
    }

    // Listede olmayan eski sepet kalemlerini temizle
    await db
      .from('sepet')
      .delete()
      .eq('user_id', user.id)
      .not('urun_id', 'in', `(${itemIds.join(',')})`)

    const upsertData = itemIds.map((urun_id) => ({
      user_id: user.id,
      urun_id,
      adet: qtyByProductId.get(urun_id) || 1,
    }))

    let { error } = await db.from('sepet').upsert(upsertData, { onConflict: 'user_id,urun_id' })

    // Foreign key hatası (Akdağ ürünü henüz Sescim ayna tablosunda yoksa) -> mirror oluştur ve 1 kez tekrar dene
    if (error && (error.code === '23503' || String(error.message || '').includes('foreign key'))) {
      await ensureMirrorProducts(db, itemIds)
      const retry = await db.from('sepet').upsert(upsertData, { onConflict: 'user_id,urun_id' })
      error = retry.error
    }

    if (error) {
      console.error('[api/sepet] PUT upsert hata:', error)
      return NextResponse.json({ error: error.message }, { status: 500 })
    }

    return NextResponse.json(
      { success: true, count: itemIds.length },
      { headers: NO_STORE_HEADERS }
    )
  } catch (err: any) {
    console.error('[api/sepet] PUT hata:', err)
    return NextResponse.json({ error: err?.message || 'Sunucu hatası' }, { status: 500 })
  }
}
