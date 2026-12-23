'use client'

import { useEffect, useState, useRef, useCallback } from 'react'
import { createClient } from '@/lib/supabase'
import {
  Bell,
  RefreshCw,
  Send,
  Trash2,
  Mail,
  Phone,
  MessageCircle,
  Package,
  CheckCircle,
  Clock,
  ExternalLink,
  Loader2,
  Layers,
  List,
} from 'lucide-react'
import SafeProductImage from '@/components/SafeProductImage'

interface StokTalepRow {
  id: string
  urun_id: string
  email: string
  telefon: string | null
  durum: string
  created_at: string
  urun: {
    id: string
    ad: string
    slug: string
    marka: string | null
    fotograf: string | null
    isOrderable: boolean
    stok_adedi: number
    stok_etiketi: string
  } | null
}

interface ProductGroup {
  urun_id: string
  urun: StokTalepRow['urun']
  bekleyen_sayisi: number
  bildirildi_sayisi: number
  son_talep: string
  musteriler: Array<{
    id: string
    email: string
    telefon: string | null
    durum: string
    created_at: string
  }>
}

function formatWaPhone(phone?: string | null): string {
  if (!phone) return ''
  const digits = phone.replace(/\D/g, '')
  if (digits.startsWith('90') && digits.length >= 12) return digits.slice(0, 12)
  if (digits.startsWith('0') && digits.length >= 11) return `9${digits.slice(0, 11)}`
  if (digits.length === 10 && digits.startsWith('5')) return `90${digits}`
  return digits.length >= 10 ? digits : ''
}

