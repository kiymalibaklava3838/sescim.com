/**
 * Sezonluk Yılbaşı Teması — Tek Satırlık Anahtar
 *
 * Yılbaşı bittikten sonra temayı tamamen kapatmak için
 * aşağıdaki `NEW_YEAR_THEME_ENABLED` değerini `false` yapmanız yeterlidir.
 * Başka hiçbir dosya veya bileşende değişiklik gerektirmez.
 */
export const NEW_YEAR_THEME_ENABLED = true

export function isNewYearThemeEnabled(): boolean {
  if (!NEW_YEAR_THEME_ENABLED) return false
  if (process.env.NEXT_PUBLIC_NEW_YEAR_THEME === 'false') return false
  return true
}

/**
 * Yönetim paneli ve ödeme adımlarında yılbaşı efektlerini otomatik devre dışı bırakır.
 */
export function shouldExcludeSeasonalPath(pathname: string | null | undefined): boolean {
  if (!pathname) return false
  return pathname.startsWith('/admin') || pathname.startsWith('/odeme')
}

export interface NewYearCountdown {
  targetYear: number
  isCelebrationWindow: boolean
  days: number
  hours: number
  minutes: number
}

/**
 * Ziyaretçinin tarihine göre bir sonraki 1 Ocak'a kalan süreyi dinamik hesaplar.
 * Ocak ayının ilk 7 gününde doğrudan yeni yıl kutlama moduna geçer.
 */
export function getNewYearCountdown(now: Date): NewYearCountdown {
  const year = now.getFullYear()
  const month = now.getMonth() // 0 = Ocak
  const day = now.getDate()

  if (month === 0 && day <= 7) {
    return {
      targetYear: year,
      isCelebrationWindow: true,
      days: 0,
      hours: 0,
      minutes: 0,
    }
  }

  const targetYear = year + 1
  const target = new Date(targetYear, 0, 1, 0, 0, 0, 0)
  const diffMs = Math.max(0, target.getTime() - now.getTime())

  const totalMinutes = Math.floor(diffMs / 60000)
  const days = Math.floor(totalMinutes / (60 * 24))
  const hours = Math.floor((totalMinutes % (60 * 24)) / 60)
  const minutes = totalMinutes % 60

  return {
    targetYear,
    isCelebrationWindow: false,
    days,
    hours,
    minutes,
  }
}

/**
 * Bir flaş indirimin meta verisinin Yılbaşı kampanyasına ait olup olmadığını belirler.
 * Admin → Fırsatlar bölümünden "Yılbaşı Kampanyası" veya "Yılbaşı Özel" şablonuyla
 * eklenen tüm ürünleri otomatik olarak /kampanyalar yılbaşı vitrinine bağlar.
 */
export function isNewYearCampaignMeta(
  meta?: {
    kampanya_tipi?: string
    kampanya_slug?: string
    kampanya_adi?: string
    rozet_metni?: string
  } | null
): boolean {
  if (!meta || meta.kampanya_tipi !== 'ozel') return false
  const slug = (meta.kampanya_slug || '').toLowerCase()
  if (slug.includes('yilbasi') || slug.includes('yeni-yil') || slug.includes('new-year')) {
    return true
  }
  const combined = `${meta.kampanya_adi || ''} ${meta.rozet_metni || ''}`
  return /y[ıiİ]lba[şs][ıiİ]|yeni\s*y[ıiİ]l|new\s*year/i.test(combined)
}

/**
 * Admin panelindeki "+Yılbaşına Kadar" hızlı bitiş tarihi butonu için 1 Ocak 23:59 döndürür.
 */
export function getNewYearCampaignDefaultEnd(now: Date = new Date()): Date {
  const year = now.getMonth() === 0 && now.getDate() <= 5 ? now.getFullYear() : now.getFullYear() + 1
  const target = new Date(year, 0, 2, 23, 59, 0, 0) // 2 Ocak 23:59
  if (target.getTime() <= now.getTime()) {
    return new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000)
  }
  return target
}
