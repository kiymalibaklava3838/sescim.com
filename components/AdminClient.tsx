'use client'

import { useEffect, useState, useRef } from 'react'
import { createClient } from '@/lib/supabase'
import { LogOut, Package, Users, ShoppingBag, LayoutDashboard, Layers, Mail, Tag, MessageSquare, LifeBuoy, Zap, Merge, RotateCcw, Sparkles, Star, Bell, ShoppingCart, Snowflake, Loader2 } from 'lucide-react'
import { useSeasonalThemeControl } from './SeasonalThemeProvider'
import dynamic from 'next/dynamic'

const AdminDashboard = dynamic(() => import('./AdminDashboard'), {
  loading: () => <div className="py-10 flex justify-center"><div className="w-8 h-8 border-2 border-slate-300 border-t-brand-red rounded-full animate-spin" /></div>
})
const AdminSiparisler = dynamic(() => import('./AdminSiparisler'), {
  loading: () => <div className="py-10 flex justify-center"><div className="w-8 h-8 border-2 border-slate-300 border-t-brand-red rounded-full animate-spin" /></div>
})
const AdminIadeYonetimi = dynamic(() => import('./AdminIadeYonetimi'), {
  loading: () => <div className="py-10 flex justify-center"><div className="w-8 h-8 border-2 border-slate-300 border-t-brand-red rounded-full animate-spin" /></div>
})
const AdminAddProduct = dynamic(() => import('./AdminAddProduct'), {
  loading: () => <div className="py-10 flex justify-center"><div className="w-8 h-8 border-2 border-slate-300 border-t-brand-red rounded-full animate-spin" /></div>
})
const AdminProductList = dynamic(() => import('./AdminProductList'), {
  loading: () => <div className="py-10 flex justify-center"><div className="w-8 h-8 border-2 border-slate-300 border-t-brand-red rounded-full animate-spin" /></div>
})
const AdminCampaignManager = dynamic(() => import('./AdminCampaignManager'), {
  loading: () => <div className="py-10 flex justify-center"><div className="w-8 h-8 border-2 border-slate-300 border-t-brand-red rounded-full animate-spin" /></div>
})
const AdminBanners = dynamic(() => import('./AdminBanners'), {
  loading: () => <div className="py-10 flex justify-center"><div className="w-8 h-8 border-2 border-slate-300 border-t-brand-red rounded-full animate-spin" /></div>
})
const AdminIlhamSetleri = dynamic(() => import('./AdminIlhamSetleri'), {
  loading: () => <div className="py-10 flex justify-center"><div className="w-8 h-8 border-2 border-slate-300 border-t-brand-red rounded-full animate-spin" /></div>
})
const AdminProTercih = dynamic(() => import('./AdminProTercih'), {
  loading: () => <div className="py-10 flex justify-center"><div className="w-8 h-8 border-2 border-slate-300 border-t-brand-red rounded-full animate-spin" /></div>
})

const AdminUyeYonetim = dynamic(() => import('./AdminUyeYonetim'), {
  loading: () => <div className="py-10 flex justify-center"><div className="w-8 h-8 border-2 border-slate-300 border-t-brand-red rounded-full animate-spin" /></div>
})
const AdminKuponYonetim = dynamic(() => import('./AdminKuponYonetim'), {
  loading: () => <div className="py-10 flex justify-center"><div className="w-8 h-8 border-2 border-slate-300 border-t-brand-red rounded-full animate-spin" /></div>
})
const AdminYorumYonetimi = dynamic(() => import('./AdminYorumYonetimi'), {
  loading: () => <div className="py-10 flex justify-center"><div className="w-8 h-8 border-2 border-slate-300 border-t-brand-red rounded-full animate-spin" /></div>
})
const AdminDestekYonetimi = dynamic(() => import('./AdminDestekYonetimi'), {
  loading: () => <div className="py-10 flex justify-center"><div className="w-8 h-8 border-2 border-slate-300 border-t-brand-red rounded-full animate-spin" /></div>
})
const AdminFirsatYonetimi = dynamic(() => import('./AdminFirsatYonetimi'), {
  loading: () => <div className="py-10 flex justify-center"><div className="w-8 h-8 border-2 border-slate-300 border-t-brand-red rounded-full animate-spin" /></div>
})
const AdminMarkaYonetimi = dynamic(() => import('./AdminMarkaYonetimi'), {
  loading: () => <div className="py-10 flex justify-center"><div className="w-8 h-8 border-2 border-slate-300 border-t-brand-red rounded-full animate-spin" /></div>
})
const AdminStokTalepleri = dynamic(() => import('./AdminStokTalepleri'), {
  loading: () => <div className="py-10 flex justify-center"><div className="w-8 h-8 border-2 border-slate-300 border-t-brand-red rounded-full animate-spin" /></div>
})
const AdminTerkEdilenSepetler = dynamic(() => import('./AdminTerkEdilenSepetler'), {
  loading: () => <div className="py-10 flex justify-center"><div className="w-8 h-8 border-2 border-slate-300 border-t-brand-red rounded-full animate-spin" /></div>
})

