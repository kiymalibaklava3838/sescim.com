import { createClient } from '@supabase/supabase-js'
import { isNewYearThemeEnabled } from '@/lib/seasonal-theme'

export interface SeasonalThemeConfig {
  newYearEnabled: boolean
  updatedAt?: string
  updatedBy?: string
}

const BUCKET = 'kampanya-gorselleri'
const CONFIG_PATH = 'config/seasonal-theme.json'

/**
 * Sezonluk tema ayarını Supabase Storage'dan okur.
 * Önemli: cookies() / headers() çağırmaz, bu yüzden statik sayfalar statik kalır.
 * Storage dosyası henüz yoksa veya hata oluşursa `isNewYearThemeEnabled()` varsayılanına döner.
 */
export async function getSeasonalThemeConfig(options?: {
  noCache?: boolean
}): Promise<SeasonalThemeConfig> {
  const fallback: SeasonalThemeConfig = {
    newYearEnabled: isNewYearThemeEnabled(),
  }

  const baseUrl = (process.env.NEXT_PUBLIC_SUPABASE_URL || '').trim()
  const serviceKey = (process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim()
  if (!baseUrl) return fallback

  const noCache = options?.noCache === true
  const cacheBust = noCache ? `?t=${Date.now()}` : ''
  const fetchInit: RequestInit & { next?: { revalidate?: number; tags?: string[] } } = noCache
    ? { cache: 'no-store', signal: AbortSignal.timeout(3000) }
    : { next: { revalidate: 86400, tags: ['seasonal-theme'] }, signal: AbortSignal.timeout(3000) }

  if (serviceKey) {
    try {
      const res = await fetch(`${baseUrl}/storage/v1/object/${BUCKET}/${CONFIG_PATH}${cacheBust}`, {
        ...fetchInit,
        headers: {
          apikey: serviceKey,
          Authorization: `Bearer ${serviceKey}`,
        },
      })
      if (res.ok) {
        const json = await res.json()
        if (json && typeof json.newYearEnabled === 'boolean') {
          return {
            newYearEnabled: json.newYearEnabled,
            updatedAt: json.updatedAt,
            updatedBy: json.updatedBy,
          }
        }
      }
    } catch {}
  }

  try {
    const res = await fetch(`${baseUrl}/storage/v1/object/public/${BUCKET}/${CONFIG_PATH}${cacheBust}`, fetchInit)
    if (res.ok) {
      const json = await res.json()
      if (json && typeof json.newYearEnabled === 'boolean') {
        return {
          newYearEnabled: json.newYearEnabled,
          updatedAt: json.updatedAt,
          updatedBy: json.updatedBy,
        }
      }
    }
  } catch {}

  return fallback
}

export async function saveSeasonalThemeConfig(
  config: SeasonalThemeConfig
): Promise<boolean> {
  const url = (process.env.NEXT_PUBLIC_SUPABASE_URL || '').trim()
  const key = (process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim()
  if (!url || !key) return false

  try {
    const admin = createClient(url, key, {
      auth: { autoRefreshToken: false, persistSession: false },
    })
    const payload = JSON.stringify({
      newYearEnabled: Boolean(config.newYearEnabled),
      updatedAt: config.updatedAt || new Date().toISOString(),
      updatedBy: config.updatedBy || 'admin',
    })
    const { error } = await admin.storage.from(BUCKET).upload(CONFIG_PATH, payload, {
      contentType: 'application/json',
      upsert: true,
      cacheControl: '0',
    })
    if (error) {
      console.error('[seasonal-theme-server] Save error:', error)
      return false
    }
    return true
  } catch (e) {
    console.error('[seasonal-theme-server] Save exception:', e)
    return false
  }
}