export default function AdminStokTalepleri() {
  const [talepler, setTalepler] = useState<StokTalepRow[]>([])
  const [groups, setGroups] = useState<ProductGroup[]>([])
  const [summary, setSummary] = useState({ bekleyen: 0, stogaGiren: 0, bildirildi: 0 })
  const [loading, setLoading] = useState(true)
  const [sendingAll, setSendingAll] = useState(false)
  const [sendingProductId, setSendingProductId] = useState<string | null>(null)
  const [viewMode, setViewMode] = useState<'grouped' | 'list'>('grouped')
  const [statusFilter, setStatusFilter] = useState<'bekliyor' | 'bildirildi' | 'tumu'>('bekliyor')
  const [notice, setNotice] = useState('')
  const supabase = useRef(createClient()).current

  const getToken = useCallback(async () => {
    const { data } = await supabase.auth.getSession()
    return data?.session?.access_token || ''
  }, [supabase])

  const loadData = useCallback(async () => {
    setLoading(true)
    try {
      const token = await getToken()
      const res = await fetch(`/api/admin/stok-talepleri?_t=${Date.now()}`, {
        cache: 'no-store',
        headers: { Authorization: `Bearer ${token}` },
      })
      const json = await res.json().catch(() => ({}))
      if (res.ok) {
        setTalepler(json.talepler || [])
        setGroups(json.groupedByProduct || [])
        setSummary(json.summary || { bekleyen: 0, stogaGiren: 0, bildirildi: 0 })
      }
    } finally {
      setLoading(false)
    }
  }, [getToken])

  useEffect(() => {
    loadData()
  }, [loadData])

  const triggerNotify = async (urunId?: string) => {
    if (urunId) setSendingProductId(urunId)
    else setSendingAll(true)
    setNotice('')
    try {
      const token = await getToken()
      const res = await fetch('/api/admin/stok-uyari-tetikle', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(urunId ? { urun_id: urunId } : {}),
      })
      const json = await res.json().catch(() => ({}))
      setNotice(json.message || json.error || 'İşlem tamamlandı.')
      await loadData()
    } finally {
      setSendingAll(false)
      setSendingProductId(null)
    }
  }

  const handleDelete = async (id: string) => {
    if (!confirm('Bu stok bildirim talebini silmek istiyor musunuz?')) return
    const token = await getToken()
    const res = await fetch(`/api/admin/stok-talepleri?id=${encodeURIComponent(id)}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${token}` },
    })
    if (res.ok) loadData()
  }

  const filteredList = talepler.filter(
    (t) => statusFilter === 'tumu' || t.durum === statusFilter
  )

  const filteredGroups = groups.filter((g) => {
    if (statusFilter === 'bekliyor') return g.bekleyen_sayisi > 0
    if (statusFilter === 'bildirildi') return g.bildirildi_sayisi > 0
    return true
  })

  return (
    <div className="space-y-6">
      {/* Başlık */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-3 mb-2">
            <div className="w-8 h-px bg-brand-red" />
            <span className="font-display font-semibold text-xs tracking-[0.3em] uppercase text-brand-red">
              Talep Takibi
            </span>
          </div>
          <h2 className="font-display font-black text-2xl uppercase text-slate-900">
            Gelince Haber Ver Talepleri
          </h2>
          <p className="font-body text-slate-500 text-sm mt-1">
            Tükenen ürünler için bildirim isteyen müşteriler ve tek tıkla stok geldi e-postası
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => triggerNotify()}
            disabled={sendingAll || summary.stogaGiren === 0}
            className="inline-flex items-center gap-2 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white px-4 py-2 rounded-lg font-display font-bold text-xs uppercase tracking-wider shadow-xs transition-colors"
          >
            {sendingAll ? <Loader2 size={14} className="animate-spin" /> : <Send size={14} />}
            Stoğa Girenlere Mail Gönder ({summary.stogaGiren})
          </button>
          <button
            type="button"
            onClick={loadData}
            className="inline-flex items-center gap-2 bg-white border border-slate-300 hover:border-brand-red text-slate-700 px-4 py-2 rounded-lg font-display font-bold text-xs uppercase tracking-wider"
          >
            <RefreshCw size={14} className={loading ? 'animate-spin' : ''} /> Yenile
          </button>
        </div>
      </div>

      {notice && (
        <div className="p-3.5 bg-emerald-50 border border-emerald-200 text-emerald-800 rounded-xl text-xs font-semibold flex items-center gap-2">
          <CheckCircle size={15} className="text-emerald-600" />
          <span>{notice}</span>
        </div>
      )}

      {/* KPI Kartları */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-xs">
          <Clock size={18} className="text-amber-500 mb-2" />
          <div className="font-display font-black text-3xl text-slate-900">{summary.bekleyen}</div>
          <div className="text-xs text-slate-500 mt-1">Bekleyen Müşteri Talebi</div>
        </div>
        <div className="bg-white border border-emerald-200 rounded-xl p-5 shadow-xs">
          <Bell size={18} className="text-emerald-600 mb-2" />
          <div className="font-display font-black text-3xl text-emerald-700">
            {summary.stogaGiren}
          </div>
          <div className="text-xs text-slate-500 mt-1">Stoğa Giren — Bildirime Hazır</div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-xs">
          <CheckCircle size={18} className="text-blue-600 mb-2" />
          <div className="font-display font-black text-3xl text-slate-900">
            {summary.bildirildi}
          </div>
          <div className="text-xs text-slate-500 mt-1">Bildirim Gönderilen</div>
        </div>
      </div>

      {/* Kontroller */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-wrap items-center justify-between gap-3 shadow-xs">
        <div className="flex flex-wrap gap-2">
          {(
            [
              { key: 'bekliyor', label: `Bekleyen (${summary.bekleyen})` },
              { key: 'bildirildi', label: `Bildirildi (${summary.bildirildi})` },
              { key: 'tumu', label: `Tümü (${talepler.length})` },
            ] as const
          ).map((f) => (
            <button
              key={f.key}
              type="button"
              onClick={() => setStatusFilter(f.key)}
              className={`px-3 py-1.5 rounded-lg text-xs font-display font-bold uppercase tracking-wider ${
                statusFilter === f.key
                  ? 'bg-slate-900 text-white'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-lg">
          <button
            type="button"
            onClick={() => setViewMode('grouped')}
            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-bold ${
              viewMode === 'grouped' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-500'
            }`}
          >
            <Layers size={13} /> Ürün Bazlı
          </button>
          <button
            type="button"
            onClick={() => setViewMode('list')}
            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-bold ${
              viewMode === 'list' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-500'
            }`}
          >
            <List size={13} /> Liste
          </button>
        </div>
      </div>

      {loading ? (
        <div className="py-16 flex justify-center">
          <Loader2 size={28} className="animate-spin text-brand-red" />
        </div>
      ) : viewMode === 'grouped' ? (
        <div className="space-y-4">
          {filteredGroups.length === 0 ? (
            <div className="bg-white border border-slate-200 rounded-xl p-12 text-center text-slate-400 text-sm">
              Bu filtrede stok bildirim talebi bulunmuyor.
            </div>
          ) : (
            filteredGroups.map((g) => (
              <div
                key={g.urun_id}
                className="bg-white border border-slate-200 rounded-xl p-5 shadow-xs space-y-4"
              >
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-14 h-14 rounded-xl bg-slate-50 border border-slate-200 relative overflow-hidden shrink-0 flex items-center justify-center">
                      {g.urun?.fotograf ? (
                        <SafeProductImage
                          src={g.urun.fotograf}
                          alt={g.urun.ad}
                          fill
                          className="object-contain p-1"
                        />
                      ) : (
                        <Package size={22} className="text-slate-300" />
                      )}
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <h3 className="font-display font-bold text-sm sm:text-base text-slate-900 truncate">
                          {g.urun?.ad || `Ürün (${g.urun_id.slice(0, 8)})`}
                        </h3>
                        {g.urun?.slug && (
                          <a
                            href={`/urun/${g.urun.slug}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="text-slate-400 hover:text-brand-red"
                          >
                            <ExternalLink size={13} />
                          </a>
                        )}
                      </div>
                      <div className="flex flex-wrap items-center gap-2 mt-1">
                        <span
                          className={`text-[10px] font-bold uppercase px-2 py-0.5 rounded-full border ${
                            g.urun?.isOrderable
                              ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                              : 'bg-rose-50 text-rose-700 border-rose-200'
                          }`}
                        >
                          {g.urun?.isOrderable
                            ? `Stoğa Girdi (${g.urun.stok_adedi} adet)`
                            : 'Hâlâ Tükendi'}
                        </span>
                        <span className="text-[11px] font-bold text-amber-700 bg-amber-50 border border-amber-200 px-2 py-0.5 rounded-full">
                          {g.bekleyen_sayisi} Bekleyen
                        </span>
                        {g.bildirildi_sayisi > 0 && (
                          <span className="text-[11px] text-slate-500">
                            {g.bildirildi_sayisi} bildirildi
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  {g.urun?.isOrderable && g.bekleyen_sayisi > 0 && (
                    <button
                      type="button"
                      disabled={sendingProductId === g.urun_id}
                      onClick={() => triggerNotify(g.urun_id)}
                      className="shrink-0 inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-display font-bold uppercase tracking-wider"
                    >
                      {sendingProductId === g.urun_id ? (
                        <Loader2 size={13} className="animate-spin" />
                      ) : (
                        <Send size={13} />
                      )}
                      Bu Ürüne Bildir ({g.bekleyen_sayisi})
                    </button>
                  )}
                </div>

                <div className="border-t border-slate-100 pt-3 grid grid-cols-1 md:grid-cols-2 gap-2">
                  {g.musteriler
                    .filter((m) => statusFilter === 'tumu' || m.durum === statusFilter)
                    .map((m) => {
                      const wa = formatWaPhone(m.telefon)
                      return (
                        <div
                          key={m.id}
                          className="flex items-center justify-between gap-2 bg-slate-50 border border-slate-100 rounded-lg px-3 py-2 text-xs"
                        >
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5 text-slate-800 font-medium truncate">
                              <Mail size={11} className="text-slate-400 shrink-0" />
                              <span className="truncate">{m.email}</span>
                            </div>
                            {m.telefon && (
                              <div className="flex items-center gap-1 text-[11px] text-slate-500 mt-0.5">
                                <Phone size={10} /> {m.telefon}
                              </div>
                            )}
                          </div>
                          <div className="flex items-center gap-1 shrink-0">
                            {wa && (
                              <a
                                href={`https://wa.me/${wa}?text=${encodeURIComponent(
                                  `Merhaba, Sescim.com'da beklediğiniz "${g.urun?.ad || 'ürün'}" yeniden stoklarımızda!`
                                )}`}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="p-1.5 rounded bg-emerald-100 text-emerald-700 hover:bg-emerald-600 hover:text-white"
                                title="WhatsApp ile haber ver"
                              >
                                <MessageCircle size={12} />
                              </a>
                            )}
                            <button
                              type="button"
                              onClick={() => handleDelete(m.id)}
                              className="p-1.5 rounded text-slate-400 hover:text-rose-600 hover:bg-rose-50"
                              title="Sil"
                            >
                              <Trash2 size={12} />
                            </button>
                          </div>
                        </div>
                      )
                    })}
                </div>
              </div>
            ))
          )}
        </div>
      ) : (
        <div className="bg-white border border-slate-200 rounded-xl overflow-x-auto shadow-xs">
          <table className="w-full text-sm">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-left text-[10px] font-display font-bold uppercase tracking-widest text-slate-500">
                <th className="py-3 px-4">Ürün</th>
                <th className="py-3 px-4">Müşteri</th>
                <th className="py-3 px-4">Stok</th>
                <th className="py-3 px-4">Durum</th>
                <th className="py-3 px-4">Tarih</th>
                <th className="py-3 px-4">İşlem</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredList.map((r) => (
                <tr key={r.id} className="hover:bg-slate-50">
                  <td className="py-3 px-4 font-medium text-slate-900">
                    {r.urun?.ad || r.urun_id.slice(0, 8)}
                  </td>
                  <td className="py-3 px-4 text-xs text-slate-600">
                    <div>{r.email}</div>
                    {r.telefon && <div className="text-slate-400">{r.telefon}</div>}
                  </td>
                  <td className="py-3 px-4">
                    <span
                      className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${
                        r.urun?.isOrderable
                          ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                          : 'bg-rose-50 text-rose-700 border-rose-200'
                      }`}
                    >
                      {r.urun?.isOrderable ? 'Stokta' : 'Tükendi'}
                    </span>
                  </td>
                  <td className="py-3 px-4">
                    <span
                      className={`text-[10px] font-bold uppercase px-2 py-0.5 rounded-full border ${
                        r.durum === 'bekliyor'
                          ? 'bg-amber-50 text-amber-700 border-amber-200'
                          : 'bg-blue-50 text-blue-700 border-blue-200'
                      }`}
                    >
                      {r.durum === 'bekliyor' ? 'Bekliyor' : 'Bildirildi'}
                    </span>
                  </td>
                  <td className="py-3 px-4 text-xs text-slate-500 whitespace-nowrap">
                    {new Date(r.created_at).toLocaleDateString('tr-TR')}
                  </td>
                  <td className="py-3 px-4">
                    <button
                      type="button"
                      onClick={() => handleDelete(r.id)}
                      className="p-1.5 rounded text-slate-400 hover:text-rose-600 hover:bg-rose-50"
                    >
                      <Trash2 size={14} />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {filteredList.length === 0 && (
            <div className="py-12 text-center text-slate-400 text-sm">Kayıt bulunamadı.</div>
          )}
        </div>
      )}
    </div>
  )
}
