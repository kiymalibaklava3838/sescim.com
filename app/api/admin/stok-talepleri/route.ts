import { NextRequest, NextResponse } from 'next/server'
import { createAkdagAdminDb, NO_STORE_HEADERS, verifyAdminRequest } from '@/lib/admin-api-auth'
import { resolveStock } from '@/lib/product-stock'

export const dynamic = 'force-dynamic'
export const revalidate = 0

export async function GET(req: NextRequest) {
  try {
    const auth = await verifyAdminRequest(req)
    if (!auth.ok) {
      return NextResponse.json({ error: auth.error }, { status: auth.status })
    }
    const { db } = auth
    const akdagDb = createAkdagAdminDb()

    const { data: rows, error } = await db
      .from('stok_talepleri')
      .select('id, urun_id, email, telefon, durum, created_at, updated_at')
      .order('created_at', { ascending: false })
      .limit(500)

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 })
    }

    const list = rows || []
    const urunIds = Array.from(new Set(list.map((r: any) => r.urun_id).filter(Boolean)))

    const productMap = new Map<string, any>()
    const pricingMap = new Map<string, any>()

    if (urunIds.length > 0) {
      const [akdagRes, sescimRes, pricingRes] = await Promise.all([
        akdagDb
          .from('urunler')
          .select('id, ad, slug, marka, fotograflar, stok_adedi, stok_durumu, kritik_stok, fiyat')
          .in('id', urunIds),
        db
          .from('urunler')
          .select('id, ad, slug, marka, fotograflar, stok_adedi, stok_durumu, kritik_stok, fiyat')
          .in('id', urunIds),
        db
          .from('sescim_fiyatlar')
          .select('urun_id, sescim_stok, sescim_stok_durumu, sescim_aktif, sescim_fiyat')
          .in('urun_id', urunIds),
      ])

      for (const p of akdagRes.data || []) productMap.set(p.id, p)
      for (const p of sescimRes.data || []) {
        if (!productMap.has(p.id)) productMap.set(p.id, p)
      }
      for (const pr of pricingRes.data || []) pricingMap.set(pr.urun_id, pr)
    }

    const enriched = list.map((r: any) => {
      const p = productMap.get(r.urun_id)
      const pr = pricingMap.get(r.urun_id)
      const stock = p
        ? resolveStock({
            ...p,
            sescim_stok: pr?.sescim_stok,
            sescim_stok_durumu: pr?.sescim_stok_durumu,
          })
        : { isOrderable: false, badgeLabel: 'Bilinmiyor' }

      return {
        ...r,
        urun: p
          ? {
              id: p.id,
              ad: p.ad,
              slug: p.slug || p.id,
              marka: p.marka || null,
              fotograf: Array.isArray(p.fotograflar) && p.fotograflar[0] ? p.fotograflar[0] : null,
              isOrderable: pr?.sescim_aktif === false ? false : stock.isOrderable,
              stok_adedi: pr?.sescim_stok ?? p.stok_adedi ?? 0,
              stok_etiketi: stock.badgeLabel,
            }
          : null,
      }
    })

    // Ürün bazlı özet
    const groupMap = new Map<string, any>()
    let bekleyen = 0
    let stogaGiren = 0
    let bildirildi = 0

    for (const r of enriched) {
      if (r.durum === 'bekliyor') {
        bekleyen += 1
        if (r.urun?.isOrderable) stogaGiren += 1
      } else {
        bildirildi += 1
      }

      const key = r.urun_id
      const existing = groupMap.get(key) || {
        urun_id: key,
        urun: r.urun,
        bekleyen_sayisi: 0,
        bildirildi_sayisi: 0,
        son_talep: r.created_at,
        musteriler: [],
      }
      if (r.durum === 'bekliyor') existing.bekleyen_sayisi += 1
      else existing.bildirildi_sayisi += 1
      if (new Date(r.created_at).getTime() > new Date(existing.son_talep).getTime()) {
        existing.son_talep = r.created_at
      }
      existing.musteriler.push({
        id: r.id,
        email: r.email,
        telefon: r.telefon,
        durum: r.durum,
        created_at: r.created_at,
      })
      groupMap.set(key, existing)
    }

    const groupedByProduct = Array.from(groupMap.values()).sort((a, b) => {
      if (b.bekleyen_sayisi !== a.bekleyen_sayisi) return b.bekleyen_sayisi - a.bekleyen_sayisi
      return new Date(b.son_talep).getTime() - new Date(a.son_talep).getTime()
    })

    return NextResponse.json(
      {
        talepler: enriched,
        groupedByProduct,
        summary: { bekleyen, stogaGiren, bildirildi },
      },
      { headers: NO_STORE_HEADERS }
    )
  } catch (err: any) {
    console.error('[admin/stok-talepleri] GET hata:', err)
    return NextResponse.json({ error: err?.message || 'Sunucu hatası' }, { status: 500 })
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const auth = await verifyAdminRequest(req)
    if (!auth.ok) {
      return NextResponse.json({ error: auth.error }, { status: auth.status })
    }
    const { db } = auth
    const { searchParams } = new URL(req.url)
    const id = (searchParams.get('id') || '').trim()

    if (!id) {
      return NextResponse.json({ error: 'Talep ID zorunludur' }, { status: 400 })
    }

    const { error } = await db.from('stok_talepleri').delete().eq('id', id)
    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 })
    }

    return NextResponse.json({ success: true })
  } catch (err: any) {
    return NextResponse.json({ error: err?.message || 'Sunucu hatası' }, { status: 500 })
  }
}
