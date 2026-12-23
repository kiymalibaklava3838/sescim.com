/**
 * Sipariş muhasebesi, iptal/iade ayrımı ve üye sipariş istatistikleri için merkezi saf yardımcılar.
 * Dashboard, Üye Yönetimi API ve raporlama ekranlarında tek doğruluk kaynağı olarak kullanılır.
 */

export interface OrderAccountingLike {
  id?: string | null
  user_id?: string | null
  email?: string | null
  toplam_tutar?: number | string | null
  durum?: string | null
  odeme_durumu?: string | null
  created_at?: string | null
}

export interface MemberOrderSummary {
  completedCount: number
  cancelledCount: number
  pendingCount: number
  netSpend: number
  lastOrderAt: string | null
}

const CANCELLED_OR_FAILED_STATUSES = new Set([
  'iptal',
  'iptal_edildi',
  'iade',
  'iade_edildi',
  'odeme_bekliyor',
])

const CANCELLED_OR_FAILED_PAYMENT_STATUSES = new Set([
  'iade_edildi',
  'odeme_hatasi',
  'iptal',
])

/**
 * İptal edilmiş, iade edilmiş veya ödemesi başarısız/yarım kalmış siparişleri tespit eder.
 */
export function isCancelledOrRefundedOrder(order: {
  durum?: string | null
  odeme_durumu?: string | null
}): boolean {
  const durum = String(order.durum || '').trim().toLowerCase()
  const odeme = String(order.odeme_durumu || '').trim().toLowerCase()
  if (CANCELLED_OR_FAILED_STATUSES.has(durum)) return true
  if (CANCELLED_OR_FAILED_PAYMENT_STATUSES.has(odeme)) return true
  return false
}

/**
 * Gerçekleşen net satış/ciroya dahil edilmesi gereken siparişleri tespit eder.
 * Ödemesi 'odendi' kalsa bile durumu 'iptal' olan siparişler ASLA satış sayılmaz.
 */
export function isCountableRevenueOrder(order: {
  durum?: string | null
  odeme_durumu?: string | null
}): boolean {
  if (isCancelledOrRefundedOrder(order)) return false
  const durum = String(order.durum || '').trim().toLowerCase()
  const odeme = String(order.odeme_durumu || '').trim().toLowerCase()
  return (
    odeme === 'odendi' ||
    odeme === 'kismi_iade' ||
    durum === 'teslim_edildi' ||
    durum === 'tamamlandi'
  )
}

/**
 * İptal/iade edilmemiş fakat henüz tahsilatı tamamlanmamış (ör. havale bekleyen) siparişleri tespit eder.
 */
export function isPendingUnpaidOrder(order: {
  durum?: string | null
  odeme_durumu?: string | null
}): boolean {
  return !isCancelledOrRefundedOrder(order) && !isCountableRevenueOrder(order)
}

/**
 * Sipariş listesini hem `user_id` hem küçük harf `email` bazında indeksleyerek
 * O(N) performansında tekilleştirilmiş üye istatistikleri hesaplamayı sağlar.
 */
export function indexOrdersForMembers<T extends OrderAccountingLike>(orders: T[]) {
  const byUserId = new Map<string, T[]>()
  const byEmail = new Map<string, T[]>()

  for (const order of orders) {
    if (order.user_id) {
      const list = byUserId.get(order.user_id)
      if (list) list.push(order)
      else byUserId.set(order.user_id, [order])
    }
    const cleanEmail = order.email ? order.email.toLowerCase().trim() : ''
    if (cleanEmail) {
      const list = byEmail.get(cleanEmail)
      if (list) list.push(order)
      else byEmail.set(cleanEmail, [order])
    }
  }

  return { byUserId, byEmail }
}

/**
 * Belirli bir üye için `user_id` ve `email` eşleşen tüm siparişleri `order.id` bazında tekilleştirip
 * tamamlanan satış, iptal/iade, bekleyen ve net harcama toplamını döndürür.
 */
export function summarizeOrdersForMember<T extends OrderAccountingLike>(
  orders: T[]
): MemberOrderSummary {
  const seenIds = new Set<string>()
  let completedCount = 0
  let cancelledCount = 0
  let pendingCount = 0
  let netSpend = 0
  let lastOrderAt: string | null = null
  let lastOrderMs = 0

  for (let i = 0; i < orders.length; i++) {
    const order = orders[i]
    const dedupKey = order.id ? String(order.id) : `__idx_${i}_${order.created_at || ''}_${order.toplam_tutar || ''}`
    if (seenIds.has(dedupKey)) continue
    seenIds.add(dedupKey)

    const durum = String(order.durum || '').trim().toLowerCase()
    const odeme = String(order.odeme_durumu || '').trim().toLowerCase()

    // Tamamlanmamış ödeme oturumlarını (odeme_bekliyor) hiçbir sayaca dahil etme
    if (durum === 'odeme_bekliyor') continue

    if (order.created_at) {
      const ms = new Date(order.created_at).getTime()
      if (!Number.isNaN(ms) && ms > lastOrderMs) {
        lastOrderMs = ms
        lastOrderAt = order.created_at
      }
    }

    if (isCancelledOrRefundedOrder({ durum, odeme_durumu: odeme })) {
      cancelledCount += 1
    } else if (isCountableRevenueOrder({ durum, odeme_durumu: odeme })) {
      completedCount += 1
      netSpend += Number(order.toplam_tutar) || 0
    } else {
      pendingCount += 1
    }
  }

  return {
    completedCount,
    cancelledCount,
    pendingCount,
    netSpend: Math.round(netSpend * 100) / 100,
    lastOrderAt,
  }
}

export function getMemberOrderSummary<T extends OrderAccountingLike>(
  ordersOrIndex: T[] | { byUserId: Map<string, T[]>; byEmail: Map<string, T[]> },
  userId?: string | null,
  email?: string | null
): MemberOrderSummary {
  const cleanEmail = email ? email.toLowerCase().trim() : ''
  let matched: T[] = []

  if (Array.isArray(ordersOrIndex)) {
    matched = ordersOrIndex.filter((o) => {
      const matchId = !!userId && o.user_id === userId
      const matchEmail = !!cleanEmail && (o.email || '').toLowerCase().trim() === cleanEmail
      return matchId || matchEmail
    })
  } else {
    const idMatches = userId ? ordersOrIndex.byUserId.get(userId) || [] : []
    const emailMatches = cleanEmail ? ordersOrIndex.byEmail.get(cleanEmail) || [] : []
    if (idMatches.length === 0) matched = emailMatches
    else if (emailMatches.length === 0) matched = idMatches
    else matched = [...idMatches, ...emailMatches]
  }

  return summarizeOrdersForMember(matched)
}

/**
 * Bir üyenin `user_id` ve `email` bazında tüm siparişlerini tekilleştirerek dizi halinde döndürür.
 */
export function aggregateMemberOrderStats<T extends OrderAccountingLike>(orders: T[]) {
  const index = indexOrdersForMembers(orders)
  return {
    index,
    getSummary: (userId?: string | null, email?: string | null) =>
      getMemberOrderSummary(index, userId, email),
  }
}
