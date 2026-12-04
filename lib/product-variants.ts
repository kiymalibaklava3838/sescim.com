import { createClient } from '@supabase/supabase-js'

export interface VariantOption {
  id: string
  label: string
  stokta: boolean
  fiyat_farki?: number
  renk_kodu?: string
  aciklama?: string
}

export interface VariantGroup {
  id: string
  ad: string
  zorunlu: boolean
  tip: 'buton' | 'renk'
  uyari_notu?: string
  secenekler: VariantOption[]
}

export type ProductVariantsMap = Record<string, VariantGroup[]>

export interface VariantPreset {
  key: string
  label: string
  group: Omit<VariantGroup, 'id'>
}

export const VARIANT_PRESETS: VariantPreset[] = [
  {
    key: 'frekans',
    label: 'Frekans Aralığı (Mikrofon)',
    group: {
      ad: 'Frekans Aralığı',
      zorunlu: true,
      tip: 'buton',
      uyari_notu: 'Mevcut alıcınızın arkasındaki veya ekranındaki frekans bandını kontrol ederek uyumlu aralığı seçiniz.',
      secenekler: [
        { id: 'a-bandi', label: 'A Bandı (518-542 MHz)', stokta: true, fiyat_farki: 0 },
        { id: 'b-bandi', label: 'B Bandı (542-566 MHz)', stokta: true, fiyat_farki: 0 },
        { id: 'c-bandi', label: 'C Bandı (614-638 MHz)', stokta: true, fiyat_farki: 0 },
        { id: 'd-bandi', label: 'D Bandı (638-662 MHz)', stokta: true, fiyat_farki: 0 },
      ],
    },
  },
  {
    key: 'surum',
    label: 'Sürüm / Versiyon',
    group: {
      ad: 'Cihaz Sürümü',
      zorunlu: true,
      tip: 'buton',
      uyari_notu: 'Eski ve yeni sürüm cihazlar birbirleriyle uyumlu olmayabilir. Lütfen cihaz sürümünüzü seçiniz.',
      secenekler: [
        { id: 'yeni-surum', label: 'Yeni Sürüm', stokta: true, fiyat_farki: 0 },
        { id: 'eski-surum', label: 'Eski Sürüm', stokta: true, fiyat_farki: 0 },
      ],
    },
  },
  {
    key: 'renk',
    label: 'Renk',
    group: {
      ad: 'Renk',
      zorunlu: true,
      tip: 'renk',
      secenekler: [
        { id: 'siyah', label: 'Siyah', stokta: true, fiyat_farki: 0, renk_kodu: '#111827' },
        { id: 'beyaz', label: 'Beyaz', stokta: true, fiyat_farki: 0, renk_kodu: '#f8fafc' },
      ],
    },
  },
  {
    key: 'uzunluk',
    label: 'Kablo Uzunluğu',
    group: {
      ad: 'Kablo Uzunluğu',
      zorunlu: true,
      tip: 'buton',
      secenekler: [
        { id: '3m', label: '3 Metre', stokta: true, fiyat_farki: 0 },
        { id: '5m', label: '5 Metre', stokta: true, fiyat_farki: 0 },
        { id: '10m', label: '10 Metre', stokta: true, fiyat_farki: 0 },
      ],
    },
  },
  {
    key: 'empedans',
    label: 'Empedans (Ohm)',
    group: {
      ad: 'Empedans',
      zorunlu: true,
      tip: 'buton',
      secenekler: [
        { id: '8-ohm', label: '8 Ohm', stokta: true, fiyat_farki: 0 },
        { id: '4-ohm', label: '4 Ohm', stokta: true, fiyat_farki: 0 },
      ],
    },
  },
]

export function slugifyVariantKey(input: string): string {
  const trMap: Record<string, string> = {
    ç: 'c', Ç: 'c',
    ğ: 'g', Ğ: 'g',
    ı: 'i', İ: 'i', I: 'i',
    ö: 'o', Ö: 'o',
    ş: 's', Ş: 's',
    ü: 'u', Ü: 'u',
  }
  const clean = (input || '')
    .split('')
    .map((ch) => trMap[ch] ?? ch)
    .join('')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40)
  return clean || 'secenek'
}

