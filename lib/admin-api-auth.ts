import { NextRequest } from 'next/server'
import { createClient, type SupabaseClient, type User } from '@supabase/supabase-js'

export const ADMIN_EMAILS = [
  'ahmetakdag1355@gmail.com',
  'ahmetakdag1660@gmail.com',
  'info@akdagelektronik.com.tr',
  'info@sescim.com',
]

export function createAdminDb(): SupabaseClient {
  const url = (process.env.NEXT_PUBLIC_SUPABASE_URL || '').trim()
  const key = (process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim()
  return createClient(url, key, {
    auth: { autoRefreshToken: false, persistSession: false },
  })
}

export function createAkdagAdminDb(): SupabaseClient {
  const url = (process.env.NEXT_PUBLIC_AKDAG_SUPABASE_URL || '').trim()
  const key = (process.env.AKDAG_SERVICE_ROLE_KEY || '').trim()
  return createClient(url, key, {
    auth: { autoRefreshToken: false, persistSession: false },
  })
}

export type AdminAuthResult =
  | { ok: true; user: User; db: SupabaseClient }
  | { ok: false; status: number; error: string }

/**
 * Authorization Bearer token veya Supabase auth cookie'sinden admin yetkisini doğrular.
 * `site_admins` tablosunu ve yedek `ADMIN_EMAILS` listesini (self-healing insert ile) kontrol eder.
 */
export async function verifyAdminRequest(req: NextRequest): Promise<AdminAuthResult> {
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

  if (!token) {
    return { ok: false, status: 401, error: 'Yetkisiz erişim: Oturum anahtarı bulunamadı' }
  }

  const {
    data: { user },
    error: authErr,
  } = await db.auth.getUser(token)

  if (authErr || !user) {
    return { ok: false, status: 401, error: 'Geçersiz oturum' }
  }

  const { data: adminCheck } = await db
    .from('site_admins')
    .select('user_id')
    .eq('user_id', user.id)
    .maybeSingle()

  const isEmailAdmin = !!user.email && ADMIN_EMAILS.includes(user.email.toLowerCase())

  if (!adminCheck && !isEmailAdmin) {
    return { ok: false, status: 403, error: 'Admin yetkisi gerekli' }
  }

  if (!adminCheck && isEmailAdmin) {
    try {
      await db.from('site_admins').insert({ user_id: user.id })
    } catch {
      // Self-healing ekleme başarısız olsa da yetkili admin devam eder
    }
  }

  return { ok: true, user, db }
}

/**
 * Vercel/Next.js/CDN için önbelleksiz JSON yanıt başlıkları.
 */
export const NO_STORE_HEADERS: Record<string, string> = {
  'Cache-Control': 'no-store, no-cache, must-revalidate, proxy-revalidate, max-age=0, s-maxage=0',
  'CDN-Cache-Control': 'no-store',
  'Vercel-CDN-Cache-Control': 'no-store',
  Pragma: 'no-cache',
  Expires: '0',
  'Surrogate-Control': 'no-store',
}
