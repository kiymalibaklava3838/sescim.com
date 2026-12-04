import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@supabase/supabase-js'
import { revalidatePath, revalidateTag } from 'next/cache'
import { getProductVariants, setProductVariants } from '@/lib/product-variants'

export const dynamic = 'force-dynamic'

const getSupabaseAdmin = () =>
  createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
    { auth: { autoRefreshToken: false, persistSession: false } }
  )

async function verifyAdmin(req: NextRequest): Promise<boolean> {
  const authHeader = req.headers.get('Authorization')
  if (!authHeader) return false
  const token = authHeader.replace('Bearer ', '').trim()
  if (!token) return false

  const db = getSupabaseAdmin()
  const { data: { user }, error } = await db.auth.getUser(token)
  if (error || !user) return false

  const { data: adminRow } = await db
    .from('site_admins')
    .select('user_id')
    .eq('user_id', user.id)
    .maybeSingle()

  return !!adminRow
}

export async function GET(req: NextRequest) {
  try {
    if (!(await verifyAdmin(req))) {
      return NextResponse.json({ error: 'Yetkisiz erişim' }, { status: 401 })
    }

    const urunId = req.nextUrl.searchParams.get('urun_id') || ''
    if (!urunId) {
      return NextResponse.json({ error: 'urun_id zorunludur' }, { status: 400 })
    }

    const varyantlar = await getProductVariants(urunId, { noCache: true })
    return NextResponse.json(
      { varyantlar },
      { headers: { 'Cache-Control': 'no-store' } }
    )
  } catch (err: any) {
    return NextResponse.json({ error: err.message || 'Sunucu hatası' }, { status: 500 })
  }
}

export async function POST(req: NextRequest) {
  try {
    if (!(await verifyAdmin(req))) {
      return NextResponse.json({ error: 'Yetkisiz erişim' }, { status: 401 })
    }

    const body = await req.json().catch(() => ({}))
    const { urun_id, slug, varyantlar } = body

    if (!urun_id) {
      return NextResponse.json({ error: 'urun_id zorunludur' }, { status: 400 })
    }

    const saved = await setProductVariants(urun_id, Array.isArray(varyantlar) ? varyantlar : [])

    try {
      revalidateTag('product-variants')
      revalidateTag('products')
      revalidateTag('product-detail')
      revalidatePath('/urunler')
      revalidatePath('/arama')
      revalidatePath('/')
      if (slug) revalidatePath(`/urun/${slug}`)
      revalidatePath(`/urun/${urun_id}`)
    } catch {}

    return NextResponse.json({ success: true, varyantlar: saved })
  } catch (err: any) {
    return NextResponse.json({ error: err.message || 'Varyantlar kaydedilemedi' }, { status: 500 })
  }
}