export function normalizeVariantGroups(raw: any): VariantGroup[] {
  if (!Array.isArray(raw)) return []
  const usedGroupIds = new Set<string>()
  const groups: VariantGroup[] = []

  for (const g of raw) {
    if (!g || typeof g !== 'object') continue
    const ad = String(g.ad || '').trim().slice(0, 50)
    if (!ad) continue

    let gid = slugifyVariantKey(g.id || ad)
    let suffix = 2
    while (usedGroupIds.has(gid)) {
      gid = `${slugifyVariantKey(g.id || ad)}-${suffix++}`
    }
    usedGroupIds.add(gid)

    const usedOptIds = new Set<string>()
    const secenekler: VariantOption[] = []
    for (const opt of Array.isArray(g.secenekler) ? g.secenekler : []) {
      if (!opt || typeof opt !== 'object') continue
      const label = String(opt.label || '').trim().slice(0, 60)
      if (!label) continue
      let oid = slugifyVariantKey(opt.id || label)
      let oSuffix = 2
      while (usedOptIds.has(oid)) {
        oid = `${slugifyVariantKey(opt.id || label)}-${oSuffix++}`
      }
      usedOptIds.add(oid)

      const diffNum = Number(opt.fiyat_farki)
      secenekler.push({
        id: oid,
        label,
        stokta: opt.stokta !== false,
        fiyat_farki: Number.isFinite(diffNum) && diffNum >= 0 ? Math.round(diffNum) : 0,
        renk_kodu: typeof opt.renk_kodu === 'string' && opt.renk_kodu.trim() ? opt.renk_kodu.trim().slice(0, 20) : undefined,
        aciklama: typeof opt.aciklama === 'string' && opt.aciklama.trim() ? opt.aciklama.trim().slice(0, 100) : undefined,
      })
    }

    if (secenekler.length === 0) continue

    groups.push({
      id: gid,
      ad,
      zorunlu: g.zorunlu !== false,
      tip: g.tip === 'renk' ? 'renk' : 'buton',
      uyari_notu: typeof g.uyari_notu === 'string' && g.uyari_notu.trim() ? g.uyari_notu.trim().slice(0, 200) : undefined,
      secenekler,
    })
  }

  return groups
}

/**
 * Seçilen varyantları okunabilir etikete çevirir.
 * Örn: "Frekans Aralığı: A Bandı (518-542 MHz) | Renk: Siyah"
 */
export function formatVariantLabel(
  groups: VariantGroup[],
  selections?: Record<string, string> | null
): string {
  if (!groups.length || !selections) return ''
  const parts: string[] = []
  for (const g of groups) {
    const selectedOptId = selections[g.id]
    if (!selectedOptId) continue
    const opt = g.secenekler.find((o) => o.id === selectedOptId || o.label === selectedOptId)
    if (opt) {
      parts.push(`${g.ad}: ${opt.label}`)
    }
  }
  return parts.join(' | ')
}

/**
 * Sepette aynı ürünün farklı varyantlarını ayrı satırda tutmak için benzersiz anahtar üretir.
 */
export function buildCartItemKey(urunId: string, selections?: Record<string, string> | null): string {
  if (!selections) return urunId
  const entries = Object.entries(selections)
    .filter(([, v]) => Boolean(v && v.trim()))
    .sort(([a], [b]) => a.localeCompare(b))
  if (entries.length === 0) return urunId
  return `${urunId}::${entries.map(([k, v]) => `${k}=${v}`).join('&')}`
}

/**
 * Varyant seçimlerini doğrular ve toplam TL fiyat farkını hesaplar.
 */
export function validateVariantSelections(
  groups: VariantGroup[],
  selections?: Record<string, string> | null
): { ok: boolean; error?: string; missingGroupId?: string; priceDiffTL: number; label: string } {
  if (!groups || groups.length === 0) {
    return { ok: true, priceDiffTL: 0, label: '' }
  }

  const sel = selections || {}
  let priceDiffTL = 0
  const parts: string[] = []

  for (const g of groups) {
    const picked = sel[g.id]
    if (!picked) {
      if (g.zorunlu) {
        return {
          ok: false,
          error: `Lütfen "${g.ad}" seçeneğini belirleyiniz.`,
          missingGroupId: g.id,
          priceDiffTL: 0,
          label: '',
        }
      }
      continue
    }

    const opt = g.secenekler.find((o) => o.id === picked || o.label === picked)
    if (!opt) {
      return {
        ok: false,
        error: `"${g.ad}" için geçersiz seçenek seçildi.`,
        missingGroupId: g.id,
        priceDiffTL: 0,
        label: '',
      }
    }
    if (!opt.stokta) {
      return {
        ok: false,
        error: `"${g.ad}: ${opt.label}" seçeneği şu anda stokta bulunmamaktadır.`,
        missingGroupId: g.id,
        priceDiffTL: 0,
        label: '',
      }
    }
    priceDiffTL += Number(opt.fiyat_farki || 0)
    parts.push(`${g.ad}: ${opt.label}`)
  }

  return {
    ok: true,
    priceDiffTL,
    label: parts.join(' | '),
  }
}

