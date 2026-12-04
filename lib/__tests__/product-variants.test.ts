import { describe, it, expect } from 'vitest'
import {
  slugifyVariantKey,
  normalizeVariantGroups,
  formatVariantLabel,
  buildCartItemKey,
  validateVariantSelections,
  type VariantGroup,
} from '../product-variants'

describe('product-variants helpers', () => {
  it('slugifies Turkish variant group names cleanly', () => {
    expect(slugifyVariantKey('Frekans Aralığı')).toBe('frekans-araligi')
    expect(slugifyVariantKey('Kablo Uzunluğu')).toBe('kablo-uzunlugu')
    expect(slugifyVariantKey('Cihaz Sürümü / Nesil')).toBe('cihaz-surumu-nesil')
    expect(slugifyVariantKey('')).toBe('secenek')
  })

  it('normalizes variant groups, generates unique option ids and drops empty entries', () => {
    const normalized = normalizeVariantGroups([
      {
        ad: '  Frekans Aralığı  ',
        uyari_notu: '  Cihazın arkasındaki etikete bakınız  ',
        secenekler: [
          { label: 'A Bandı (500-520 MHz)', stokta: true, fiyat_farki: 0 },
          { label: 'B Bandı (520-540 MHz)', stokta: false, fiyat_farki: 250.4 },
          { label: '   ', stokta: true }, // empty
        ],
      },
      {
        ad: 'Boş Grup',
        secenekler: [],
      },
    ])

    expect(normalized).toHaveLength(1)
    expect(normalized[0].id).toBe('frekans-araligi')
    expect(normalized[0].ad).toBe('Frekans Aralığı')
    expect(normalized[0].uyari_notu).toBe('Cihazın arkasındaki etikete bakınız')
    expect(normalized[0].secenekler).toHaveLength(2)
    expect(normalized[0].secenekler[1].stokta).toBe(false)
    expect(normalized[0].secenekler[1].fiyat_farki).toBe(250)
  })

  it('builds deterministic cart keys for multi-variant cart items', () => {
    expect(buildCartItemKey('prod-1', undefined)).toBe('prod-1')
    expect(buildCartItemKey('prod-1', {})).toBe('prod-1')

    const k1 = buildCartItemKey('prod-1', { renk: 'siyah', frekans: 'a-bandi' })
    const k2 = buildCartItemKey('prod-1', { frekans: 'a-bandi', renk: 'siyah' })
    const k3 = buildCartItemKey('prod-1', { frekans: 'b-bandi', renk: 'siyah' })

    expect(k1).toBe(k2)
    expect(k1).not.toBe(k3)
  })

  it('validates mandatory variant selections, out-of-stock options, and calculates price diff', () => {
    const groups: VariantGroup[] = [
      {
        id: 'frekans-araligi',
        ad: 'Frekans Aralığı',
        zorunlu: true,
        tip: 'buton',
        secenekler: [
          { id: 'a-bandi', label: 'A Bandı (500-520 MHz)', stokta: true, fiyat_farki: 0 },
          { id: 'b-bandi', label: 'B Bandı (520-540 MHz)', stokta: false, fiyat_farki: 0 },
        ],
      },
      {
        id: 'surum',
        ad: 'Cihaz Sürümü',
        zorunlu: true,
        tip: 'buton',
        secenekler: [
          { id: 'v2', label: 'Yeni Nesil (V2)', stokta: true, fiyat_farki: 450 },
          { id: 'v1', label: 'Eski Sürüm (V1)', stokta: true, fiyat_farki: 0 },
        ],
      },
    ]

    // Missing required selection
    const missingRes = validateVariantSelections(groups, { 'frekans-araligi': 'a-bandi' })
    expect(missingRes.ok).toBe(false)
    expect(missingRes.error).toContain('Cihaz Sürümü')
    expect(missingRes.missingGroupId).toBe('surum')

    // Out of stock option
    const oosRes = validateVariantSelections(groups, {
      'frekans-araligi': 'b-bandi',
      surum: 'v2',
    })
    expect(oosRes.ok).toBe(false)
    expect(oosRes.error).toContain('stokta bulunmamaktadır')

    // Valid selection with price diff
    const okRes = validateVariantSelections(groups, {
      'frekans-araligi': 'a-bandi',
      surum: 'v2',
    })
    expect(okRes.ok).toBe(true)
    expect(okRes.priceDiffTL).toBe(450)
    expect(okRes.label).toBe('Frekans Aralığı: A Bandı (500-520 MHz) | Cihaz Sürümü: Yeni Nesil (V2)')
    expect(formatVariantLabel(groups, { 'frekans-araligi': 'a-bandi', surum: 'v2' })).toBe(okRes.label)
  })

  it('allows checkout with no selections when product has no variants', () => {
    const res = validateVariantSelections([], null)
    expect(res.ok).toBe(true)
    expect(res.priceDiffTL).toBe(0)
    expect(res.label).toBe('')
  })
})
