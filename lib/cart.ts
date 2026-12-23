import { isQuoteOnlyProduct } from './distributor-rules'
import { createClient } from '@/lib/supabase'
import { buildCartItemKey } from './product-variants'

export interface CartItem {
  id: string
  cart_key?: string                        // Çoklu varyant desteği için benzersiz satır anahtarı
  slug?: string
  ad: string
  kategori: string
  fotograf: string
  fiyat: number                          // TL karşılığı (ödeme için, baz fiyat)
  fiyat_doviz?: number                   // Orijinal döviz fiyatı (gösterim için)
  para_birimi?: string                   // USD / EUR / TRY
  indirimli_fiyat: number | null         // TL karşılığı (baz indirimli fiyat)
  indirimli_fiyat_doviz?: number | null  // Orijinal döviz
  indirimli_fiyat_pb?: string | null     // İndirimin para birimi (TRY / USD / EUR)
  adet: number
  stok_adedi?: number | null             // Bilinen maksimum stok (null/undefined = limitsiz)
  marka?: string | null
  fiyat_sorunuz?: boolean
  fiyat_acik?: boolean
  varyant_secimleri?: Record<string, string>
  varyant_etiket?: string
  varyant_fiyat_farki?: number           // Varyanta bağlı ek TL farkı (+500 vb.)
}

export function getCartItemKey(item: {
  id: string
  cart_key?: string
  varyant_secimleri?: Record<string, string> | null
}): string {
  return item.cart_key || buildCartItemKey(item.id, item.varyant_secimleri)
}

export interface AddToCartResult {
  ok: boolean
  reason?: 'quote_only' | 'out_of_stock' | 'max_stock'
  maxStock?: number
  newQty?: number
}

const CART_KEY = 'akdag-sepet'
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

let syncTimeout: ReturnType<typeof setTimeout> | null = null
let cachedUserId: string | null = null
let storageListenerAttached = false
let pullInFlight: Promise<void> | null = null

