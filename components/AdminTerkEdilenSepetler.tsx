'use client'

import { useEffect, useState, useRef, useCallback } from 'react'
import { createClient } from '@/lib/supabase'
import {
  ShoppingCart,
  RefreshCw,
  Mail,
  MessageCircle,
  Search,
  Loader2,
  Clock,
  Tag,
  CheckCircle,
  TrendingUp,
} from 'lucide-react'
import SafeProductImage from '@/components/SafeProductImage'

interface AbandonedCart {
  user_id: string
  ad_soyad: string
  email: string
  telefon: string
  latest_at: string
  total_tl: number
  item_count: number
  urunler: Array<{
    id: string
    ad: string
    slug: string
    adet: number
    birim_fiyat_tl: number
    normal_fiyat_tl?: number
    has_discount?: boolean
    satir_toplam_tl: number
    fotograf: string | null
  }>
}

interface CouponOption {
  kod: string
  indirim_tipi: 'yuzde' | 'sabit'
  indirim_miktari: number
}

function formatWaPhone(phone?: string | null): string {
  if (!phone) return ''
  const digits = phone.replace(/\D/g, '')
  if (digits.startsWith('90') && digits.length >= 12) return digits.slice(0, 12)
  if (digits.startsWith('0') && digits.length >= 11) return `9${digits.slice(0, 11)}`
  if (digits.length === 10 && digits.startsWith('5')) return `90${digits}`
  return digits.length >= 10 ? digits : ''
}

function formatElapsed(iso: string): string {
  const diffMin = Math.max(1, Math.floor((Date.now() - new Date(iso).getTime()) / 60000))
  if (diffMin < 60) return `${diffMin} dk önce`
  const diffHour = Math.floor(diffMin / 60)
  if (diffHour < 24) return `${diffHour} saat önce`
  return `${Math.floor(diffHour / 24)} gün önce`
}

