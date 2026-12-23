// Kur yardımcıları — tüm uygulamada tek merkezden kullanılır
import { getSiteUrl } from './site-url'

export interface KurData {
  USD: number
  EUR: number
  guncelleme: string | null
  fallback?: boolean
}

// Güvenli ve güncel varsayılan kurlar
export const DEFAULT_KUR: KurData = {
  USD: 51.48,
  EUR: 55.12,
  guncelleme: null,
  fallback: true,
}

let cachedKur: { data: KurData; timestamp: number } | null = null

async function fetchKurFromUrl(url: string): Promise<{ USD: number; EUR: number } | null> {
  try {
    const res = await fetch(url, {
      next: { revalidate: 300 },
      signal: AbortSignal.timeout(4000),
    })
    if (!res.ok) return null
    const data = await res.json()
    const usdTry = Number(data?.rates?.TRY)
    const eurRate = Number(data?.rates?.EUR)
    if (!Number.isFinite(usdTry) || usdTry <= 0 || !Number.isFinite(eurRate) || eurRate <= 0) {
      return null
    }
    const eurTry = usdTry / eurRate
    if (!Number.isFinite(eurTry) || eurTry <= 0) return null
    return {
      USD: parseFloat(usdTry.toFixed(2)),
      EUR: parseFloat(eurTry.toFixed(2)),
    }
  } catch {
    return null
  }
}

/**
 * Döviz kurlarını harici kaynaktan çeker ve 5 dakika boyunca bellek önbelleğinde tutar.
 * Sunucu bileşenleri, API rotaları ve feed oluşturucular bu ortak fonksiyonu kullanır.
 * - Birincil kaynak başarısız olursa otomatik olarak ikincil yedeğe geçer (normalde tek istek).
 * - Her istekte 4 saniye zaman aşımı ile Vercel fonksiyon süresini korur.
 */
export async function getKur(): Promise<KurData> {
  const now = Date.now()
  if (cachedKur && (now - cachedKur.timestamp < 300_000)) {
    return cachedKur.data
  }

  // 1. Birincil kaynak
  let live = await fetchKurFromUrl('https://api.exchangerate-api.com/v4/latest/USD')

  // 2. Yedek kaynak (yalnızca birincil başarısız olursa çağrılır)
  if (!live) {
    live = await fetchKurFromUrl('https://open.er-api.com/v6/latest/USD')
  }

  if (live) {
    const result: KurData = {
      USD: live.USD,
      EUR: live.EUR,
      guncelleme: new Date().toISOString(),
      fallback: false,
    }
    cachedKur = { data: result, timestamp: now }
    return result
  }

  // Her iki kaynak da ulaşılamazsa son bilinen canlı kuru koru (yoksa güncel varsayılan)
  if (cachedKur) {
    return { ...cachedKur.data, fallback: true }
  }

  return DEFAULT_KUR
}

// Döviz fiyatını TL'ye çevir — küsüratsız yuvarlama (her zaman yukarı)
export function dovizToTL(fiyat: number, paraBirimi: string, kur: KurData): number {
  if (!fiyat || isNaN(fiyat)) return 0
  const activeKur = kur || DEFAULT_KUR
  if (paraBirimi === 'TRY') return Math.ceil(fiyat)
  if (paraBirimi === 'USD') return Math.ceil(fiyat * activeKur.USD)
  if (paraBirimi === 'EUR') return Math.ceil(fiyat * activeKur.EUR)
  return Math.ceil(fiyat)
}

// Fiyat formatla (döviz + TL karşılığı)
export function formatFiyat(fiyat: number, paraBirimi: string): string {
  if (!fiyat || isNaN(fiyat)) return '0 ₺'
  if (paraBirimi === 'USD') return `$${fiyat.toLocaleString('tr-TR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
  if (paraBirimi === 'EUR') return `€${fiyat.toLocaleString('tr-TR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
  return `${fiyat.toLocaleString('tr-TR', { maximumFractionDigits: 0 })} ₺`
}

export const PARA_BIRIMLERI = [
  { value: 'USD', label: '$ Dolar (USD)', symbol: '$' },
  { value: 'EUR', label: '€ Euro (EUR)',  symbol: '€' },
  { value: 'TRY', label: '₺ Türk Lirası (TRY)', symbol: '₺' },
]
