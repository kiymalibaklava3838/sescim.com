import { describe, it, expect, vi, beforeEach } from 'vitest'
import {
  calculateShippingFee,
  getCarrierTrackingUrl,
  CARRIER_REGISTRY,
  SHIPPING_CONFIG,
  BASIT_KARGO_HANDLERS,
} from '@/lib/shipping'

const { restoreSescimStockMock, deductSescimStockMock } = vi.hoisted(() => ({
  restoreSescimStockMock: vi.fn().mockResolvedValue(undefined),
  deductSescimStockMock: vi.fn().mockResolvedValue(undefined),
}))

vi.mock('@/lib/product-stock', () => ({
  restoreSescimStock: restoreSescimStockMock,
  deductSescimStock: deductSescimStockMock,
}))

vi.mock('@/lib/send-email', () => ({
  sendEmail: vi.fn().mockResolvedValue(undefined),
}))

import {
  ALLOWED_STATUS_TRANSITIONS,
  ORDER_STATUSES,
  updateOrderStatus,
} from '@/lib/order-status'

describe('Shipping Module (lib/shipping.ts)', () => {
  describe('calculateShippingFee', () => {
    it('returns standard shipping fee for orders below 1999 TL', () => {
      expect(calculateShippingFee(0)).toBe(SHIPPING_CONFIG.STANDARD_SHIPPING_FEE)
      expect(calculateShippingFee(500)).toBe(SHIPPING_CONFIG.STANDARD_SHIPPING_FEE)
      expect(calculateShippingFee(1998.99)).toBe(SHIPPING_CONFIG.STANDARD_SHIPPING_FEE)
    })

    it('returns 0 TL (free shipping) for orders at or above 1999 TL', () => {
      expect(calculateShippingFee(1999)).toBe(0)
      expect(calculateShippingFee(2500)).toBe(0)
      expect(calculateShippingFee(10000)).toBe(0)
    })

    it('handles negative, NaN, and invalid numeric inputs safely', () => {
      expect(calculateShippingFee(-50)).toBe(SHIPPING_CONFIG.STANDARD_SHIPPING_FEE)
      expect(calculateShippingFee(NaN)).toBe(SHIPPING_CONFIG.STANDARD_SHIPPING_FEE)
      expect(calculateShippingFee(Infinity)).toBe(SHIPPING_CONFIG.STANDARD_SHIPPING_FEE)
    })
  })

  describe('getCarrierTrackingUrl', () => {
    it('returns null for empty or whitespace-only tracking numbers', () => {
      expect(getCarrierTrackingUrl('HepsiJet', '')).toBeNull()
      expect(getCarrierTrackingUrl('HepsiJet', '   ')).toBeNull()
      expect(getCarrierTrackingUrl('HepsiJet', null as any)).toBeNull()
      expect(getCarrierTrackingUrl('HepsiJet', undefined as any)).toBeNull()
    })

    it('returns null for unknown carriers instead of sending to wrong destination', () => {
      expect(getCarrierTrackingUrl('Bilinmeyen Kargo', '12345678')).toBeNull()
      expect(getCarrierTrackingUrl('', '12345678')).toBeNull()
      expect(getCarrierTrackingUrl(undefined, '12345678')).toBeNull()
    })

    it('encodes tracking numbers containing special characters correctly', () => {
      const url = getCarrierTrackingUrl('HepsiJet', 'HJ123?45# &')
      expect(url).toBe('https://www.hepsijet.com/gonderi-takibi/HJ123%3F45%23%20%26')
    })

    it('matches HepsiJet by code, name, and aliases (case insensitive & Turkish chars)', () => {
      expect(getCarrierTrackingUrl('HepsiJet', 'HJ123')).toBe('https://www.hepsijet.com/gonderi-takibi/HJ123')
      expect(getCarrierTrackingUrl('HEPSIJET', 'HJ123')).toBe('https://www.hepsijet.com/gonderi-takibi/HJ123')
      expect(getCarrierTrackingUrl('hepsi jet', 'HJ123')).toBe('https://www.hepsijet.com/gonderi-takibi/HJ123')
    })

    it('matches Yurtiçi Kargo with Turkish characters and ASCII equivalents', () => {
      expect(getCarrierTrackingUrl('Yurtiçi Kargo', 'YK123')).toBe('https://yurticikargo.com/tr/online-servisler/gonderi-sorgula?code=YK123')
      expect(getCarrierTrackingUrl('Yurtici Kargo', 'YK123')).toBe('https://yurticikargo.com/tr/online-servisler/gonderi-sorgula?code=YK123')
      expect(getCarrierTrackingUrl('YURTICI', 'YK123')).toBe('https://yurticikargo.com/tr/online-servisler/gonderi-sorgula?code=YK123')
    })

    it('matches Aras, MNG, Sürat, PTT, KolayGelsin accurately', () => {
      expect(getCarrierTrackingUrl('Aras Kargo', '123')).toBe('https://www.araskargo.com.tr/kargo-takip?KargoTakipNo=123')
      expect(getCarrierTrackingUrl('MNG Kargo', '123')).toBe('https://kargotakip.mngkargo.com.tr/?takipNo=123')
      expect(getCarrierTrackingUrl('Sürat Kargo', '123')).toBe('https://www.suratkargo.com.tr/KargoSorgulama/Index?durum=1&barkod=123')
      expect(getCarrierTrackingUrl('PTT Kargo', '123')).toBe('https://gonderitakip.ptt.gov.tr/Track/Verify?q=123')
      expect(getCarrierTrackingUrl('KolayGelsin', '123')).toBe('https://esube.kolaygelsin.com/shipment-tracking?trackingNumber=123')
    })
  })

  describe('BASIT_KARGO_HANDLERS', () => {
    it('contains valid handlers derived from CARRIER_REGISTRY plus auto meta handlers', () => {
      const codes = BASIT_KARGO_HANDLERS.map(h => h.code)
      expect(codes).toContain('HEPSIJET')
      expect(codes).toContain('ECONOMIC')
      expect(codes).toContain('FAST')
      expect(codes).toContain('SURAT')
      expect(codes).toContain('KOLAYGELSIN')
      expect(codes).toContain('ARAS')
      expect(codes).toContain('PTT')
      expect(codes).toContain('YURTICI')
    })
  })
})

