import { NextRequest, NextResponse } from 'next/server'
import { NO_STORE_HEADERS, verifyAdminRequest } from '@/lib/admin-api-auth'

export const dynamic = 'force-dynamic'
export const revalidate = 0

export async function GET(req: NextRequest) {
  try {
    const auth = await verifyAdminRequest(req)
    if (!auth.ok) {
      return NextResponse.json({ error: auth.error }, { status: auth.status })
    }
    const { db } = auth

    const [ordersRes, destekRes, yorumRes, stokRes] = await Promise.all([
      db
        .from('siparisler')
        .select('id', { count: 'exact', head: true })
        .in('durum', ['onaylandi', 'hazirlaniyor'])
        .neq('odeme_durumu', 'odeme_hatasi'),
      db
        .from('destek_talepleri')
        .select('id, konu, durum')
        .in('durum', ['acik', 'beklemede', 'inceleniyor']),
      db
        .from('urun_yorumlari')
        .select('id', { count: 'exact', head: true })
        .eq('onaylandi', false),
      db
        .from('stok_talepleri')
        .select('id', { count: 'exact', head: true })
        .eq('durum', 'bekliyor'),
    ])

    let iadeler = 0
    let destek = 0
    for (const row of destekRes.data || []) {
      const konu = String(row.konu || '').toUpperCase()
      if (konu.includes('[IADE]') || konu.includes('[DEGISIM]') || konu.includes('[IPTAL]')) {
        iadeler += 1
      } else {
        destek += 1
      }
    }

    return NextResponse.json(
      {
        siparisler: ordersRes.count || 0,
        iadeler,
        destek,
        yorumlar: yorumRes.count || 0,
        stokTalepleri: stokRes.count || 0,
      },
      { headers: NO_STORE_HEADERS }
    )
  } catch (err: any) {
    console.error('[admin/bildirim-sayilari] hata:', err)
    return NextResponse.json(
      { siparisler: 0, iadeler: 0, destek: 0, yorumlar: 0, stokTalepleri: 0 },
      { headers: NO_STORE_HEADERS }
    )
  }
}
