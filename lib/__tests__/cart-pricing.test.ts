import { describe, it, expect } from 'vitest'
import { computeStorefrontUnitPriceTL } from '../cart-pricing-server'
import type { KurData } from '../kur'

const kur: KurData = {
  USD: 48.4,
  EUR: 56.2,
  guncelleme: '2026-12-23T10:00:00Z',
}

describe('computeStorefrontUnitPriceTL', () => {
  it('applies TRY flash discount over USD base product (TVM 501 case: 1099 TL instead of ~4634 TL)', () => {
    const res = computeStorefrontUnitPriceTL(
      {
        para_birimi: 'USD',
        fiyat: 95.75, // ~4634 TL
        sescim_fiyat: null,
        sescim_indirimli_fiyat: 1099,
        sescim_indirimli_fiyat_pb: 'TRY',
      },
      kur
    )
    expect(res.hasDiscount).toBe(true)
    expect(res.effectivePriceTL).toBe(1099)
    expect(res.indirimliFiyatTL).toBe(1099)
    expect(res.normalFiyatTL).toBeGreaterThan(4000)
  })

  it('uses sescim_fiyat override in product currency when present', () => {
    const res = computeStorefrontUnitPriceTL(
      {
        para_birimi: 'USD',
        fiyat: 100,
        sescim_fiyat: 50,
        sescim_indirimli_fiyat: null,
        sescim_indirimli_fiyat_pb: null,
      },
      kur
    )
    expect(res.hasDiscount).toBe(false)
    expect(res.effectivePriceTL).toBe(Math.ceil(50 * 48.4))
  })

  it('handles native TRY product with TRY discount', () => {
    const res = computeStorefrontUnitPriceTL(
      {
        para_birimi: 'TRY',
        fiyat: 1500,
        indirimli_fiyat: 1099,
      },
      kur
    )
    expect(res.hasDiscount).toBe(true)
    expect(res.normalFiyatTL).toBe(1500)
    expect(res.indirimliFiyatTL).toBe(1099)
    expect(res.effectivePriceTL).toBe(1099)
  })

  it('ignores discount when equal to or higher than normal price', () => {
    const res = computeStorefrontUnitPriceTL(
      {
        para_birimi: 'TRY',
        fiyat: 1000,
        sescim_indirimli_fiyat: 1200,
        sescim_indirimli_fiyat_pb: 'TRY',
      },
      kur
    )
    expect(res.hasDiscount).toBe(false)
    expect(res.effectivePriceTL).toBe(1000)
    expect(res.indirimliFiyatTL).toBeNull()
  })
})