describe('Order State Machine (lib/order-status.ts)', () => {
  it('defines valid status transitions', () => {
    expect(ALLOWED_STATUS_TRANSITIONS.beklemede).toContain('onaylandi')
    expect(ALLOWED_STATUS_TRANSITIONS.beklemede).toContain('hazirlaniyor')
    expect(ALLOWED_STATUS_TRANSITIONS.beklemede).toContain('iptal')

    expect(ALLOWED_STATUS_TRANSITIONS.onaylandi).toContain('hazirlaniyor')
    expect(ALLOWED_STATUS_TRANSITIONS.onaylandi).toContain('kargolandi')
    expect(ALLOWED_STATUS_TRANSITIONS.onaylandi).toContain('iptal')

    expect(ALLOWED_STATUS_TRANSITIONS.hazirlaniyor).toContain('kargolandi')
    expect(ALLOWED_STATUS_TRANSITIONS.hazirlaniyor).toContain('iptal')

    expect(ALLOWED_STATUS_TRANSITIONS.kargolandi).toContain('teslim_edildi')
    expect(ALLOWED_STATUS_TRANSITIONS.kargolandi).toContain('iptal')

    // Disallowed transitions
    expect(ALLOWED_STATUS_TRANSITIONS.kargolandi).not.toContain('beklemede')
    expect(ALLOWED_STATUS_TRANSITIONS.teslim_edildi).not.toContain('beklemede')
    expect(ALLOWED_STATUS_TRANSITIONS.teslim_edildi).not.toContain('hazirlaniyor')
  })

  it('covers all standard order statuses', () => {
    expect(ORDER_STATUSES).toEqual([
      'beklemede',
      'onaylandi',
      'hazirlaniyor',
      'kargolandi',
      'teslim_edildi',
      'iptal',
    ])
  })
})

function createMockOrderDb(order: any, items: any[]) {
  const itemState = items.map((it) => ({ ...it }))
  const orderState = { ...order }

  return {
    orderState,
    itemState,
    db: {
      from: vi.fn((table: string) => {
        if (table === 'siparisler') {
          return {
            select: vi.fn().mockReturnValue({
              eq: vi.fn().mockReturnValue({
                maybeSingle: vi.fn().mockResolvedValue({ data: { ...orderState }, error: null }),
              }),
            }),
            update: vi.fn((patch: any) => {
              const chain: any = {
                _expectedDurum: undefined as string | undefined,
                eq: vi.fn((col: string, val: any) => {
                  if (col === 'durum') chain._expectedDurum = val
                  return chain
                }),
                select: vi.fn().mockImplementation(async () => {
                  if (chain._expectedDurum !== undefined && orderState.durum !== chain._expectedDurum) {
                    return { data: [], error: null }
                  }
                  Object.assign(orderState, patch)
                  return { data: [{ ...orderState }], error: null }
                }),
                then: (resolve: any) => {
                  Object.assign(orderState, patch)
                  return Promise.resolve({ error: null }).then(resolve)
                },
              }
              return chain
            }),
          }
        }
        if (table === 'siparis_kalemleri') {
          return {
            select: vi.fn().mockReturnValue({
              eq: vi.fn().mockResolvedValue({ data: itemState.map((i) => ({ ...i })), error: null }),
            }),
            update: vi.fn((patch: any) => {
              let targetId: string | undefined
              let expectedStokDusuldu: boolean | undefined
              const chain: any = {
                eq: vi.fn((col: string, val: any) => {
                  if (col === 'id') targetId = val
                  if (col === 'stok_dusuldu') expectedStokDusuldu = val
                  return chain
                }),
                select: vi.fn().mockImplementation(async () => {
                  const row = itemState.find(
                    (r) =>
                      r.id === targetId &&
                      (expectedStokDusuldu === undefined || r.stok_dusuldu === expectedStokDusuldu)
                  )
                  if (!row) return { data: [], error: null }
                  Object.assign(row, patch)
                  return { data: [{ id: row.id }], error: null }
                }),
                then: (resolve: any) => {
                  const row = itemState.find((r) => r.id === targetId)
                  if (row) Object.assign(row, patch)
                  return Promise.resolve({ error: null }).then(resolve)
                },
              }
              return chain
            }),
          }
        }
        throw new Error(`Unexpected table: ${table}`)
      }),
    },
  }
}

