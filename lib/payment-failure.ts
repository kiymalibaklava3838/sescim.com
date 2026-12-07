/**
 * PayTR ödeme başarısızlığı / vazgeçme sınıflandırma yardımcıları.
 *
 * Amaç:
 * - Müşterinin ödeme penceresini kapatıp sayfadan ayrılması (30 dk PayTR timeout) ile
 *   gerçek kart/banka reddi (yetersiz bakiye, 3D şifre hatası, kart limiti vb.) durumlarını ayırmak.
 * - Admin panelinde doğru rozet ve açıklamayı göstermek.
 * - Ödemeden vazgeçen veya sonraki denemede başarıyla ödeyen müşteriye
 *   yanlış/spam "Ödemeniz Alınamadı" e-postası gitmesini engellemek.
 */

export type PaymentFailureCategory = 'vazgecti' | 'kart_reddi'

const ABANDONED_PATTERNS = [
  'vazgeçti',
  'vazgecti',
  'ödeme sayfasından ayrıldı',
  'odeme sayfasindan ayrildi',
  'sayfadan ayrıldı',
  'sayfadan ayrildi',
  'zaman aşımı',
  'zaman asimi',
  'süre doldu',
  'sure doldu',
  'timeout',
  'time out',
  'müşteri tarafından iptal',
  'musteri tarafindan iptal',
  'yeni ödeme denemesiyle değiştirildi',
  'yeni odeme denemesiyle degistirildi',
]

/**
 * PayTR hata/bildirim metninin gerçek bir kart/banka reddi yerine
 * müşterinin pencereyi kapatıp ödeme yapmaktan vazgeçmesi (veya zaman aşımı)
 * olup olmadığını kontrol eder.
 */
export function isAbandonedPaymentMessage(msg?: string | null): boolean {
  if (!msg || typeof msg !== 'string') return false
  const normalized = msg.trim().toLocaleLowerCase('tr-TR')
  if (!normalized) return false
  return ABANDONED_PATTERNS.some((p) => normalized.includes(p))
}

/**
 * Siparişin ödeme hatası nedenini 'vazgecti' (pencereyi kapattı / zaman aşımı)
 * veya 'kart_reddi' (gerçek banka/kart/3DS reddi) olarak sınıflandırır.
 */
export function classifyPaymentFailure(
  odemeDurumu?: string | null,
  errorMessage?: string | null
): PaymentFailureCategory {
  if (odemeDurumu === 'zaman_asimi') return 'vazgecti'
  if (isAbandonedPaymentMessage(errorMessage)) return 'vazgecti'
  return 'kart_reddi'
}

/**
 * Başarısız ödeme e-postasının müşteriye gönderilip gönderilmeyeceğine karar verir.
 * - Müşteri yalnızca pencereyi kapatıp ayrıldıysa (vazgeçme/timeout) mail ATILMAZ.
 * - Müşteri yakın zamanda başka bir denemede ödemeyi zaten tamamladıysa mail ATILMAZ.
 * - Yalnızca gerçek kart/banka reddinde bilgilendirme maili gönderilir.
 */
export function shouldSendPaymentFailedEmail(params: {
  failedReasonMsg?: string | null
  hasRecentPaidOrder?: boolean
}): boolean {
  if (params.hasRecentPaidOrder) return false
  if (isAbandonedPaymentMessage(params.failedReasonMsg)) return false
  return true
}