const BUCKET = 'kampanya-gorselleri'
const VARIANTS_PATH = 'config/urun-varyantlari.json'

function getAdminStorageClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY
  if (!url || !key) return null
  return createClient(url, key, { auth: { autoRefreshToken: false, persistSession: false } })
}

export async function getProductVariantsMap(options?: { noCache?: boolean }): Promise<ProductVariantsMap> {
  const baseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY
  if (!baseUrl) return {}

  const noCache = options?.noCache === true
  const cacheBust = noCache ? `?t=${Date.now()}` : ''
  const fetchInit: RequestInit & { next?: { revalidate?: number; tags?: string[] } } = noCache
    ? { cache: 'no-store' }
    : { next: { revalidate: 60, tags: ['products', 'product-variants'] } }

  if (serviceKey) {
    try {
      const url = `${baseUrl}/storage/v1/object/${BUCKET}/${VARIANTS_PATH}${cacheBust}`
      const res = await fetch(url, {
        ...fetchInit,
        headers: {
          apikey: serviceKey,
          Authorization: `Bearer ${serviceKey}`,
        },
      })
      if (res.ok) {
        const json = await res.json()
        if (json && typeof json === 'object') return json as ProductVariantsMap
      }
    } catch {}
  }

  try {
    const url = `${baseUrl}/storage/v1/object/public/${BUCKET}/${VARIANTS_PATH}${cacheBust}`
    const res = await fetch(url, fetchInit)
    if (!res.ok) return {}
    const json = await res.json()
    if (json && typeof json === 'object') return json as ProductVariantsMap
    return {}
  } catch {
    return {}
  }
}

export async function getProductVariants(urunId: string, options?: { noCache?: boolean }): Promise<VariantGroup[]> {
  if (!urunId) return []
  const map = await getProductVariantsMap(options)
  return normalizeVariantGroups(map[urunId])
}

export async function setProductVariants(urunId: string, groups: VariantGroup[]): Promise<VariantGroup[]> {
  const admin = getAdminStorageClient()
  const normalized = normalizeVariantGroups(groups)
  if (!admin || !urunId) {
    throw new Error('Supabase Storage yönetici bağlantısı bulunamadı.')
  }

  // Mevcut JSON dosyasını doğrudan indir ve 404 dışındaki ağ/sunucu hatalarında üzerine yazmayı ENGELLE!
  let current: ProductVariantsMap = {}
  const { data: blob, error: dlError } = await admin.storage.from(BUCKET).download(VARIANTS_PATH)
  if (dlError) {
    const msg = String((dlError as any).message || dlError || '').toLowerCase()
    const statusCode = Number((dlError as any).statusCode || (dlError as any).status || 0)
    const isNotFound =
      statusCode === 404 ||
      msg.includes('not found') ||
      msg.includes('object not found') ||
      msg.includes('no such')
    if (!isNotFound) {
      console.error('[product-variants] Download before write failed:', dlError)
      throw new Error('Mevcut varyant listesi okunamadı; veri kaybını önlemek için kayıt iptal edildi.')
    }
  } else if (blob) {
    try {
      const text = await blob.text()
      const parsed = text.trim() ? JSON.parse(text) : {}
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
        throw new Error('Geçersiz varyant JSON formatı')
      }
      current = parsed as ProductVariantsMap
    } catch (parseErr) {
      console.error('[product-variants] Parse error before write:', parseErr)
      throw new Error('Mevcut varyant dosyası çözümlenemedi; kayıt iptal edildi.')
    }
  }

  if (normalized.length > 0) {
    current[urunId] = normalized
  } else {
    delete current[urunId]
  }

  const payload = JSON.stringify(current)
  const { error } = await admin.storage.from(BUCKET).upload(VARIANTS_PATH, payload, {
    contentType: 'application/json',
    upsert: true,
    cacheControl: '0',
  })
  if (error) {
    console.error('[product-variants] Save error:', error)
    throw new Error('Varyantlar kaydedilemedi: ' + error.message)
  }
  return normalized
}
