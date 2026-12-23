'use client'

import { useEffect, useState, useRef, useCallback, useMemo } from 'react'
import { createClient } from '@/lib/supabase'
import {
  Users,
  Search,
  RefreshCw,
  Mail,
  Phone,
  Calendar,
  ShoppingBag,
  CheckCircle,
  Clock,
  Download,
  X,
  MessageCircle,
  Tag,
  MapPin,
  RotateCcw,
  Copy,
  Check,
  Gift,
  AlertTriangle,
  ExternalLink,
  Loader2,
  Eye,
  Send,
} from 'lucide-react'
import { isCancelledOrRefundedOrder, isCountableRevenueOrder } from '@/lib/order-accounting'

interface Uye {
  id: string
  email: string
  created_at: string
  last_sign_in_at: string | null
  ad_soyad: string
  telefon: string
  user_metadata?: { full_name?: string; phone?: string }
  siparis_sayisi?: number
  iptal_iade_sayisi?: number
  bekleyen_siparis_sayisi?: number
  toplam_harcama?: number
  son_siparis_tarihi?: string | null
  email_confirmed?: boolean
}

interface MemberDetailData {
  user: Uye
  summary: {
    completedCount: number
    cancelledCount: number
    pendingCount: number
    netSpend: number
    lastOrderAt: string | null
  }
  siparisler: any[]
  adresler: any[]
  kuponlar: any[]
  destekTalepleri: any[]
}

type FilterKey = 'tumu' | 'siparis_veren' | 'siparis_yok' | 'iptal_iade' | 'dogrulanmamis'
type SortKey = 'newest' | 'vip' | 'orders' | 'last_login'
type DrawerTab = 'siparisler' | 'adresler' | 'kuponlar' | 'destek'

function formatWaPhone(phone?: string | null): string {
  if (!phone || phone === '—') return ''
  const digits = phone.replace(/\D/g, '')
  if (!digits) return ''
  if (digits.startsWith('90') && digits.length >= 12) return digits.slice(0, 12)
  if (digits.startsWith('0') && digits.length >= 11) return `9${digits.slice(0, 11)}`
  if (digits.length === 10 && digits.startsWith('5')) return `90${digits}`
  return digits.length >= 10 ? digits : ''
}

function sanitizeExcelCell(val: unknown): string {
  const s = String(val ?? '')
  return /^[=+\-@\t\r]/.test(s) ? `'${s}` : s
}

