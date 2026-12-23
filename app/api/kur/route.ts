import { NextResponse } from 'next/server'
import { getKur } from '@/lib/kur'

export const revalidate = 300 // 5 dakika ISR önbellek

/**
 * Döviz kurları API rotası.
 * - Dinamik request header/ip bağımlılıkları kaldırılarak Vercel Edge CDN'de tam önbelleklenmesi sağlanmıştır.
 * - Her istek için Node.js serverless fonksiyonunun ayağa kalkmasını önler (0 CPU tüketimi).
 */
export async function GET() {
  const kurData = await getKur()
  const cacheControl = kurData.fallback
    ? 'public, max-age=30, s-maxage=30, stale-while-revalidate=60'
    : 'public, max-age=300, s-maxage=300, stale-while-revalidate=3600'

  return NextResponse.json(kurData, {
    headers: {
      'Cache-Control': cacheControl,
    },
  })
}
