import { NextRequest, NextResponse } from 'next/server'
import { revalidatePath, revalidateTag } from 'next/cache'
import { NO_STORE_HEADERS, verifyAdminRequest } from '@/lib/admin-api-auth'
import {
  getSeasonalThemeConfig,
  saveSeasonalThemeConfig,
} from '@/lib/seasonal-theme-server'

export const dynamic = 'force-dynamic'
export const revalidate = 0

export async function GET() {
  try {
    const config = await getSeasonalThemeConfig({ noCache: true })
    return NextResponse.json(config, { headers: NO_STORE_HEADERS })
  } catch (err: any) {
    return NextResponse.json({ error: err?.message || 'Sunucu hatası' }, { status: 500 })
  }
}

export async function POST(req: NextRequest) {
  try {
    const auth = await verifyAdminRequest(req)
    if (!auth.ok) {
      return NextResponse.json({ error: auth.error }, { status: auth.status })
    }

    const body = await req.json().catch(() => ({}))
    if (typeof body.newYearEnabled !== 'boolean') {
      return NextResponse.json({ error: 'newYearEnabled boolean değeri zorunludur.' }, { status: 400 })
    }

    const config = {
      newYearEnabled: body.newYearEnabled,
      updatedAt: new Date().toISOString(),
      updatedBy: auth.user.email || 'admin',
    }

    const saved = await saveSeasonalThemeConfig(config)
    if (!saved) {
      return NextResponse.json({ error: 'Tema ayarı kaydedilemedi.' }, { status: 500 })
    }

    try {
      revalidateTag('seasonal-theme')
      revalidatePath('/', 'layout')
      revalidatePath('/')
      revalidatePath('/kampanyalar')
      revalidatePath('/kampanya/yilbasi-indirimi')
    } catch (revalErr) {
      console.warn('[admin/seasonal-theme] Revalidate uyarısı:', revalErr)
    }

    return NextResponse.json({ success: true, config }, { headers: NO_STORE_HEADERS })
  } catch (err: any) {
    return NextResponse.json({ error: err?.message || 'Sunucu hatası' }, { status: 500 })
  }
}
