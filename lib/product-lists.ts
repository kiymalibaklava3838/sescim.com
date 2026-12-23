import { createClient } from '@/lib/supabase'

export interface SavedProduct {
  id: string
  slug?: string
  ad: string
  kategori: string
  fiyat?: number
  fiyat_doviz?: number | null
  para_birimi?: string
  orijinal_para_birimi?: string
  stok_durumu?: string
  stok_adedi?: number | null
  kritik_stok?: number | null
  marka?: string | null
  kullanim_alani?: string | null
  fotograf?: string | null
  fotograflar?: string[] | null
  indirimli_fiyat?: number | null
  has_discount?: boolean
  can_order?: boolean
  stok_etiketi?: string
  fiyat_sorunuz?: boolean
  fiyat_acik?: boolean
  has_variants?: boolean
  is_live_tl?: boolean
  flas_kampanya?: any
}

const FAV_KEY = 'akdag-favoriler'
const CMP_KEY = 'akdag-karsilastirma'
const MAX_COMPARE = 4
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

let cachedUserId: string | null = null
let syncTimeout: ReturnType<typeof setTimeout> | null = null
let pullInFlight: Promise<SavedProduct[] | null> | null = null
let storageListenerAttached = false

function ensureStorageListener() {
  if (typeof window === 'undefined' || storageListenerAttached) return
  storageListenerAttached = true
  window.addEventListener('storage', (e) => {
    if (e.key === FAV_KEY || e.key === CMP_KEY) {
      window.dispatchEvent(new Event('product-lists-updated'))
    }
  })
}

async function getAccessToken(): Promise<string | null> {
  try {
    const supabase = createClient()
    const { data } = await supabase.auth.getSession()
    cachedUserId = data.session?.user?.id || cachedUserId
    return data.session?.access_token || null
  } catch {
    return null
  }
}

export function setFavoritesUserId(uid: string | null) {
  cachedUserId = uid
}

function getList(key: string): SavedProduct[] {
  if (typeof window === 'undefined') return []
  ensureStorageListener()
  try {
    return JSON.parse(localStorage.getItem(key) || '[]')
  } catch {
    return []
  }
}

function setList(key: string, items: SavedProduct[]) {
  if (typeof window === 'undefined') return
  ensureStorageListener()
  try {
    localStorage.setItem(key, JSON.stringify(items))
  } catch {}
  window.dispatchEvent(new Event('product-lists-updated'))
}

export function getFavorites() {
  return getList(FAV_KEY)
}

export function getFavoritesCount() {
  return getFavorites().length
}

export function getCompareList() {
  return getList(CMP_KEY)
}

export function isFavorite(id: string) {
  return getFavorites().some((x) => x.id === id)
}

export function isCompared(id: string) {
  return getCompareList().some((x) => x.id === id)
}

export function syncFavoritesToAccount(items: SavedProduct[], immediate = false) {
  if (typeof window === 'undefined') return
  if (syncTimeout) clearTimeout(syncTimeout)

  const run = async () => {
    try {
      const token = await getAccessToken()
      if (!token) return
      const ids = Array.from(new Set(items.map((x) => x.id).filter((id) => UUID_RE.test(id))))
      await fetch('/api/favoriler', {
        method: 'PUT',
        keepalive: true,
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ ids }),
      })
    } catch {
      // Ağ hatasında yerel favori deneyimini bozma
    }
  }

  if (immediate) run()
  else syncTimeout = setTimeout(run, 400)
}

/**
 * Oturum açmış üyenin favorilerini hesaptan (`/api/favoriler`) canlı fiyat/stok/distribütör-kuralı ile çeker,
 * yerel favorilerle birleştirir (telefon ↔ bilgisayar tam senkron) ve boş cihaz asla hesabı silmez.
 */
