import { describe, it, expect } from 'vitest'
import {
  isAbandonedPaymentMessage,
  classifyPaymentFailure,
  shouldSendPaymentFailedEmail,
} from '../payment-failure'

describe('payment-failure helpers', () => {
  it('detects PayTR abandonment and timeout messages accurately', () => {
    expect(isAbandonedPaymentMessage('Müşteri ödeme yapmaktan vazgeçti ve ödeme sayfasından ayrıldı.')).toBe(true)
    expect(isAbandonedPaymentMessage('Ödeme zaman aşımı (timeout)')).toBe(true)
    expect(isAbandonedPaymentMessage('Yeni ödeme denemesiyle değiştirildi.')).toBe(true)
    expect(isAbandonedPaymentMessage('Yetersiz bakiye')).toBe(false)
    expect(isAbandonedPaymentMessage('3D Secure doğrulaması başarısız')).toBe(false)
    expect(isAbandonedPaymentMessage('Kart internet alışverişine kapalı')).toBe(false)
    expect(isAbandonedPaymentMessage(null)).toBe(false)
    expect(isAbandonedPaymentMessage('')).toBe(false)
  })

  it('classifies abandoned/timeout vs real card decline cleanly', () => {
    expect(
      classifyPaymentFailure('odeme_hatasi', 'Müşteri ödeme yapmaktan vazgeçti ve ödeme sayfasından ayrıldı.')
    ).toBe('vazgecti')
    expect(classifyPaymentFailure('zaman_asimi', null)).toBe('vazgecti')
    expect(classifyPaymentFailure('odeme_hatasi', 'Yetersiz bakiye')).toBe('kart_reddi')
    expect(classifyPaymentFailure('odeme_hatasi', 'Red')).toBe('kart_reddi')
    expect(classifyPaymentFailure('odeme_hatasi', null)).toBe('kart_reddi')
  })

  it('blocks false failure emails on abandonment or when a recent paid order exists', () => {
    // Customer simply closed PayTR window -> DO NOT email
    expect(
      shouldSendPaymentFailedEmail({
        failedReasonMsg: 'Müşteri ödeme yapmaktan vazgeçti ve ödeme sayfasından ayrıldı.',
        hasRecentPaidOrder: false,
      })
    ).toBe(false)

    // Real card decline, but customer already succeeded on retry -> DO NOT email
    expect(
      shouldSendPaymentFailedEmail({
        failedReasonMsg: '3D Secure şifresi hatalı',
        hasRecentPaidOrder: true,
      })
    ).toBe(false)

    // Real card decline and no successful retry -> DO email
    expect(
      shouldSendPaymentFailedEmail({
        failedReasonMsg: 'Yetersiz bakiye',
        hasRecentPaidOrder: false,
      })
    ).toBe(true)
  })
})
