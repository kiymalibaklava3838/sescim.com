'use client'

import { DEFAULT_KUR, KurData } from './kur'

let cachedKur: KurData | null = null
let lastFetch = 0
let lastCacheDuration = 5 * 60 * 1000
const CACHE_DURATION = 5 * 60 * 1000 // 5 dakika bellek önbelleği (canlı kur)
const FALLBACK_CACHE_DURATION = 30 * 1000 // 30 saniye (kesinti anında kota dostu yeniden deneme)
let inFlightPromise: Promise<KurData> | null = null

/**
 * İstemci tarafında döviz kurunu çeker.
 * - In-flight promise deduplication ile aynı anda mount olan tüm bileşenler tek bir HTTP isteğini paylaşır.
 * - Canlı kuru 5 dakika, geçici fallback yanıtını ise yalnızca 30 saniye önbellekte tutar.
 */
export async function getKurClient(): Promise<KurData> {
  const now = Date.now()
  if (cachedKur && (now - lastFetch < lastCacheDuration)) {
    return cachedKur
  }

  // Eşzamanlı çağrıları tekilleştir
  if (inFlightPromise) {
    return inFlightPromise
  }

  inFlightPromise = (async () => {
    try {
      const res = await fetch('/api/kur')
      if (!res.ok) throw new Error('Kur yanıtı başarısız')
      const data: KurData = await res.json()

      if (data.fallback) {
        lastFetch = Date.now()
        lastCacheDuration = FALLBACK_CACHE_DURATION
        // Daha önce alınmış canlı bir kur varsa onu koru; yoksa gelen fallback'i döndür
        if (cachedKur && !cachedKur.fallback) {
          return cachedKur
        }
        cachedKur = data
        return data
      }

      cachedKur = data
      lastFetch = Date.now()
      lastCacheDuration = CACHE_DURATION
      return data
    } catch (err) {
      console.error('Kur çekilemedi:', err)
      lastFetch = Date.now()
      lastCacheDuration = FALLBACK_CACHE_DURATION
      return cachedKur || DEFAULT_KUR
    } finally {
      inFlightPromise = null
    }
  })()

  return inFlightPromise
}