export async function pullFavoritesFromAccount(): Promise<SavedProduct[] | null> {
  if (typeof window === 'undefined') return null
  if (pullInFlight) return pullInFlight

  pullInFlight = (async () => {
    try {
      const token = await getAccessToken()
      if (!token) return null

      const res = await fetch(`/api/favoriler?_t=${Date.now()}`, {
        method: 'GET',
        cache: 'no-store',
        headers: {
          Authorization: `Bearer ${token}`,
          'Cache-Control': 'no-cache',
        },
      })
      if (!res.ok) return null

      const json = await res.json().catch(() => null)
      const remoteItems: SavedProduct[] = Array.isArray(json?.items) ? json.items : []
      const remoteIds: string[] = Array.isArray(json?.ids) ? json.ids : remoteItems.map((x) => x.id)
      const localItems = getFavorites()

      const remoteSet = new Set(remoteIds)
      const localExtra = localItems.filter((x) => UUID_RE.test(x.id) && !remoteSet.has(x.id))

      // Canlı sunucu verileri öncelikli; yerelde olup hesapta olmayan misafir favoriler korunup hesaba aktarılır
      const mergedMap = new Map<string, SavedProduct>()
      for (const item of localExtra) mergedMap.set(item.id, item)
      for (const item of remoteItems) mergedMap.set(item.id, item)

      const merged = Array.from(mergedMap.values())
      setList(FAV_KEY, merged)

      if (localExtra.length > 0) {
        syncFavoritesToAccount(merged, false)
      }

      return merged
    } catch {
      return null
    } finally {
      pullInFlight = null
    }
  })()

  return pullInFlight
}

/**
 * `/favoriler` sayfası açıldığında çağrılır:
 * - Giriş yapmış kullanıcıda hesaptan canlı çeker ve senkronlar.
 * - Misafir kullanıcıda da yerel favori ID'lerini sunucudan canlı fiyat/indirim/stok/distribütör-kuralı ile yeniler.
 */
export async function hydrateLocalFavorites(): Promise<SavedProduct[]> {
  if (typeof window === 'undefined') return []
  const token = await getAccessToken()
  if (token) {
    const synced = await pullFavoritesFromAccount()
    if (synced) return synced
  }

  const localItems = getFavorites()
  const ids = Array.from(new Set(localItems.map((x) => x.id).filter((id) => UUID_RE.test(id))))
  if (ids.length === 0) return localItems

  try {
    const res = await fetch('/api/favoriler', {
      method: 'POST',
      cache: 'no-store',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ids }),
    })
    if (!res.ok) return localItems
    const json = await res.json().catch(() => null)
    const liveItems: SavedProduct[] = Array.isArray(json?.items) ? json.items : []
    if (liveItems.length > 0) {
      setList(FAV_KEY, liveItems)
      return liveItems
    }
    return localItems
  } catch {
    return localItems
  }
}

export function toggleFavorite(product: SavedProduct) {
  const list = getFavorites()
  if (list.some((x) => x.id === product.id)) {
    const next = list.filter((x) => x.id !== product.id)
    setList(FAV_KEY, next)
    syncFavoritesToAccount(next, false)
    return false
  }
  const next = [product, ...list]
  setList(FAV_KEY, next)
  syncFavoritesToAccount(next, false)
  return true
}

export function addManyFavorites(products: SavedProduct[]) {
  const list = getFavorites()
  const existingIds = new Set(list.map((x) => x.id))
  const toAdd = products.filter((p) => !existingIds.has(p.id))
  if (toAdd.length === 0) return 0
  const next = [...toAdd, ...list]
  setList(FAV_KEY, next)
  syncFavoritesToAccount(next, false)
  return toAdd.length
}

export function clearFavorites() {
  setList(FAV_KEY, [])
  syncFavoritesToAccount([], true)
}

export function toggleCompare(product: SavedProduct) {
  const list = getCompareList()
  if (list.some((x) => x.id === product.id)) {
    setList(
      CMP_KEY,
      list.filter((x) => x.id !== product.id)
    )
    return { active: false, overflow: false }
  }
  if (list.length >= MAX_COMPARE) {
    return { active: false, overflow: true }
  }
  setList(CMP_KEY, [...list, product])
  return { active: true, overflow: false }
}

export function clearCompareList() {
  setList(CMP_KEY, [])
}