function ensureStorageListener() {
  if (typeof window === 'undefined' || storageListenerAttached) return
  storageListenerAttached = true
  window.addEventListener('storage', (e) => {
    if (e.key === CART_KEY) {
      window.dispatchEvent(new Event('cart-updated'))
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

async function getUserId() {
  if (cachedUserId) return cachedUserId
  const supabase = createClient()
  const { data } = await supabase.auth.getSession()
  cachedUserId = data.session?.user?.id || null
  return cachedUserId
}

// Global olarak kullanıcı değiştiğinde çağrılması için:
export function setCartUserId(uid: string | null) {
  cachedUserId = uid
}

/**
 * Hesaptaki sepeti sunucudan (`/api/sepet`) çeker ve yerel sepetle çift yönlü birleştirir.
 * Telefondan eklenen ürünler bilgisayarda oturum açıldığında (veya sekme aktif olduğunda) otomatik görünür;
 * boş bir bilgisayar tarayıcısı telefon sepetini ASLA silmez.
 */
export async function pullCartFromSupabase(): Promise<void> {
  if (typeof window === 'undefined') return
  if (pullInFlight) return pullInFlight

  pullInFlight = (async () => {
    try {
      const token = await getAccessToken()
      if (!token) return

      const res = await fetch(`/api/sepet?_t=${Date.now()}`, {
        method: 'GET',
        cache: 'no-store',
        headers: {
          Authorization: `Bearer ${token}`,
          'Cache-Control': 'no-cache',
        },
      })
      if (!res.ok) return

      const json = await res.json().catch(() => null)
      const dbItems: CartItem[] = Array.isArray(json?.items) ? json.items : []
      if (dbItems.length === 0) {
        // Uzak sepet boşsa ve yerelde ürün varsa (ör. giriş öncesi eklenmiş) hesaba yükle
        const localOnly = getCart()
        if (localOnly.length > 0) {
          syncCartToSupabase(localOnly, false)
        }
        return
      }

      const localCart = getCart()
      const merged: CartItem[] = [...localCart]
      let changed = false
      let localHasNewerData = false

      for (const dbItem of dbItems) {
        const dbKey = getCartItemKey(dbItem)
        const existing = merged.find((c) => c.id === dbItem.id || getCartItemKey(c) === dbKey)

        if (!existing) {
          // Telefondan/diğer cihazdan eklenen ürün yerelde yok -> doğrudan sepete ekle!
          merged.push({ ...dbItem, cart_key: dbKey })
          changed = true
        } else {
          // Canlı fiyat ve stok bilgisini güncelle
          if (
            existing.fiyat !== dbItem.fiyat ||
            existing.indirimli_fiyat !== dbItem.indirimli_fiyat ||
            existing.stok_adedi !== dbItem.stok_adedi
          ) {
            existing.fiyat = dbItem.fiyat
            existing.fiyat_doviz = dbItem.fiyat_doviz ?? existing.fiyat_doviz
            existing.para_birimi = dbItem.para_birimi ?? existing.para_birimi
            existing.indirimli_fiyat = dbItem.indirimli_fiyat
            existing.indirimli_fiyat_doviz = dbItem.indirimli_fiyat_doviz
            existing.indirimli_fiyat_pb = dbItem.indirimli_fiyat_pb
            if (dbItem.stok_adedi !== undefined) existing.stok_adedi = dbItem.stok_adedi
            changed = true
          }

          const limit =
            typeof dbItem.stok_adedi === 'number' && dbItem.stok_adedi > 0
              ? dbItem.stok_adedi
              : null
          const targetQty = Math.max(existing.adet, dbItem.adet)
          const cappedQty = limit !== null ? Math.min(targetQty, limit) : targetQty

          if (cappedQty !== existing.adet) {
            existing.adet = cappedQty
            changed = true
          }
          if (existing.adet > dbItem.adet) {
            localHasNewerData = true
          }
        }
      }

      // Yerelde olup DB'de henüz olmayan ürün var mı?
      for (const localItem of localCart) {
        if (UUID_RE.test(localItem.id) && !dbItems.some((d) => d.id === localItem.id)) {
          localHasNewerData = true
          break
        }
      }

      if (changed) {
        try {
          localStorage.setItem(CART_KEY, JSON.stringify(merged))
        } catch {}
        window.dispatchEvent(new Event('cart-updated'))
      }

      if (localHasNewerData) {
        syncCartToSupabase(merged, false)
      }
    } catch {
      // Ağ hatasında yerel sepet akışını bozma
    } finally {
      pullInFlight = null
    }
  })()

  return pullInFlight
}

function syncCartToSupabase(items: CartItem[], immediate = false) {
  if (typeof window === 'undefined') return
  if (syncTimeout) clearTimeout(syncTimeout)

  const runSync = async () => {
    try {
      const token = await getAccessToken()
      if (!token) return

      const validItems = items.filter((i) => UUID_RE.test(i.id))
      const payloadItems = validItems.map((i) => ({ urun_id: i.id, adet: i.adet }))

      await fetch('/api/sepet', {
        method: 'PUT',
        keepalive: true,
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ items: payloadItems }),
      })
    } catch {
      // Ağ hatasında yerel sepet akışını bozma
    }
  }

  if (immediate) {
    runSync()
  } else {
    syncTimeout = setTimeout(runSync, 400)
  }
}

export function getCart(): CartItem[] {
  if (typeof window === 'undefined') return []
  ensureStorageListener()
  try {
    return JSON.parse(localStorage.getItem(CART_KEY) || '[]')
  } catch {
    return []
  }
}

export function saveCart(items: CartItem[]) {
  if (typeof window === 'undefined') return
  ensureStorageListener()
  try {
    localStorage.setItem(CART_KEY, JSON.stringify(items))
  } catch {}
  window.dispatchEvent(new Event('cart-updated'))
  syncCartToSupabase(items)
}

export function addToCart(item: Omit<CartItem, 'adet'>, qty = 1): AddToCartResult {
  if (isQuoteOnlyProduct({ marka: item.marka, ad: item.ad, fiyat_sorunuz: item.fiyat_sorunuz, fiyat_acik: item.fiyat_acik })) {
    return { ok: false, reason: 'quote_only' }
  }

  const incomingStock =
    typeof item.stok_adedi === 'number' && Number.isFinite(item.stok_adedi) && item.stok_adedi >= 0
      ? Math.floor(item.stok_adedi)
      : null

  if (incomingStock === 0) {
    return { ok: false, reason: 'out_of_stock', maxStock: 0 }
  }

  const addQty = Math.max(1, Math.floor(qty || 1))
  const cart = getCart()
  const key = getCartItemKey(item)
  const existing = cart.find((c) => getCartItemKey(c) === key)

  let newQty = addQty

  if (existing) {
    const existingStock =
      typeof existing.stok_adedi === 'number' && Number.isFinite(existing.stok_adedi) && existing.stok_adedi >= 0
        ? Math.floor(existing.stok_adedi)
        : null
    const limit = incomingStock ?? existingStock

    // Fiyat ve meta bilgilerini güncel tut
    existing.cart_key = key
    existing.fiyat = item.fiyat
    existing.fiyat_doviz = item.fiyat_doviz ?? existing.fiyat_doviz
    existing.para_birimi = item.para_birimi ?? existing.para_birimi
    existing.indirimli_fiyat = item.indirimli_fiyat
    existing.indirimli_fiyat_pb = item.indirimli_fiyat_pb
    existing.indirimli_fiyat_doviz = item.indirimli_fiyat_doviz
    if (item.varyant_secimleri) existing.varyant_secimleri = item.varyant_secimleri
    if (item.varyant_etiket !== undefined) existing.varyant_etiket = item.varyant_etiket
    if (item.varyant_fiyat_farki !== undefined) existing.varyant_fiyat_farki = item.varyant_fiyat_farki
    if (item.slug) existing.slug = item.slug
    if (limit !== null) existing.stok_adedi = limit

    if (limit !== null && existing.adet >= limit) {
      saveCart(cart)
      if (typeof window !== 'undefined') {
        window.dispatchEvent(
          new CustomEvent('cart-stock-limit', {
            detail: { id: item.id, ad: item.ad, maxStock: limit },
          })
        )
      }
      return { ok: false, reason: 'max_stock', maxStock: limit, newQty: existing.adet }
    }

    newQty = limit !== null ? Math.min(existing.adet + addQty, limit) : existing.adet + addQty
    existing.adet = newQty
  } else {
    newQty = incomingStock !== null ? Math.min(addQty, incomingStock) : addQty
    cart.push({
      ...item,
      cart_key: key,
      stok_adedi: incomingStock,
      adet: newQty,
    })
  }

  saveCart(cart)

  if (typeof window !== 'undefined') {
    const unitPrice = (item.indirimli_fiyat || item.fiyat) + (Number(item.varyant_fiyat_farki) || 0)
    window.dispatchEvent(
      new CustomEvent('cart-item-added', {
        detail: {
          id: item.id,
          ad: item.varyant_etiket ? `${item.ad} (${item.varyant_etiket})` : item.ad,
          fotograf: item.fotograf,
          fiyat: unitPrice,
          adet: addQty,
        },
      })
    )
  }

  return { ok: true, newQty }
}

export function addManyToCart(items: Array<Omit<CartItem, 'adet'> & { adet: number }>): number {
  const allowed = items.filter(
    (i) => !isQuoteOnlyProduct({ marka: i.marka, ad: i.ad, fiyat_sorunuz: i.fiyat_sorunuz, fiyat_acik: i.fiyat_acik })
  )
  if (allowed.length === 0) return 0

  const cart = getCart()
  let addedProducts = 0
  let firstAdded: (Omit<CartItem, 'adet'> & { adet: number }) | null = null

  for (const incoming of allowed) {
    const incomingStock =
      typeof incoming.stok_adedi === 'number' && Number.isFinite(incoming.stok_adedi) && incoming.stok_adedi >= 0
        ? Math.floor(incoming.stok_adedi)
        : null
    if (incomingStock === 0) continue

    const addQty = Math.max(1, Math.floor(incoming.adet || 1))
    const key = getCartItemKey(incoming)
    const existing = cart.find((c) => getCartItemKey(c) === key)

    if (existing) {
      const limit = incomingStock ?? (typeof existing.stok_adedi === 'number' ? existing.stok_adedi : null)
      if (limit !== null) existing.stok_adedi = limit
      existing.cart_key = key
      existing.fiyat = incoming.fiyat
      existing.indirimli_fiyat = incoming.indirimli_fiyat
      existing.indirimli_fiyat_pb = incoming.indirimli_fiyat_pb
      existing.indirimli_fiyat_doviz = incoming.indirimli_fiyat_doviz
      if (incoming.slug) existing.slug = incoming.slug

      const nextQty = limit !== null ? Math.min(existing.adet + addQty, limit) : existing.adet + addQty
      if (nextQty > existing.adet) {
        existing.adet = nextQty
        addedProducts += 1
        if (!firstAdded) firstAdded = incoming
      }
    } else {
      const nextQty = incomingStock !== null ? Math.min(addQty, incomingStock) : addQty
      cart.push({ ...incoming, cart_key: key, stok_adedi: incomingStock, adet: nextQty })
      addedProducts += 1
      if (!firstAdded) firstAdded = incoming
    }
  }

  if (addedProducts === 0) return 0

  saveCart(cart)

  if (typeof window !== 'undefined' && firstAdded) {
    window.dispatchEvent(
      new CustomEvent('cart-item-added', {
        detail: {
          id: firstAdded.id,
          ad: addedProducts === 1 ? firstAdded.ad : `${addedProducts} ürün sepete eklendi`,
          fotograf: firstAdded.fotograf,
          fiyat: firstAdded.indirimli_fiyat || firstAdded.fiyat,
        },
      })
    )
  }

  return addedProducts
}

export function removeFromCart(idOrKey: string) {
  saveCart(getCart().filter((c) => getCartItemKey(c) !== idOrKey && c.id !== idOrKey))
}

export function updateQty(idOrKey: string, adet: number): { ok: boolean; reason?: 'max_stock'; maxStock?: number } {
  if (adet <= 0) {
    removeFromCart(idOrKey)
    return { ok: true }
  }
  const cart = getCart()
  const item = cart.find((c) => getCartItemKey(c) === idOrKey || c.id === idOrKey)
  if (!item) return { ok: false }

  const limit =
    typeof item.stok_adedi === 'number' && Number.isFinite(item.stok_adedi) && item.stok_adedi > 0
      ? Math.floor(item.stok_adedi)
      : null

  if (limit !== null && adet > limit) {
    item.adet = limit
    saveCart(cart)
    if (typeof window !== 'undefined') {
      window.dispatchEvent(
        new CustomEvent('cart-stock-limit', {
          detail: { id: item.id, ad: item.ad, maxStock: limit },
        })
      )
    }
    return { ok: false, reason: 'max_stock', maxStock: limit }
  }

  item.adet = Math.floor(adet)
  saveCart(cart)
  return { ok: true }
}

export function clearCart() {
  if (typeof window === 'undefined') return
  ensureStorageListener()
  try {
    localStorage.setItem(CART_KEY, '[]')
  } catch {}
  window.dispatchEvent(new Event('cart-updated'))
  syncCartToSupabase([], true)
}

export function getCartCount(): number {
  return getCart().reduce((sum, i) => sum + i.adet, 0)
}

export function getCartTotal(): number {
  return Math.ceil(
    getCart().reduce((sum, i) => {
      const basePrice = i.indirimli_fiyat ? i.indirimli_fiyat : i.fiyat
      const price = basePrice + (Number(i.varyant_fiyat_farki) || 0)
      return sum + price * i.adet
    }, 0)
  )
}