const DURUM_LABELS: Record<string, { label: string; cls: string }> = {
  beklemede: { label: 'Beklemede', cls: 'bg-amber-50 text-amber-700 border-amber-200' },
  onaylandi: { label: 'Onaylandı', cls: 'bg-blue-50 text-blue-700 border-blue-200' },
  hazirlaniyor: { label: 'Hazırlanıyor', cls: 'bg-purple-50 text-purple-700 border-purple-200' },
  kargolandi: { label: 'Kargolandı', cls: 'bg-orange-50 text-orange-700 border-orange-200' },
  teslim_edildi: { label: 'Teslim Edildi', cls: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
  tamamlandi: { label: 'Tamamlandı', cls: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
  iptal: { label: 'İptal', cls: 'bg-rose-50 text-rose-700 border-rose-200' },
}

interface AdminUyeYonetimProps {
  supabaseClient?: any
}

export default function AdminUyeYonetim({ supabaseClient }: AdminUyeYonetimProps) {
  const [uyeler, setUyeler] = useState<Uye[]>([])
  const [loading, setLoading] = useState(true)
  const [isRefreshing, setIsRefreshing] = useState(false)
  const [errorMsg, setErrorMsg] = useState('')
  const [searchQ, setSearchQ] = useState('')
  const [filterKey, setFilterKey] = useState<FilterKey>('tumu')
  const [sortKey, setSortKey] = useState<SortKey>('newest')

  // Üye Detay Çekmecesi
  const [selectedUserId, setSelectedUserId] = useState<string | null>(null)
  const [detailLoading, setDetailLoading] = useState(false)
  const [detailData, setDetailData] = useState<MemberDetailData | null>(null)
  const [detailError, setDetailError] = useState('')
  const [drawerTab, setDrawerTab] = useState<DrawerTab>('siparisler')
  const [copiedText, setCopiedText] = useState<string | null>(null)

  // Özel Kupon Formu
  const [couponCode, setCouponCode] = useState('')
  const [couponType, setCouponType] = useState<'yuzde' | 'sabit'>('yuzde')
  const [couponAmount, setCouponAmount] = useState('10')
  const [couponMin, setCouponMin] = useState('')
  const [couponDays, setCouponDays] = useState('30')
  const [couponDesc, setCouponDesc] = useState('')
  const [couponSendEmail, setCouponSendEmail] = useState(true)
  const [couponSaving, setCouponSaving] = useState(false)
  const [couponResult, setCouponResult] = useState<{
    code: string
    whatsappText: string
    emailSent: boolean
  } | null>(null)
  const [couponError, setCouponError] = useState('')

  const internalSupabase = useRef(createClient()).current
  const supabase = supabaseClient || internalSupabase

  const getToken = useCallback(async () => {
    let session = (await supabase.auth.getSession()).data.session
    if (
      !session?.access_token ||
      (session.expires_at && session.expires_at * 1000 < Date.now() + 60000)
    ) {
      const refreshRes = await supabase.auth.refreshSession()
      session = refreshRes.data.session
    }
    return session?.access_token || ''
  }, [supabase])

  const loadUyeler = useCallback(
    async (isInitial = false) => {
      if (isInitial) setLoading(true)
      setIsRefreshing(true)
      setErrorMsg('')

      try {
        const token = await getToken()
        const res = await fetch(
          `/api/admin/uyeler?_t=${Date.now()}&r=${Math.random().toString(36).substring(7)}`,
          {
            method: 'GET',
            cache: 'no-store',
            headers: {
              Authorization: `Bearer ${token}`,
              'Cache-Control': 'no-cache, no-store, must-revalidate',
              Pragma: 'no-cache',
            },
          }
        )

        if (res.ok) {
          const data = await res.json()
          if (Array.isArray(data.users)) {
            setUyeler(data.users)
            return
          }
        }

        const errData = await res.json().catch(() => ({}))
        setErrorMsg(errData.error || 'Üyeler yüklenirken hata oluştu.')
      } catch (e) {
        console.error('Üye yükleme hatası:', e)
        setErrorMsg('Bağlantı hatası oluştu.')
      } finally {
        setLoading(false)
        setIsRefreshing(false)
      }
    },
    [getToken]
  )

  const openMemberDetail = useCallback(
    async (userId: string, initialTab: DrawerTab = 'siparisler') => {
      setSelectedUserId(userId)
      setDrawerTab(initialTab)
      setDetailLoading(true)
      setDetailError('')
      setCouponResult(null)
      setCouponError('')
      setCouponCode('')

      try {
        const token = await getToken()
        const res = await fetch(`/api/admin/uyeler/${userId}?_t=${Date.now()}`, {
          cache: 'no-store',
          headers: { Authorization: `Bearer ${token}` },
        })
        const json = await res.json().catch(() => ({}))
        if (!res.ok) {
          setDetailError(json.error || 'Üye detayları yüklenemedi.')
          setDetailData(null)
        } else {
          setDetailData(json)
        }
      } catch {
        setDetailError('Bağlantı hatası oluştu.')
        setDetailData(null)
      } finally {
        setDetailLoading(false)
      }
    },
    [getToken]
  )

  const handleAssignCoupon = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!selectedUserId) return
    setCouponSaving(true)
    setCouponError('')
    setCouponResult(null)

    try {
      const token = await getToken()
      const res = await fetch(`/api/admin/uyeler/${selectedUserId}/kupon`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          kod: couponCode.trim() || undefined,
          indirim_tipi: couponType,
          indirim_miktari: Number(couponAmount),
          min_tutar: couponMin ? Number(couponMin) : undefined,
          gecerlilik_gun: couponDays ? Number(couponDays) : 30,
          aciklama: couponDesc.trim() || undefined,
          send_email: couponSendEmail,
        }),
      })
      const json = await res.json().catch(() => ({}))
      if (!res.ok || !json.success) {
        setCouponError(json.error || 'Kupon tanımlanamadı.')
      } else {
        setCouponResult({
          code: json.coupon.kod,
          whatsappText: json.whatsappText,
          emailSent: !!json.emailSent,
        })
        setCouponCode('')
        setCouponDesc('')
        // Çekmecedeki kupon listesini tazele
        openMemberDetail(selectedUserId, 'kuponlar').catch(() => {})
      }
    } catch {
      setCouponError('Sunucu bağlantı hatası oluştu.')
    } finally {
      setCouponSaving(false)
    }
  }

  const copyValue = (text: string, key: string) => {
    if (typeof navigator !== 'undefined' && navigator.clipboard) {
      navigator.clipboard.writeText(text).catch(() => {})
    }
    setCopiedText(key)
    setTimeout(() => setCopiedText((prev) => (prev === key ? null : prev)), 2000)
  }

  useEffect(() => {
    loadUyeler(true)
  }, [loadUyeler])

  useEffect(() => {
    const channel = supabase
      .channel('admin-uyeler-realtime')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'uye_profiller' }, () => {
        loadUyeler(false)
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'profiles' }, () => {
        loadUyeler(false)
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'siparisler' }, () => {
        loadUyeler(false)
      })
      .subscribe()

    const timer = setInterval(() => {
      if (typeof document !== 'undefined' && !document.hidden) {
        loadUyeler(false)
      }
    }, 35000)

    return () => {
      supabase.removeChannel(channel)
      clearInterval(timer)
    }
  }, [supabase, loadUyeler])

  const filteredAndSorted = useMemo(() => {
    const q = searchQ.trim().toLowerCase()
    let list = uyeler.filter((u) => {
      if (filterKey === 'siparis_veren' && (u.siparis_sayisi || 0) <= 0) return false
      if (filterKey === 'siparis_yok' && (u.siparis_sayisi || 0) > 0) return false
      if (filterKey === 'iptal_iade' && (u.iptal_iade_sayisi || 0) <= 0) return false
      if (filterKey === 'dogrulanmamis' && u.email_confirmed) return false

      if (!q) return true
      const name = (u.ad_soyad || u.user_metadata?.full_name || '').toLowerCase()
      const email = (u.email || '').toLowerCase()
      const phone = (u.telefon || u.user_metadata?.phone || '').toLowerCase()
      return name.includes(q) || email.includes(q) || phone.includes(q)
    })

    list = [...list].sort((a, b) => {
      if (sortKey === 'vip') return (b.toplam_harcama || 0) - (a.toplam_harcama || 0)
      if (sortKey === 'orders') return (b.siparis_sayisi || 0) - (a.siparis_sayisi || 0)
      if (sortKey === 'last_login') {
        const am = a.last_sign_in_at ? new Date(a.last_sign_in_at).getTime() : 0
        const bm = b.last_sign_in_at ? new Date(b.last_sign_in_at).getTime() : 0
        return bm - am
      }
      return new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
    })

    return list
  }, [uyeler, searchQ, filterKey, sortKey])

  const stats = useMemo(() => {
    const thisMonthCount = uyeler.filter(
      (u) => (Date.now() - new Date(u.created_at).getTime()) / 86400000 <= 30
    ).length
    const withOrdersCount = uyeler.filter((u) => (u.siparis_sayisi || 0) > 0).length
    const confirmedCount = uyeler.filter((u) => u.email_confirmed).length
    const withCancelledCount = uyeler.filter((u) => (u.iptal_iade_sayisi || 0) > 0).length
    const totalNetRevenue = uyeler.reduce((s, u) => s + Number(u.toplam_harcama || 0), 0)
    return {
      thisMonthCount,
      withOrdersCount,
      confirmedCount,
      withCancelledCount,
      totalNetRevenue,
    }
  }, [uyeler])

  const exportExcel = async () => {
    const rows = filteredAndSorted.map((u) => ({
      'Ad Soyad': sanitizeExcelCell(u.ad_soyad || u.user_metadata?.full_name || '—'),
      'E-posta': sanitizeExcelCell(u.email),
      Telefon: sanitizeExcelCell(u.telefon || '—'),
      'Doğrulanmış': u.email_confirmed ? 'Evet' : 'Hayır',
      'Başarılı Satış Adedi': u.siparis_sayisi || 0,
      'İptal / İade Adedi': u.iptal_iade_sayisi || 0,
      'Bekleyen Sipariş': u.bekleyen_siparis_sayisi || 0,
      'Net Harcama (TL)': Math.round(Number(u.toplam_harcama || 0)),
      'Son Sipariş Tarihi': u.son_siparis_tarihi
        ? new Date(u.son_siparis_tarihi).toLocaleDateString('tr-TR')
        : '—',
      'Kayıt Tarihi': new Date(u.created_at).toLocaleDateString('tr-TR'),
      'Son Giriş': u.last_sign_in_at
        ? new Date(u.last_sign_in_at).toLocaleDateString('tr-TR')
        : '—',
    }))

    const XLSX = await import('xlsx')
    const ws = XLSX.utils.json_to_sheet(rows)
    ws['!cols'] = [
      { wch: 24 },
      { wch: 28 },
      { wch: 16 },
      { wch: 12 },
      { wch: 18 },
      { wch: 16 },
      { wch: 15 },
      { wch: 16 },
      { wch: 16 },
      { wch: 14 },
      { wch: 14 },
    ]
    const wb = XLSX.utils.book_new()
    XLSX.utils.book_append_sheet(wb, ws, 'Uyeler')
    XLSX.writeFile(wb, `Sescim_Uyeler_${new Date().toISOString().slice(0, 10)}.xlsx`)
  }

  if (loading && uyeler.length === 0) {
    return (
      <div className="py-20 flex flex-col items-center justify-center gap-3">
        <div className="w-8 h-8 border-2 border-slate-300 border-t-brand-red rounded-full animate-spin" />
        <span className="font-display text-xs tracking-widest uppercase text-slate-400">
          Üyeler yükleniyor...
        </span>
      </div>
    )
  }

  const filterPills: Array<{ key: FilterKey; label: string; count: number }> = [
    { key: 'tumu', label: 'Tümü', count: uyeler.length },
    { key: 'siparis_veren', label: 'Satış Yapılanlar', count: stats.withOrdersCount },
    { key: 'siparis_yok', label: 'Sipariş Yok', count: uyeler.length - stats.withOrdersCount },
    { key: 'iptal_iade', label: 'İptal/İadesi Olan', count: stats.withCancelledCount },
    { key: 'dogrulanmamis', label: 'Doğrulanmamış', count: uyeler.length - stats.confirmedCount },
  ]

  return (
    <div className="space-y-6">
      {/* Üst Başlık */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-3 mb-2">
            <div className="w-8 h-px bg-brand-red" />
            <span className="font-display font-semibold text-xs tracking-[0.3em] uppercase text-brand-red">
              Kullanıcı Yönetimi
            </span>
          </div>
          <h2 className="font-display font-black text-2xl uppercase text-slate-900">
            Üye Yönetimi
          </h2>
          <p className="font-body text-slate-500 text-sm mt-1">
            İptal/iade ayrıştırılmış net satış verileri, VIP sıralama, üye detayı ve özel kupon tanımlama
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={exportExcel}
            className="flex items-center gap-2 bg-emerald-600 hover:bg-emerald-700 text-white px-4 py-2 font-display font-bold text-xs tracking-wider uppercase rounded-lg transition-colors shadow-xs"
          >
            <Download size={14} /> Excel
          </button>
          <button
            type="button"
            onClick={() => loadUyeler(false)}
            disabled={isRefreshing}
            className="flex items-center gap-2 border border-slate-300 text-slate-700 hover:border-brand-red/50 hover:text-slate-900 px-4 py-2 font-display font-bold text-xs tracking-wider uppercase rounded-lg transition-all bg-white shadow-xs disabled:opacity-50"
          >
            <RefreshCw size={14} className={isRefreshing ? 'animate-spin text-brand-red' : ''} />
            {isRefreshing ? 'Yenileniyor...' : 'Yenile'}
          </button>
        </div>
      </div>

      {errorMsg && (
        <div className="p-4 bg-rose-50 border border-rose-200 text-rose-700 text-sm rounded-xl flex items-center justify-between">
          <span>{errorMsg}</span>
          <button onClick={() => loadUyeler(true)} className="underline font-bold text-xs">
            Tekrar Dene
          </button>
        </div>
      )}

      {/* KPI Kartları */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-xs">
          <Users size={18} className="text-brand-red mb-2.5" />
          <div className="font-display font-black text-3xl text-slate-900">{uyeler.length}</div>
          <div className="font-body text-slate-500 text-xs mt-1">
            Toplam Üye ({stats.thisMonthCount} son 30 gün)
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-xs">
          <ShoppingBag size={18} className="text-emerald-600 mb-2.5" />
          <div className="font-display font-black text-3xl text-slate-900">
            {stats.withOrdersCount}
          </div>
          <div className="font-body text-slate-500 text-xs mt-1">Net Satış Yapılan Üye</div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-xs">
          <RotateCcw size={18} className="text-rose-500 mb-2.5" />
          <div className="font-display font-black text-3xl text-slate-900">
            {stats.withCancelledCount}
          </div>
          <div className="font-body text-slate-500 text-xs mt-1">İptal / İade Kaydı Olan</div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-xs">
          <CheckCircle size={18} className="text-blue-600 mb-2.5" />
          <div className="font-display font-black text-2xl sm:text-3xl text-slate-900">
            {Math.round(stats.totalNetRevenue).toLocaleString('tr-TR')} ₺
          </div>
          <div className="font-body text-slate-500 text-xs mt-1">
            Üyelerden Net Ciro ({stats.confirmedCount} doğrulanmış)
          </div>
        </div>
      </div>

      {/* Filtre + Arama + Sıralama */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-xs space-y-3">
        <div className="flex flex-wrap gap-2">
          {filterPills.map((p) => (
            <button
              key={p.key}
              type="button"
              onClick={() => setFilterKey(p.key)}
              className={`px-3 py-1.5 rounded-lg text-xs font-display font-bold uppercase tracking-wider transition-all ${
                filterKey === p.key
                  ? 'bg-slate-900 text-white shadow-xs'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              {p.label} ({p.count})
            </button>
          ))}
        </div>

        <div className="flex flex-col sm:flex-row gap-3">
          <div className="relative flex-1">
            <Search size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={searchQ}
              onChange={(e) => setSearchQ(e.target.value)}
              placeholder="Üye ara (Ad, Soyad, E-posta, Telefon)..."
              className="w-full bg-slate-50 border border-slate-200 rounded-lg text-slate-900 pl-10 pr-4 py-2.5 text-sm font-body focus:outline-none focus:border-brand-red focus:bg-white transition-colors"
            />
          </div>
          <select
            value={sortKey}
            onChange={(e) => setSortKey(e.target.value as SortKey)}
            className="bg-slate-50 border border-slate-200 rounded-lg px-3.5 py-2.5 text-xs font-display font-bold uppercase tracking-wider text-slate-700 focus:outline-none focus:border-brand-red"
          >
            <option value="newest">En Yeni Kayıt</option>
            <option value="vip">En Çok Harcayan (VIP)</option>
            <option value="orders">En Çok Satış Adedi</option>
            <option value="last_login">Son Giriş Tarihi</option>
          </select>
        </div>
      </div>

      {/* Tablo */}
      <div className="overflow-x-auto bg-white border border-slate-200 rounded-xl shadow-xs">
        <table className="w-full">
          <thead>
            <tr className="border-b border-slate-200 bg-slate-50">
              {['Üye', 'E-posta', 'Telefon', 'Net Satış / İptal', 'Kayıt / Son Giriş', 'İşlem'].map(
                (h) => (
                  <th
                    key={h}
                    className="text-left py-3 px-4 font-display font-semibold text-[10px] tracking-widest uppercase text-slate-500 whitespace-nowrap"
                  >
                    {h}
                  </th>
                )
              )}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {filteredAndSorted.map((uye) => {
              const displayName = uye.ad_soyad || uye.user_metadata?.full_name || 'İsimsiz Üye'
              const displayPhone = uye.telefon || uye.user_metadata?.phone || '—'
              const waPhone = formatWaPhone(displayPhone)
              const completedCount = uye.siparis_sayisi || 0
              const cancelledCount = uye.iptal_iade_sayisi || 0
              const pendingCount = uye.bekleyen_siparis_sayisi || 0

              return (
                <tr
                  key={uye.id}
                  onClick={() => openMemberDetail(uye.id)}
                  className="hover:bg-slate-50/90 transition-colors cursor-pointer"
                >
                  <td className="py-3.5 px-4">
                    <div className="font-display font-bold text-sm text-slate-900">
                      {displayName}
                    </div>
                    <div className="text-[10px] text-slate-400 font-mono mt-0.5">
                      ID: {uye.id.slice(0, 8)}...
                    </div>
                  </td>

                  <td className="py-3.5 px-4">
                    <div className="flex items-center gap-1.5 font-body text-sm text-slate-800">
                      <Mail size={13} className="text-slate-400 shrink-0" />
                      <span className="truncate max-w-[220px]">{uye.email}</span>
                      {uye.email_confirmed && (
                        <span
                          className="text-[9px] bg-emerald-50 text-emerald-700 border border-emerald-200 px-1 rounded font-bold shrink-0"
                          title="Doğrulanmış E-posta"
                        >
                          ✓
                        </span>
                      )}
                    </div>
                  </td>

                  <td className="py-3.5 px-4">
                    <div className="flex items-center gap-1.5 font-body text-xs text-slate-600 whitespace-nowrap">
                      <Phone size={12} className="text-slate-400 shrink-0" />
                      <span>{displayPhone}</span>
                    </div>
                  </td>

                  <td className="py-3.5 px-4">
                    <div className="flex flex-col gap-1">
                      <div className="flex flex-wrap items-center gap-1">
                        {completedCount > 0 ? (
                          <span className="inline-flex items-center gap-1 text-[10px] font-bold text-emerald-800 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded">
                            <ShoppingBag size={10} /> {completedCount} Satış
                          </span>
                        ) : (
                          <span className="text-[11px] text-slate-400">Satış yok</span>
                        )}
                        {cancelledCount > 0 && (
                          <span className="inline-flex items-center gap-1 text-[10px] font-bold text-rose-700 bg-rose-50 border border-rose-200 px-2 py-0.5 rounded">
                            <RotateCcw size={10} /> {cancelledCount} İptal/İade
                          </span>
                        )}
                        {pendingCount > 0 && (
                          <span className="inline-flex items-center gap-1 text-[10px] font-bold text-amber-700 bg-amber-50 border border-amber-200 px-2 py-0.5 rounded">
                            {pendingCount} Bekleyen
                          </span>
                        )}
                      </div>
                      {uye.toplam_harcama ? (
                        <span className="text-[11px] text-slate-700 font-mono font-bold">
                          Net: {Math.round(uye.toplam_harcama).toLocaleString('tr-TR')} ₺
                        </span>
                      ) : null}
                    </div>
                  </td>

                  <td className="py-3.5 px-4 whitespace-nowrap">
                    <div className="font-body text-xs text-slate-600 flex items-center gap-1">
                      <Calendar size={11} className="text-slate-400" />
                      {new Date(uye.created_at).toLocaleDateString('tr-TR')}
                    </div>
                    <div className="font-body text-[11px] text-slate-400 flex items-center gap-1 mt-0.5">
                      <Clock size={11} className="text-slate-300" />
                      {uye.last_sign_in_at
                        ? new Date(uye.last_sign_in_at).toLocaleDateString('tr-TR')
                        : 'Giriş yok'}
                    </div>
                  </td>

                  <td className="py-3.5 px-4 whitespace-nowrap" onClick={(e) => e.stopPropagation()}>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => openMemberDetail(uye.id)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-900 hover:text-white text-slate-700 text-[11px] font-display font-bold uppercase tracking-wider transition-colors"
                      >
                        <Eye size={12} /> Detay
                      </button>
                      <button
                        type="button"
                        onClick={() => openMemberDetail(uye.id, 'kuponlar')}
                        title="Özel Kupon Tanımla"
                        className="p-1.5 rounded-lg bg-amber-50 border border-amber-200 text-amber-700 hover:bg-amber-500 hover:text-white transition-colors"
                      >
                        <Gift size={13} />
                      </button>
                      {waPhone && (
                        <a
                          href={`https://wa.me/${waPhone}?text=${encodeURIComponent(
                            `Merhaba ${displayName !== '—' ? displayName : ''}, Sescim.com ekibinden size ulaşıyoruz.`
                          )}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          title="WhatsApp Mesajı"
                          className="p-1.5 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-700 hover:bg-emerald-600 hover:text-white transition-colors"
                        >
                          <MessageCircle size={13} />
                        </a>
                      )}
                    </div>
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
        {filteredAndSorted.length === 0 && (
          <div className="py-14 text-center text-slate-400 font-body">
            <Users size={36} className="mx-auto mb-3 opacity-30 text-slate-400" />
            <p className="font-display text-sm tracking-wider uppercase text-slate-500">
              Üye Bulunamadı
            </p>
            <p className="text-xs text-slate-400 mt-1">
              Arama ve filtre kriterlerine uygun kullanıcı kaydı mevcut değil.
            </p>
          </div>
        )}
      </div>

      {/* Slide-Over Üye Detay Çekmecesi */}
      {selectedUserId && (
        <div className="fixed inset-0 z-[99990] flex justify-end">
          <div
            className="absolute inset-0 bg-slate-950/60 backdrop-blur-xs"
            onClick={() => setSelectedUserId(null)}
          />
          <div className="relative w-full max-w-2xl bg-slate-50 h-full shadow-2xl flex flex-col overflow-hidden">
            {/* Drawer Header */}
            <div className="bg-slate-900 text-white px-6 py-5 flex items-start justify-between gap-4 shrink-0">
              <div className="min-w-0">
                <div className="text-[10px] font-display font-bold uppercase tracking-[0.25em] text-amber-300">
                  Üye Detay Profili
                </div>
                <h3 className="font-display font-black text-2xl truncate mt-0.5">
                  {detailData?.user.ad_soyad || 'Yükleniyor...'}
                </h3>
                {detailData?.user && (
                  <div className="flex flex-wrap items-center gap-3 text-xs text-slate-300 mt-1.5">
                    <button
                      type="button"
                      onClick={() => copyValue(detailData.user.email, 'drawer-email')}
                      className="inline-flex items-center gap-1 hover:text-white transition-colors"
                    >
                      <Mail size={12} /> {detailData.user.email}
                      {copiedText === 'drawer-email' ? (
                        <Check size={11} className="text-emerald-400" />
                      ) : (
                        <Copy size={11} className="opacity-60" />
                      )}
                    </button>
                    {detailData.user.telefon && detailData.user.telefon !== '—' && (
                      <span className="inline-flex items-center gap-1">
                        <Phone size={12} /> {detailData.user.telefon}
                      </span>
                    )}
                    {formatWaPhone(detailData.user.telefon) && (
                      <a
                        href={`https://wa.me/${formatWaPhone(detailData.user.telefon)}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-emerald-600 hover:bg-emerald-500 text-white text-[10px] font-bold uppercase tracking-wider"
                      >
                        <MessageCircle size={11} /> WhatsApp
                      </a>
                    )}
                  </div>
                )}
              </div>
              <button
                type="button"
                onClick={() => setSelectedUserId(null)}
                className="p-2 rounded-lg text-slate-400 hover:text-white hover:bg-white/10 transition-colors"
              >
                <X size={20} />
              </button>
            </div>

            {detailLoading ? (
              <div className="flex-1 flex flex-col items-center justify-center gap-3">
                <Loader2 size={28} className="animate-spin text-brand-red" />
                <span className="text-xs font-display uppercase tracking-widest text-slate-400">
                  Üye geçmişi getiriliyor...
                </span>
              </div>
            ) : detailError || !detailData ? (
              <div className="p-6">
                <div className="p-4 bg-rose-50 border border-rose-200 rounded-xl text-rose-700 text-sm flex items-center gap-2">
                  <AlertTriangle size={16} />
                  <span>{detailError || 'Veri alınamadı.'}</span>
                </div>
              </div>
            ) : (
              <>
                {/* Özet KPI Bandı */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 p-4 bg-white border-b border-slate-200 shrink-0">
                  <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-3">
                    <div className="text-[10px] font-display font-bold uppercase tracking-wider text-emerald-700">
                      Net Harcama
                    </div>
                    <div className="font-display font-black text-lg text-emerald-900 mt-0.5">
                      {Math.round(detailData.summary.netSpend).toLocaleString('tr-TR')} ₺
                    </div>
                  </div>
                  <div className="bg-slate-50 border border-slate-200 rounded-xl p-3">
                    <div className="text-[10px] font-display font-bold uppercase tracking-wider text-slate-500">
                      Satış Adedi
                    </div>
                    <div className="font-display font-black text-lg text-slate-900 mt-0.5">
                      {detailData.summary.completedCount}
                    </div>
                  </div>
                  <div className="bg-rose-50 border border-rose-200 rounded-xl p-3">
                    <div className="text-[10px] font-display font-bold uppercase tracking-wider text-rose-700">
                      İptal / İade
                    </div>
                    <div className="font-display font-black text-lg text-rose-900 mt-0.5">
                      {detailData.summary.cancelledCount}
                    </div>
                  </div>
                  <div className="bg-slate-50 border border-slate-200 rounded-xl p-3">
                    <div className="text-[10px] font-display font-bold uppercase tracking-wider text-slate-500">
                      Kayıt Tarihi
                    </div>
                    <div className="font-display font-black text-sm text-slate-900 mt-1">
                      {new Date(detailData.user.created_at).toLocaleDateString('tr-TR')}
                    </div>
                  </div>
                </div>

                {/* Alt Sekmeler */}
                <div className="flex border-b border-slate-200 bg-white px-4 overflow-x-auto shrink-0">
                  {(
                    [
                      { key: 'siparisler', label: `Siparişler (${detailData.siparisler.length})` },
                      { key: 'kuponlar', label: `Özel Kupon (${detailData.kuponlar.length})` },
                      { key: 'adresler', label: `Adresler (${detailData.adresler.length})` },
                      { key: 'destek', label: `Destek/İade (${detailData.destekTalepleri.length})` },
                    ] as Array<{ key: DrawerTab; label: string }>
                  ).map((t) => (
                    <button
                      key={t.key}
                      type="button"
                      onClick={() => setDrawerTab(t.key)}
                      className={`px-4 py-3 text-xs font-display font-bold uppercase tracking-wider border-b-2 whitespace-nowrap transition-colors ${
                        drawerTab === t.key
                          ? 'border-brand-red text-slate-900'
                          : 'border-transparent text-slate-400 hover:text-slate-700'
                      }`}
                    >
                      {t.label}
                    </button>
                  ))}
                </div>

                {/* Drawer İçerik */}
                <div className="flex-1 overflow-y-auto p-5 space-y-4">
                  {drawerTab === 'siparisler' && (
                    <>
                      {detailData.siparisler.length === 0 ? (
                        <div className="text-center py-12 text-slate-400 text-sm">
                          Bu üyeye ait sipariş bulunmuyor.
                        </div>
                      ) : (
                        detailData.siparisler.map((s) => {
                          const isCancelled = isCancelledOrRefundedOrder(s)
                          const isRevenue = isCountableRevenueOrder(s)
                          const st = DURUM_LABELS[s.durum] || {
                            label: s.durum,
                            cls: 'bg-slate-100 text-slate-600 border-slate-200',
                          }
                          return (
                            <div
                              key={s.id}
                              className={`bg-white border rounded-xl p-4 space-y-3 shadow-xs ${
                                isCancelled ? 'border-rose-200 bg-rose-50/20' : 'border-slate-200'
                              }`}
                            >
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <div>
                                  <div className="font-mono font-bold text-sm text-slate-900">
                                    #{s.siparis_no}
                                  </div>
                                  <div className="text-[11px] text-slate-400">
                                    {new Date(s.created_at).toLocaleString('tr-TR')}
                                  </div>
                                </div>
                                <div className="flex flex-wrap items-center gap-1.5">
                                  <span
                                    className={`text-[10px] font-bold uppercase px-2 py-0.5 rounded-full border ${st.cls}`}
                                  >
                                    {st.label}
                                  </span>
                                  {s.odeme_durumu === 'iade_edildi' && (
                                    <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded-full border bg-cyan-50 text-cyan-700 border-cyan-200">
                                      Para İadesi
                                    </span>
                                  )}
                                  {s.odeme_durumu === 'kismi_iade' && (
                                    <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded-full border bg-amber-50 text-amber-700 border-amber-200">
                                      Kısmi İade
                                    </span>
                                  )}
                                  {s.odeme_durumu === 'odeme_hatasi' && (
                                    <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded-full border bg-rose-50 text-rose-700 border-rose-200">
                                      Ödeme Hatası
                                    </span>
                                  )}
                                  <span
                                    className={`font-display font-black text-sm ${
                                      isCancelled
                                        ? 'text-rose-500 line-through'
                                        : isRevenue
                                          ? 'text-emerald-700'
                                          : 'text-slate-700'
                                    }`}
                                  >
                                    {Number(s.toplam_tutar || 0).toLocaleString('tr-TR')} ₺
                                  </span>
                                </div>
                              </div>

                              {Array.isArray(s.siparis_kalemleri) && s.siparis_kalemleri.length > 0 && (
                                <div className="text-xs text-slate-600 bg-slate-50 rounded-lg p-2.5 space-y-1 border border-slate-100">
                                  {s.siparis_kalemleri.map((k: any) => (
                                    <div key={k.id} className="flex justify-between gap-2">
                                      <span className="truncate">
                                        {k.adet}x {k.urun_adi}
                                      </span>
                                      <span className="font-mono shrink-0">
                                        {(Number(k.birim_fiyat || 0) * Number(k.adet || 1)).toLocaleString('tr-TR')} ₺
                                      </span>
                                    </div>
                                  ))}
                                </div>
                              )}

                              <div className="flex items-center justify-between text-[11px] text-slate-400">
                                <span>
                                  {s.odeme_tipi === 'kart' ? 'Kredi Kartı' : 'Havale/EFT'}
                                  {s.kupon_kodu ? ` • Kupon: ${s.kupon_kodu}` : ''}
                                </span>
                                <a
                                  href={`/siparis/${s.id}/fatura`}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="inline-flex items-center gap-1 text-brand-red font-bold hover:underline"
                                >
                                  Fatura <ExternalLink size={11} />
                                </a>
                              </div>
                            </div>
                          )
                        })
                      )}
                    </>
                  )}

                  {drawerTab === 'kuponlar' && (
                    <div className="space-y-5">
                      {/* Yeni Kişiye Özel Kupon Formu */}
                      <form
                        onSubmit={handleAssignCoupon}
                        className="bg-white border border-amber-200 rounded-xl p-4 space-y-3 shadow-xs"
                      >
                        <div className="flex items-center gap-2">
                          <Gift size={16} className="text-brand-red" />
                          <h4 className="font-display font-black text-xs uppercase tracking-wider text-slate-900">
                            Bu Üyeye Tek Kullanımlık Özel Kupon Tanımla
                          </h4>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          <div>
                            <label className="text-[10px] font-display font-bold uppercase text-slate-500 block mb-1">
                              Kupon Kodu (Boş = Otomatik)
                            </label>
                            <input
                              type="text"
                              value={couponCode}
                              onChange={(e) => setCouponCode(e.target.value.toUpperCase())}
                              placeholder="Örn: OZEL10"
                              className="input-base text-xs py-2 font-mono uppercase"
                            />
                          </div>
                          <div>
                            <label className="text-[10px] font-display font-bold uppercase text-slate-500 block mb-1">
                              İndirim Tipi & Değeri
                            </label>
                            <div className="flex gap-2">
                              <select
                                value={couponType}
                                onChange={(e) => setCouponType(e.target.value as 'yuzde' | 'sabit')}
                                className="input-base text-xs py-2 w-28"
                              >
                                <option value="yuzde">Yüzde %</option>
                                <option value="sabit">Sabit ₺</option>
                              </select>
                              <input
                                type="number"
                                min="1"
                                max={couponType === 'yuzde' ? 100 : 100000}
                                value={couponAmount}
                                onChange={(e) => setCouponAmount(e.target.value)}
                                required
                                className="input-base text-xs py-2 flex-1"
                              />
                            </div>
                          </div>
                          <div>
                            <label className="text-[10px] font-display font-bold uppercase text-slate-500 block mb-1">
                              Min. Sepet Tutarı (₺)
                            </label>
                            <input
                              type="number"
                              min="0"
                              value={couponMin}
                              onChange={(e) => setCouponMin(e.target.value)}
                              placeholder="Limitsiz"
                              className="input-base text-xs py-2"
                            />
                          </div>
                          <div>
                            <label className="text-[10px] font-display font-bold uppercase text-slate-500 block mb-1">
                              Geçerlilik (Gün)
                            </label>
                            <input
                              type="number"
                              min="1"
                              max="365"
                              value={couponDays}
                              onChange={(e) => setCouponDays(e.target.value)}
                              className="input-base text-xs py-2"
                            />
                          </div>
                        </div>

                        <div>
                          <label className="text-[10px] font-display font-bold uppercase text-slate-500 block mb-1">
                            Açıklama
                          </label>
                          <input
                            type="text"
                            value={couponDesc}
                            onChange={(e) => setCouponDesc(e.target.value)}
                            placeholder="Örn: Bir sonraki alışverişiniz için teşekkür indirimi"
                            className="input-base text-xs py-2"
                          />
                        </div>

                        <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={couponSendEmail}
                            onChange={(e) => setCouponSendEmail(e.target.checked)}
                            className="accent-brand-red"
                          />
                          <span>Kuponu üyeye e-posta ile otomatik bildir</span>
                        </label>

                        {couponError && (
                          <div className="text-xs text-rose-600 font-semibold">{couponError}</div>
                        )}

                        {couponResult && (
                          <div className="bg-emerald-50 border border-emerald-200 rounded-lg p-3 space-y-2 text-xs text-emerald-900">
                            <div className="font-bold">
                              ✅ {couponResult.code} kuponu hesaba tanımlandı
                              {couponResult.emailSent ? ' ve e-posta gönderildi!' : '!'}
                            </div>
                            <div className="flex flex-wrap gap-2">
                              <button
                                type="button"
                                onClick={() => copyValue(couponResult.whatsappText, 'wa-msg')}
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded bg-white border border-emerald-300 text-emerald-800 font-bold hover:bg-emerald-100"
                              >
                                {copiedText === 'wa-msg' ? (
                                  <>
                                    <Check size={12} /> Kopyalandı
                                  </>
                                ) : (
                                  <>
                                    <Copy size={12} /> Mesajı Kopyala
                                  </>
                                )}
                              </button>
                              {formatWaPhone(detailData.user.telefon) && (
                                <a
                                  href={`https://wa.me/${formatWaPhone(detailData.user.telefon)}?text=${encodeURIComponent(
                                    couponResult.whatsappText
                                  )}`}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded bg-emerald-600 hover:bg-emerald-700 text-white font-bold"
                                >
                                  <MessageCircle size={12} /> WhatsApp ile Gönder
                                </a>
                              )}
                            </div>
                          </div>
                        )}

                        <button
                          type="submit"
                          disabled={couponSaving}
                          className="btn-primary text-xs py-2.5 px-5 rounded-lg inline-flex items-center gap-2 disabled:opacity-50"
                        >
                          {couponSaving ? (
                            <Loader2 size={14} className="animate-spin" />
                          ) : (
                            <Send size={14} />
                          )}
                          Kuponu Oluştur & Tanımla
                        </button>
                      </form>

                      {/* Mevcut Tanımlı Kuponlar */}
                      <div className="space-y-2.5">
                        <h4 className="font-display font-bold text-xs uppercase tracking-wider text-slate-500">
                          Üyenin Cüzdanındaki Kuponlar ({detailData.kuponlar.length})
                        </h4>
                        {detailData.kuponlar.length === 0 ? (
                          <div className="text-xs text-slate-400 bg-white border border-slate-200 rounded-xl p-5 text-center">
                            Henüz tanımlı özel kupon yok.
                          </div>
                        ) : (
                          detailData.kuponlar.map((k) => (
                            <div
                              key={k.id}
                              className="bg-white border border-slate-200 rounded-xl p-3.5 flex items-center justify-between gap-3"
                            >
                              <div className="min-w-0">
                                <div className="flex items-center gap-2 flex-wrap">
                                  <Tag size={13} className="text-brand-red" />
                                  <span className="font-mono font-bold text-sm text-slate-900">
                                    {k.kod}
                                  </span>
                                  {k.indirim_miktari != null && (
                                    <span className="text-[11px] font-bold text-brand-red">
                                      {k.indirim_tipi === 'yuzde'
                                        ? `%${k.indirim_miktari}`
                                        : `${Number(k.indirim_miktari).toLocaleString('tr-TR')} ₺`}
                                    </span>
                                  )}
                                </div>
                                {k.aciklama && (
                                  <p className="text-[11px] text-slate-500 mt-0.5 truncate">
                                    {k.aciklama}
                                  </p>
                                )}
                              </div>
                              <span
                                className={`shrink-0 text-[10px] font-bold uppercase px-2 py-0.5 rounded-full border ${
                                  k.kullanildi
                                    ? 'bg-slate-100 text-slate-500 border-slate-200'
                                    : 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                }`}
                              >
                                {k.kullanildi ? 'Kullanıldı' : 'Aktif'}
                              </span>
                            </div>
                          ))
                        )}
                      </div>
                    </div>
                  )}

                  {drawerTab === 'adresler' && (
                    <div className="space-y-3">
                      {detailData.adresler.length === 0 ? (
                        <div className="text-center py-12 text-slate-400 text-sm">
                          Kayıtlı adres bulunmuyor.
                        </div>
                      ) : (
                        detailData.adresler.map((a) => (
                          <div
                            key={a.id}
                            className="bg-white border border-slate-200 rounded-xl p-4 space-y-1 shadow-xs"
                          >
                            <div className="flex items-center gap-2 font-display font-bold text-sm text-slate-900">
                              <MapPin size={14} className="text-brand-red" />
                              <span>{a.adres_basligi || 'Adres'}</span>
                            </div>
                            <div className="text-xs font-semibold text-slate-700">
                              {a.ad_soyad} • {a.telefon}
                            </div>
                            <div className="text-xs text-slate-500">
                              {a.acik_adres} — {a.ilce} / {a.sehir}
                            </div>
                          </div>
                        ))
                      )}
                    </div>
                  )}

                  {drawerTab === 'destek' && (
                    <div className="space-y-3">
                      {detailData.destekTalepleri.length === 0 ? (
                        <div className="text-center py-12 text-slate-400 text-sm">
                          Destek veya iade talebi bulunmuyor.
                        </div>
                      ) : (
                        detailData.destekTalepleri.map((d) => (
                          <div
                            key={d.id}
                            className="bg-white border border-slate-200 rounded-xl p-4 space-y-1.5 shadow-xs"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-display font-bold text-xs uppercase text-slate-900">
                                {d.iade_kodu ? `${d.iade_kodu} • ` : ''}
                                {d.tip === 'destek' ? d.konu : d.tip.toUpperCase()}
                              </span>
                              <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded-full bg-slate-100 border border-slate-200 text-slate-600">
                                {d.durum}
                              </span>
                            </div>
                            <p className="text-xs text-slate-600">{d.mesaj}</p>
                            {d.yanit && (
                              <div className="text-[11px] bg-blue-50 border border-blue-200 rounded-lg p-2 text-blue-900">
                                <strong>Yanıt:</strong> {d.yanit}
                              </div>
                            )}
                            <div className="text-[10px] text-slate-400">
                              {new Date(d.created_at).toLocaleString('tr-TR')}
                            </div>
                          </div>
                        ))
                      )}
                    </div>
                  )}
                </div>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  )
}
