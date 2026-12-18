import { describe, it, expect } from 'vitest'
import {
  getNewYearCampaignDefaultEnd,
  getNewYearCountdown,
  isNewYearCampaignMeta,
  shouldExcludeSeasonalPath,
} from '../seasonal-theme'

describe('seasonal-theme', () => {
  describe('isNewYearCampaignMeta', () => {
    it('matches standard Yılbaşı preset and slug variations', () => {
      expect(
        isNewYearCampaignMeta({
          kampanya_tipi: 'ozel',
          kampanya_adi: 'Yılbaşı İndirimi',
          kampanya_slug: 'yilbasi-indirimi',
          rozet_metni: 'YILBAŞI ÖZEL',
        })
      ).toBe(true)

      expect(
        isNewYearCampaignMeta({
          kampanya_tipi: 'ozel',
          kampanya_adi: 'Yeni Yıl Fırsatları 2027',
          kampanya_slug: 'yeni-yil-firsatlari-2027',
          rozet_metni: 'YENİ YIL',
        })
      ).toBe(true)
    })

    it('does not match Sescim Haftası or non-New-Year custom campaigns', () => {
      expect(
        isNewYearCampaignMeta({
          kampanya_tipi: 'sescim_haftasi',
          kampanya_adi: 'Sescim Haftası',
          kampanya_slug: 'sescim-haftasi',
          rozet_metni: 'SESCİM HAFTASI',
        })
      ).toBe(false)

      expect(
        isNewYearCampaignMeta({
          kampanya_tipi: 'ozel',
          kampanya_adi: 'Kara Cuma',
          kampanya_slug: 'kara-cuma',
          rozet_metni: 'KARA CUMA',
        })
      ).toBe(false)

      expect(isNewYearCampaignMeta(null)).toBe(false)
    })
  })

  describe('shouldExcludeSeasonalPath', () => {
    it('excludes admin and checkout routes', () => {
      expect(shouldExcludeSeasonalPath('/admin')).toBe(true)
      expect(shouldExcludeSeasonalPath('/admin/giris')).toBe(true)
      expect(shouldExcludeSeasonalPath('/odeme')).toBe(true)
      expect(shouldExcludeSeasonalPath('/kampanyalar')).toBe(false)
      expect(shouldExcludeSeasonalPath('/')).toBe(false)
    })
  })

  describe('getNewYearCountdown & getNewYearCampaignDefaultEnd', () => {
    it('counts down to next Jan 1 in December and switches to celebration in early January', () => {
      const dec = getNewYearCountdown(new Date(2026, 11, 17, 12, 0, 0))
      expect(dec.targetYear).toBe(2027)
      expect(dec.isCelebrationWindow).toBe(false)
      expect(dec.days).toBeGreaterThanOrEqual(14)

      const jan = getNewYearCountdown(new Date(2027, 0, 2, 10, 0, 0))
      expect(jan.targetYear).toBe(2027)
      expect(jan.isCelebrationWindow).toBe(true)
    })

    it('computes default New Year campaign end date in the future', () => {
      const decDate = new Date(2026, 11, 17, 12, 0, 0)
      const end = getNewYearCampaignDefaultEnd(decDate)
      expect(end.getFullYear()).toBe(2027)
      expect(end.getMonth()).toBe(0)
      expect(end.getDate()).toBe(2)
      expect(end.getTime()).toBeGreaterThan(decDate.getTime())
    })
  })
})
