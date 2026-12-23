import { describe, it, expect } from 'vitest'
import {
  isCancelledOrRefundedOrder,
  isCountableRevenueOrder,
  isPendingUnpaidOrder,
  aggregateMemberOrderStats,
  getMemberOrderSummary,
} from '../order-accounting'

describe('order-accounting', () => {
  it('detects cancelled, refunded, and failed payment orders properly', () => {
    expect(isCancelledOrRefundedOrder({ durum: 'iptal', odeme_durumu: 'odendi' })).toBe(true)
    expect(isCancelledOrRefundedOrder({ durum: 'iptal_edildi', odeme_durumu: 'odendi' })).toBe(true)
    expect(isCancelledOrRefundedOrder({ durum: 'teslim_edildi', odeme_durumu: 'iade_edildi' })).toBe(true)
    expect(isCancelledOrRefundedOrder({ durum: 'beklemede', odeme_durumu: 'odeme_hatasi' })).toBe(true)
    expect(isCancelledOrRefundedOrder({ durum: 'odeme_bekliyor', odeme_durumu: 'bekliyor' })).toBe(true)
    expect(isCancelledOrRefundedOrder({ durum: 'iade_edildi', odeme_durumu: 'odendi' })).toBe(true)
    expect(isCancelledOrRefundedOrder({ durum: 'onaylandi', odeme_durumu: 'odendi' })).toBe(false)
    expect(isCancelledOrRefundedOrder({ durum: 'teslim_edildi', odeme_durumu: 'kismi_iade' })).toBe(false)
  })

  it('never counts paid+cancelled or refunded orders as revenue', () => {
    expect(isCountableRevenueOrder({ durum: 'iptal', odeme_durumu: 'odendi' })).toBe(false)
    expect(isCountableRevenueOrder({ durum: 'teslim_edildi', odeme_durumu: 'iade_edildi' })).toBe(false)
    expect(isCountableRevenueOrder({ durum: 'onaylandi', odeme_durumu: 'odeme_hatasi' })).toBe(false)
    expect(isCountableRevenueOrder({ durum: 'beklemede', odeme_durumu: 'bekliyor' })).toBe(false)

    expect(isCountableRevenueOrder({ durum: 'onaylandi', odeme_durumu: 'odendi' })).toBe(true)
    expect(isCountableRevenueOrder({ durum: 'teslim_edildi', odeme_durumu: 'odendi' })).toBe(true)
    expect(isCountableRevenueOrder({ durum: 'teslim_edildi', odeme_durumu: 'kismi_iade' })).toBe(true)
    expect(isCountableRevenueOrder({ durum: 'tamamlandi', odeme_durumu: null })).toBe(true)
  })

  it('classifies unpaid non-cancelled orders as pending', () => {
    expect(isPendingUnpaidOrder({ durum: 'beklemede', odeme_durumu: 'bekliyor' })).toBe(true)
    expect(isPendingUnpaidOrder({ durum: 'onaylandi', odeme_durumu: 'bekliyor' })).toBe(true)
    expect(isPendingUnpaidOrder({ durum: 'iptal', odeme_durumu: 'bekliyor' })).toBe(false)
    expect(isPendingUnpaidOrder({ durum: 'onaylandi', odeme_durumu: 'odendi' })).toBe(false)
  })

  it('deduplicates guest and logged-in orders for the same member without double counting', () => {
    const orders = [
      // Üye ID + Email ile eşleşen tamamlanmış sipariş (çift sayılmamalı!)
      {
        id: 'o1',
        user_id: 'u1',
        email: 'Ali@Example.com',
        toplam_tutar: 2500,
        durum: 'teslim_edildi',
        odeme_durumu: 'odendi',
        created_at: '2026-12-01T10:00:00Z',
      },
      // Sadece email ile eşleşen misafir siparişi (dahil edilmeli!)
      {
        id: 'o2',
        user_id: null,
        email: 'ali@example.com',
        toplam_tutar: 1500,
        durum: 'onaylandi',
        odeme_durumu: 'odendi',
        created_at: '2026-12-10T10:00:00Z',
      },
      // Ödemesi alınmış ama iptal edilmiş sipariş (net harcamaya ve satışa girmemeli!)
      {
        id: 'o3',
        user_id: 'u1',
        email: 'ali@example.com',
        toplam_tutar: 9999,
        durum: 'iptal',
        odeme_durumu: 'odendi',
        created_at: '2026-12-12T10:00:00Z',
      },
      // Para iadesi yapılmış sipariş (iptal/iade sayacına girmeli!)
      {
        id: 'o4',
        user_id: 'u1',
        email: 'ali@example.com',
        toplam_tutar: 4000,
        durum: 'teslim_edildi',
        odeme_durumu: 'iade_edildi',
        created_at: '2026-12-15T10:00:00Z',
      },
      // Havale bekleyen sipariş
      {
        id: 'o5',
        user_id: 'u1',
        email: 'ali@example.com',
        toplam_tutar: 3000,
        durum: 'beklemede',
        odeme_durumu: 'bekliyor',
        created_at: '2026-12-18T10:00:00Z',
      },
      // Ödeme yarım kalmış oturum (hiçbir sayaca girmemeli!)
      {
        id: 'o6',
        user_id: 'u1',
        email: 'ali@example.com',
        toplam_tutar: 5000,
        durum: 'odeme_bekliyor',
        odeme_durumu: 'bekliyor',
        created_at: '2026-12-19T10:00:00Z',
      },
    ]

    const { getSummary } = aggregateMemberOrderStats(orders)
    const summary = getSummary('u1', 'ALI@example.com')

    expect(summary).toEqual({
      completedCount: 2,
      cancelledCount: 2,
      pendingCount: 1,
      netSpend: 4000,
      lastOrderAt: '2026-12-18T10:00:00Z',
    })

    // Dizi tabanlı çağrıyla da birebir aynı sonucu vermeli
    expect(getMemberOrderSummary(orders, 'u1', 'ali@example.com')).toEqual(summary)
  })
})