describe('updateOrderStatus - Stok İade / Düşüm Güvenliği', () => {
  beforeEach(() => {
    restoreSescimStockMock.mockClear()
    deductSescimStockMock.mockClear()
  })

  it('Ödenmemiş (stok_dusuldu=false) sipariş iptal edilirse stok iade ETMEZ', async () => {
    const mock = createMockOrderDb(
      {
        id: 'ord-1',
        siparis_no: 'SC-UNPAID-1',
        durum: 'beklemede',
        odeme_durumu: 'beklemede',
        stok_dusuldu: false,
        email: null,
        kupon_kodu: null,
      },
      [{ id: 'item-1', urun_id: 'u1', adet: 2, stok_dusuldu: false }]
    )

    const res = await updateOrderStatus({
      orderId: 'ord-1',
      newStatus: 'iptal',
      skipEmail: true,
      dbClient: mock.db,
    })

    expect(res.success).toBe(true)
    expect(restoreSescimStockMock).not.toHaveBeenCalled()
    expect(mock.orderState.stok_dusuldu).toBe(false)
  })

  it('Ödenmiş (stok_dusuldu=true) sipariş iptal edilirse siparis_no ile stok iade eder', async () => {
    const mock = createMockOrderDb(
      {
        id: 'ord-2',
        siparis_no: 'SC-PAID-2',
        durum: 'onaylandi',
        odeme_durumu: 'odendi',
        stok_dusuldu: true,
        email: null,
        kupon_kodu: null,
      },
      [{ id: 'item-2', urun_id: 'u2', adet: 3, stok_dusuldu: true }]
    )

    const res = await updateOrderStatus({
      orderId: 'ord-2',
      newStatus: 'iptal',
      skipEmail: true,
      dbClient: mock.db,
    })

    expect(res.success).toBe(true)
    expect(restoreSescimStockMock).toHaveBeenCalledWith(mock.db, 'u2', 3, 'SC-PAID-2')
    expect(mock.itemState[0].stok_dusuldu).toBe(false)
    expect(mock.orderState.stok_dusuldu).toBe(false)
  })

  it('İptalden aktif duruma alınan ödenmemiş siparişte stok düşmez', async () => {
    const mock = createMockOrderDb(
      {
        id: 'ord-3',
        siparis_no: 'SC-UNPAID-3',
        durum: 'iptal',
        odeme_durumu: 'beklemede',
        stok_dusuldu: false,
        email: null,
        kupon_kodu: null,
      },
      [{ id: 'item-3', urun_id: 'u3', adet: 1, stok_dusuldu: false }]
    )

    const res = await updateOrderStatus({
      orderId: 'ord-3',
      newStatus: 'beklemede',
      skipEmail: true,
      dbClient: mock.db,
    })

    expect(res.success).toBe(true)
    expect(deductSescimStockMock).not.toHaveBeenCalled()
    expect(mock.orderState.stok_dusuldu).toBe(false)
  })

  it('İptalden aktif duruma alınan ödenmiş siparişte siparis_no ile stoğu yeniden düşer', async () => {
    const mock = createMockOrderDb(
      {
        id: 'ord-4',
        siparis_no: 'SC-PAID-4',
        durum: 'iptal',
        odeme_durumu: 'odendi',
        stok_dusuldu: false,
        email: null,
        kupon_kodu: null,
      },
      [{ id: 'item-4', urun_id: 'u4', adet: 2, stok_dusuldu: false }]
    )

    const res = await updateOrderStatus({
      orderId: 'ord-4',
      newStatus: 'hazirlaniyor',
      skipEmail: true,
      dbClient: mock.db,
    })

    expect(res.success).toBe(true)
    expect(deductSescimStockMock).toHaveBeenCalledWith(mock.db, { id: 'u4' }, 2, 'SC-PAID-4')
    expect(mock.itemState[0].stok_dusuldu).toBe(true)
    expect(mock.orderState.stok_dusuldu).toBe(true)
  })
})