import AdminLoginForm from './AdminLoginForm'
import type { User, Session, AuthChangeEvent } from '@supabase/supabase-js'
import { LIGHT_PRODUCT_FIELDS } from '@/lib/product-queries'

interface AdminClientProps {
  onSuccess?: () => void
}

type Tab = 'dashboard' | 'siparisler' | 'iadeler' | 'urunler' | 'ilham_setleri' | 'pro_tercih' | 'markalar' | 'uyeler' | 'kupon' | 'kampanya' | 'banner' | 'yorumlar' | 'destek' | 'firsatlar' | 'stok_talepleri' | 'terk_sepetler'

interface AdminBadgeCounts {
  siparisler: number
  iadeler: number
  destek: number
  yorumlar: number
  stokTalepleri: number
}

export default function AdminClient({ onSuccess }: AdminClientProps) {
  const [user, setUser] = useState<User | null>(null)
  const [refreshTrigger, setRefreshTrigger] = useState(0)
  const [loading, setLoading] = useState(true)
  const [activeTab, setActiveTab] = useState<Tab>('dashboard')
  const [badgeCounts, setBadgeCounts] = useState<AdminBadgeCounts>({
    siparisler: 0,
    iadeler: 0,
    destek: 0,
    yorumlar: 0,
    stokTalepleri: 0,
  })
  const [themeBusy, setThemeBusy] = useState(false)
  const [themeNotice, setThemeNotice] = useState('')
  const { newYearEnabled, setNewYearEnabled } = useSeasonalThemeControl()
  const supabase = useRef(createClient()).current

  useEffect(() => {
    supabase.auth.getSession().then((response: any) => {
      const session = response.data.session
      setUser(session?.user ?? null)
      setLoading(false)
      if (session) { loadBadgeCounts(session.access_token) }
    })

    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event: AuthChangeEvent, session: Session | null) => {
      setUser(session?.user ?? null)
      if (session) {
        loadBadgeCounts(session.access_token)
        if (onSuccess) onSuccess()
      }
      else setLoading(false)
    })

    return () => {
      subscription.unsubscribe()
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [onSuccess])

  // Realtime rozet kanalı yalnızca admin oturumu açıldığında bağlanır (giriş ekranında gereksiz WebSocket açılmaz)
  useEffect(() => {
    if (!user) return
    const badgeChannel = supabase
      .channel('admin-client-live-badges')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'siparisler' }, () => loadBadgeCounts())
      .on('postgres_changes', { event: '*', schema: 'public', table: 'destek_talepleri' }, () => loadBadgeCounts())
      .on('postgres_changes', { event: '*', schema: 'public', table: 'urun_yorumlari' }, () => loadBadgeCounts())
      .on('postgres_changes', { event: '*', schema: 'public', table: 'stok_talepleri' }, () => loadBadgeCounts())
      .subscribe()

    return () => {
      supabase.removeChannel(badgeChannel)
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user])

  useEffect(() => {
    if (user) {
      loadBadgeCounts()
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeTab])

  const loadBadgeCounts = async (explicitToken?: string) => {
    try {
      let token = explicitToken || ''
      if (!token) {
        const { data } = await supabase.auth.getSession()
        token = data?.session?.access_token || ''
      }
      const res = await fetch(`/api/admin/bildirim-sayilari?_t=${Date.now()}`, {
        cache: 'no-store',
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      })
      if (res.ok) {
        const json = await res.json()
        setBadgeCounts({
          siparisler: Number(json.siparisler) || 0,
          iadeler: Number(json.iadeler) || 0,
          destek: Number(json.destek) || 0,
          yorumlar: Number(json.yorumlar) || 0,
          stokTalepleri: Number(json.stokTalepleri) || 0,
        })
        return
      }
    } catch {}

    // Fallback: yalnızca sipariş sayısını istemci tarafından kontrol et
    const { count } = await supabase
      .from('siparisler')
      .select('*', { count: 'exact', head: true })
      .in('durum', ['onaylandi', 'hazirlaniyor'])
      .neq('odeme_durumu', 'odeme_hatasi')
    setBadgeCounts((prev) => ({ ...prev, siparisler: count || 0 }))
  }

  const handleToggleNewYearTheme = async () => {
    const nextValue = !newYearEnabled
    setThemeBusy(true)
    setThemeNotice('')
    try {
      const { data } = await supabase.auth.getSession()
      const token = data?.session?.access_token || ''
      const res = await fetch('/api/admin/seasonal-theme', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ newYearEnabled: nextValue }),
      })
      const json = await res.json().catch(() => ({}))
      if (res.ok && json.success) {
        setNewYearEnabled(nextValue)
        setThemeNotice(nextValue ? 'Yılbaşı teması açıldı.' : 'Yılbaşı teması kapatıldı.')
        setTimeout(() => setThemeNotice(''), 3000)
      } else {
        alert(json.error || 'Tema ayarı güncellenemedi.')
      }
    } catch {
      alert('Bağlantı hatası oluştu.')
    } finally {
      setThemeBusy(false)
    }
  }

  const handleLogout = async () => {
    await supabase.auth.signOut()
    setUser(null)
  }

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="w-8 h-8 border-2 border-slate-300 border-t-brand-red rounded-full animate-spin" />
      </div>
    )
  }

  if (!user) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50">
        <div className="w-full max-w-md px-6">
          <div className="text-center mb-10">
            <div className="inline-flex items-center gap-3 mb-6">
              <div className="font-display leading-none text-left">
                <div className="text-slate-900 font-black text-3xl tracking-wide uppercase">sescim</div>
                <div className="text-brand-red text-sm tracking-[0.3em] uppercase">.com</div>
              </div>
            </div>
            <h1 className="font-display font-black text-2xl uppercase text-slate-900 tracking-widest">Admin Girişi</h1>
            <p className="font-body text-slate-900/30 text-sm mt-2">Yönetim paneline erişmek için giriş yapın.</p>
          </div>
          <div className="bg-white border border-slate-200 p-8">
            <AdminLoginForm onSuccess={() => {
              supabase.auth.getSession().then((response: any) => {
                const session = response.data.session;
                if (session) {
                  setUser(session.user);
                  loadBadgeCounts(session.access_token)
                  if (onSuccess) onSuccess()
                }
              })
            }} />
          </div>
        </div>
      </div>
    )
  }

  const tabs = [
    { id: 'dashboard' as Tab, label: 'Dashboard', icon: LayoutDashboard },
    { id: 'siparisler' as Tab, label: 'Siparişler', icon: ShoppingBag, badge: badgeCounts.siparisler },
    { id: 'iadeler' as Tab, label: 'İade & Değişim', icon: RotateCcw, badge: badgeCounts.iadeler },
    { id: 'urunler' as Tab, label: 'Ürünler', icon: Package },
    { id: 'stok_talepleri' as Tab, label: 'Stok Talepleri', icon: Bell, badge: badgeCounts.stokTalepleri },
    { id: 'terk_sepetler' as Tab, label: 'Terk Sepetler', icon: ShoppingCart },
    { id: 'ilham_setleri' as Tab, label: 'İlham Setleri', icon: Sparkles },
    { id: 'pro_tercih' as Tab, label: 'Pro Tercihleri', icon: Star },
    { id: 'markalar' as Tab, label: 'Markalar', icon: Merge },
    { id: 'uyeler' as Tab, label: 'Üye Yönetimi', icon: Users },
    { id: 'kupon' as Tab, label: 'Kupon Yönetimi', icon: Tag },
    { id: 'kampanya' as Tab, label: 'Toplu Mail', icon: Mail },
    { id: 'banner' as Tab, label: 'Vitrin & Banner', icon: Layers },
    { id: 'yorumlar' as Tab, label: 'Yorum Yönetimi', icon: MessageSquare, badge: badgeCounts.yorumlar },
    { id: 'destek' as Tab, label: 'Destek Talepleri', icon: LifeBuoy, badge: badgeCounts.destek },
    { id: 'firsatlar' as Tab, label: 'Flaş İndirimler', icon: Zap },
  ]

  return (
    <div className="min-h-screen pb-24">
      {/* Header */}
      <div className="bg-slate-50 border-b border-slate-200 py-10">
        <div className="max-w-7xl mx-auto px-6 flex items-center justify-between">
          <div>
            <div className="flex items-center gap-3 mb-2">
              <div className="w-8 h-px bg-brand-red" />
              <span className="font-display font-semibold text-xs tracking-[0.3em] uppercase text-brand-red">Yönetim Paneli</span>
            </div>
            <h1 className="font-display font-black text-4xl uppercase text-slate-900">ADMİN PANELİ</h1>
            <p className="font-body text-slate-900/30 text-sm mt-1">sescim.com — {user.email}</p>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={handleToggleNewYearTheme}
              disabled={themeBusy}
              className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-full border text-[11px] font-display font-bold uppercase tracking-wider transition-all shadow-2xs disabled:opacity-60 ${
                newYearEnabled
                  ? 'bg-gradient-to-r from-[#1a0d14] via-[#121e33] to-brand-red text-amber-300 border-amber-300/60 hover:opacity-95'
                  : 'bg-white text-slate-600 border-slate-300 hover:border-brand-red hover:text-brand-red'
              }`}
              title="Site genelindeki Yılbaşı temasını tek tıkla aç/kapat"
            >
              {themeBusy ? (
                <Loader2 size={13} className="animate-spin" />
              ) : (
                <Snowflake size={13} />
              )}
              <span>Yılbaşı Teması: {newYearEnabled ? 'AÇIK' : 'KAPALI'}</span>
            </button>
            {themeNotice && (
              <span className="text-xs font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2.5 py-1 rounded-lg">
                {themeNotice}
              </span>
            )}
            <button onClick={handleLogout}
              className="flex items-center gap-2 text-slate-900/40 hover:text-brand-red font-display font-semibold text-xs tracking-widest uppercase transition-colors">
              <LogOut size={14} />Çıkış
            </button>
          </div>
        </div>
      </div>

      {/* Sekmeler */}
      <div className="bg-slate-50 border-b border-slate-200">
        <div className="max-w-7xl mx-auto px-6 flex overflow-x-auto">
          {tabs.map(tab => {
            const Icon = tab.icon
            return (
              <button key={tab.id} onClick={() => setActiveTab(tab.id)}
                className={`flex items-center gap-2 px-5 py-4 font-display font-semibold text-xs tracking-widest uppercase border-b-2 transition-all duration-200 whitespace-nowrap relative flex-shrink-0 ${
                  activeTab === tab.id ? 'border-brand-red text-slate-900' : 'border-transparent text-slate-900/30 hover:text-slate-900/60'
                }`}>
                <Icon size={14} />
                {tab.label}
                {'badge' in tab && tab.badge ? (
                  <span className="min-w-[18px] h-[18px] px-1 bg-brand-red text-white text-[9px] font-black rounded-full flex items-center justify-center shadow-xs">
                    {tab.badge > 99 ? '99+' : tab.badge}
                  </span>
                ) : null}
              </button>
            )
          })}
        </div>
      </div>

      {/* İçerik */}
      <div className="max-w-7xl mx-auto px-6 pt-10">
        {activeTab === 'dashboard' && <AdminDashboard />}
        {activeTab === 'siparisler' && <AdminSiparisler />}
        {activeTab === 'iadeler' && <AdminIadeYonetimi />}

        {activeTab === 'urunler' && (
          <div className="grid lg:grid-cols-3 gap-12">
            <div className="lg:col-span-1">
              <h2 className="font-display font-bold text-xl uppercase tracking-wide text-slate-900 mb-6 red-line">Yeni Ürün Ekle</h2>
              <AdminAddProduct onAdded={() => setRefreshTrigger(prev => prev + 1)} />
            </div>
            <div className="lg:col-span-2">
              <h2 className="font-display font-bold text-xl uppercase tracking-wide text-slate-900 mb-6 red-line">Mevcut Ürünler</h2>
              <AdminProductList refreshTrigger={refreshTrigger} />
            </div>
          </div>
        )}

        {activeTab === 'ilham_setleri' && <AdminIlhamSetleri supabase={supabase} />}
        {activeTab === 'pro_tercih' && <AdminProTercih supabase={supabase} />}
        {activeTab === 'uyeler' && <AdminUyeYonetim supabaseClient={supabase} />}
        {activeTab === 'kupon' && <AdminKuponYonetim />}
        {activeTab === 'kampanya' && <AdminCampaignManager />}
        {activeTab === 'banner' && <AdminBanners supabase={supabase} />}
        {activeTab === 'yorumlar' && <AdminYorumYonetimi />}
        {activeTab === 'destek' && <AdminDestekYonetimi />}
        {activeTab === 'firsatlar' && <AdminFirsatYonetimi />}
        {activeTab === 'markalar' && <AdminMarkaYonetimi />}
        {activeTab === 'stok_talepleri' && <AdminStokTalepleri />}
        {activeTab === 'terk_sepetler' && <AdminTerkEdilenSepetler />}
      </div>
    </div>
  )
}