export default function AdminTerkEdilenSepetler() {
  const [carts, setCarts] = useState<AbandonedCart[]>([])
  const [coupons, setCoupons] = useState<CouponOption[]>([])
  const [summary, setSummary] = useState({ count: 0, potentialRevenue: 0 })
  const [loading, setLoading] = useState(true)
  const [searchQ, setSearchQ] = useState('')
  const [selectedCoupon, setSelectedCoupon] = useState('')
  const [sendingUserId, setSendingUserId] = useState<string | null>(null)
  const [sentNotice, setSentNotice] = useState('')
  const supabase = useRef(createClient()).current

  const getToken = useCallback(async () => {
    const { data } = await supabase.auth.getSession()
    return data?.session?.access_token || ''
  }, [supabase])

  const loadData = useCallback(async () => {
    setLoading(true)
    try {
      const token = await getToken()
      const res = await fetch(`/api/admin/terk-edilen-sepetler?_t=${Date.now()}`, {
        cache: 'no-store',
        headers: { Authorization: `Bearer ${token}` },
      })
      const json = await res.json().catch(() => ({}))
      if (res.ok) {
        setCarts(json.carts || [])
        setCoupons(json.coupons || [])
        setSummary(json.summary || { count: 0, potentialRevenue: 0 })
      }
    } finally {
      setLoading(false)
    }
  }, [getToken])

  useEffect(() => {
    loadData()
  }, [loadData])

  const handleSendReminder = async (cart: AbandonedCart) => {
    setSendingUserId(cart.user_id)
    setSentNotice('')
    try {
      const token = await getToken()
      const res = await fetch('/api/admin/terk-edilen-sepetler', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          user_id: cart.user_id,
          kupon_kodu: selectedCoupon || undefined,
        }),
      })
      const json = await res.json().catch(() => ({}))
      if (res.ok && json.success) {
        setSentNotice(json.message || 'Hatırlatma maili gönderildi.')
      } else {
        alert(json.error || 'Hatırlatma maili gönderilemedi.')
      }
    } finally {
      setSendingUserId(null)
    }
  }

  const filtered = carts.filter((c) => {
    const q = searchQ.trim().toLowerCase()
    if (!q) return true
    return (
      c.ad_soyad.toLowerCase().includes(q) ||
      c.email.toLowerCase().includes(q) ||
      c.telefon.toLowerCase().includes(q) ||
      c.urunler.some((u) => u.ad.toLowerCase().includes(q))
    )
  })

  return (
    <div className="space-y-6">
      {/* Başlık */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-3 mb-2">
            <div className="w-8 h-px bg-brand-red" />
            <span className="font-display font-semibold text-xs tracking-[0.3em] uppercase text-brand-red">
              Satış Kurtarma
            </span>
          </div>
          <h2 className="font-display font-black text-2xl uppercase text-slate-900">
            Terk Edilen Sepetler
          </h2>
          <p className="font-body text-slate-500 text-sm mt-1">
            Son 14 günde sepetinde ürün bırakıp siparişini tamamlamayan üyeler
          </p>
        </div>
        <button
          type="button"
          onClick={loadData}
          className="inline-flex items-center gap-2 bg-white border border-slate-300 hover:border-brand-red text-slate-700 px-4 py-2 rounded-lg font-display font-bold text-xs uppercase tracking-wider"
        >
          <RefreshCw size={14} className={loading ? 'animate-spin' : ''} /> Yenile
        </button>
      </div>

      {sentNotice && (
        <div className="p-3.5 bg-emerald-50 border border-emerald-200 text-emerald-800 rounded-xl text-xs font-semibold flex items-center gap-2">
          <CheckCircle size={15} className="text-emerald-600" />
          <span>{sentNotice}</span>
        </div>
      )}

      {/* KPI Kartları */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-xs">
          <ShoppingCart size={18} className="text-brand-red mb-2" />
          <div className="font-display font-black text-3xl text-slate-900">{summary.count}</div>
          <div className="text-xs text-slate-500 mt-1">Aktif Terk Edilmiş Sepet</div>
        </div>
        <div className="bg-white border border-amber-200 rounded-xl p-5 shadow-xs">
          <TrendingUp size={18} className="text-amber-600 mb-2" />
          <div className="font-display font-black text-3xl text-slate-900">
            {Math.round(summary.potentialRevenue).toLocaleString('tr-TR')} ₺
          </div>
          <div className="text-xs text-slate-500 mt-1">Kurtarılabilir Potansiyel Ciro</div>
        </div>
      </div>

      {/* Arama ve Kupon Seçimi */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-col sm:flex-row gap-3 shadow-xs">
        <div className="relative flex-1">
          <Search size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={searchQ}
            onChange={(e) => setSearchQ(e.target.value)}
            placeholder="Müşteri, e-posta veya sepetteki ürün ara..."
            className="w-full bg-slate-50 border border-slate-200 rounded-lg pl-10 pr-4 py-2.5 text-sm focus:outline-none focus:border-brand-red focus:bg-white"
          />
        </div>
        <div className="flex items-center gap-2">
          <Tag size={15} className="text-slate-400 shrink-0" />
          <select
            value={selectedCoupon}
            onChange={(e) => setSelectedCoupon(e.target.value)}
            className="bg-slate-50 border border-slate-200 rounded-lg px-3 py-2.5 text-xs font-display font-bold uppercase tracking-wider text-slate-700"
          >
            <option value="">Kupon Ekleme (Opsiyonel)</option>
            {coupons.map((c) => (
              <option key={c.kod} value={c.kod}>
                {c.kod} ({c.indirim_tipi === 'yuzde' ? `%${c.indirim_miktari}` : `${c.indirim_miktari} ₺`})
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Sepet Listesi */}
      {loading ? (
        <div className="py-16 flex justify-center">
          <Loader2 size={28} className="animate-spin text-brand-red" />
        </div>
      ) : filtered.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-xl p-12 text-center text-slate-400 text-sm">
          Son 14 günde terk edilmiş sepet bulunmuyor.
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {filtered.map((cart) => {
            const wa = formatWaPhone(cart.telefon)
            const waMsg = [
              `Merhaba ${cart.ad_soyad !== 'Üye' ? cart.ad_soyad : ''},`,
              `Sescim.com sepetinizde kalan ${cart.item_count} ürünü sizin için ayırdık!`,
              `Toplam: ${Math.round(cart.total_tl).toLocaleString('tr-TR')} ₺`,
              selectedCoupon ? `Sepetinizde kullanabileceğiniz indirim kodu: *${selectedCoupon}*` : '',
              `Sorunuz olursa buradan yazabilirsiniz.`,
            ]
              .filter(Boolean)
              .join('\n')

            return (
              <div
                key={cart.user_id}
                className="bg-white border border-slate-200 rounded-xl p-5 shadow-xs flex flex-col justify-between gap-4"
              >
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="font-display font-bold text-base text-slate-900 truncate">
                        {cart.ad_soyad}
                      </div>
                      <div className="text-xs text-slate-500 truncate">{cart.email || '—'}</div>
                      <div className="flex items-center gap-1 text-[11px] text-amber-700 font-medium mt-1">
                        <Clock size={11} /> {formatElapsed(cart.latest_at)}
                      </div>
                    </div>
                    <div className="text-right shrink-0">
                      <div className="font-display font-black text-xl text-brand-red">
                        {Math.round(cart.total_tl).toLocaleString('tr-TR')} ₺
                      </div>
                      <div className="text-[10px] text-slate-400 uppercase font-bold">
                        {cart.item_count} ürün
                      </div>
                    </div>
                  </div>

                  <div className="space-y-2 border-t border-slate-100 pt-3">
                    {cart.urunler.slice(0, 4).map((u) => (
                      <div key={u.id} className="flex items-center gap-2.5 text-xs">
                        <div className="w-10 h-10 rounded-lg bg-slate-50 border border-slate-100 relative overflow-hidden shrink-0">
                          <SafeProductImage
                            src={u.fotograf}
                            alt={u.ad}
                            fill
                            className="object-contain p-1"
                            placeholderIconSize={14}
                          />
                        </div>
                        <div className="flex-1 min-w-0">
                          <div className="font-medium text-slate-800 truncate">{u.ad}</div>
                          <div className="text-[11px] text-slate-400 flex items-center gap-1.5 flex-wrap">
                            <span>
                              {u.adet} adet ×{' '}
                              <strong className={u.has_discount ? 'text-brand-red' : 'text-slate-600'}>
                                {u.birim_fiyat_tl.toLocaleString('tr-TR')} ₺
                              </strong>
                            </span>
                            {u.has_discount && u.normal_fiyat_tl && u.normal_fiyat_tl > u.birim_fiyat_tl && (
                              <span className="line-through text-slate-300">
                                {u.normal_fiyat_tl.toLocaleString('tr-TR')} ₺
                              </span>
                            )}
                          </div>
                        </div>
                      </div>
                    ))}
                    {cart.urunler.length > 4 && (
                      <div className="text-[11px] text-slate-400">
                        +{cart.urunler.length - 4} ürün daha
                      </div>
                    )}
                  </div>
                </div>

                <div className="flex flex-wrap gap-2 pt-3 border-t border-slate-100">
                  <button
                    type="button"
                    disabled={sendingUserId === cart.user_id || !cart.email}
                    onClick={() => handleSendReminder(cart)}
                    className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 disabled:opacity-50 text-white text-xs font-display font-bold uppercase tracking-wider"
                  >
                    {sendingUserId === cart.user_id ? (
                      <Loader2 size={13} className="animate-spin" />
                    ) : (
                      <Mail size={13} />
                    )}
                    Hatırlatma Maili
                  </button>
                  {wa && (
                    <a
                      href={`https://wa.me/${wa}?text=${encodeURIComponent(waMsg)}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-display font-bold uppercase tracking-wider"
                    >
                      <MessageCircle size={13} /> WhatsApp
                    </a>
                  )}
                </div>
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}
