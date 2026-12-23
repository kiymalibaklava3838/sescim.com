'use client'

import { useState, useEffect, useRef } from 'react'
import Link from 'next/link'
import Image from 'next/image'
import { usePathname } from 'next/navigation'
import { 
  Search, Phone, Heart, User, Menu, X, ChevronRight, Compass,
  Sparkles, Gift, Zap, Tag, Speaker, Lightbulb, Monitor, 
  Headphones, Music, Mic, Package, Plug, Truck, CircleDot 
} from 'lucide-react'
import CartIcon from './CartIcon'
import MobileDrawer from './MobileDrawer'

const categoryIcons: Record<string, any> = {
  'Ses Sistemleri': Speaker,
  'Işık Sistemleri': Lightbulb,
  'Görüntü Sistemleri': Monitor,
  'Kulaklık & Monitör': Headphones,
  'DJ Ekipmanları': Music,
  'Stüdyo Ekipmanları': Mic,
  'Sahne ve Truss': Package,
  'Kablo, Stand ve Aksesuar': Plug,
  'Taşıma ve Altyapı': Truck,
}
import ProductSearch from './ProductSearch'
import { NEW_KATEGORI_HIYERARSI } from '@/lib/categories'
import { createClient } from '@/lib/supabase'
import type { User as SupabaseUser } from '@supabase/supabase-js'
import { pullCartFromSupabase, setCartUserId } from '@/lib/cart'
import { getFavoritesCount, pullFavoritesFromAccount, setFavoritesUserId } from '@/lib/product-lists'
import { shouldExcludeSeasonalPath } from '@/lib/seasonal-theme'
import { useNewYearTheme } from './SeasonalThemeProvider'
import {
  NewYearFairyLights,
  NewYearHeaderFrostCorners,
  NewYearSantaHat,
  NewYearSnowCap,
} from './NewYearNavbarDecor'

export default function Navbar() {
  const pathname = usePathname()
  const newYearSetting = useNewYearTheme()
  const newYearActive = newYearSetting && !shouldExcludeSeasonalPath(pathname)
  const [user, setUser] = useState<SupabaseUser | null>(null)
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false)
  const [activeMegaCategory, setActiveMegaCategory] = useState<string | null>(null)
  const [mounted, setMounted] = useState(false)
  const [favCount, setFavCount] = useState(0)
  const supabase = useRef(createClient()).current

  useEffect(() => {
    setMounted(true)
    const updateFav = () => setFavCount(getFavoritesCount())
    updateFav()
    window.addEventListener('product-lists-updated', updateFav)
    return () => window.removeEventListener('product-lists-updated', updateFav)
  }, [])

  useEffect(() => {
    if (mobileMenuOpen) {
      document.body.style.overflow = 'hidden'
      const handleKeyDown = (e: KeyboardEvent) => {
        if (e.key === 'Escape') setMobileMenuOpen(false)
      }
      window.addEventListener('keydown', handleKeyDown)
      return () => {
        document.body.style.overflow = ''
        window.removeEventListener('keydown', handleKeyDown)
      }
    } else {
      document.body.style.overflow = ''
    }
  }, [mobileMenuOpen])

  const lastCartSyncRef = useRef(0)

  const triggerAccountSync = (minGapMs = 5_000) => {
    const now = Date.now()
    if (now - lastCartSyncRef.current < minGapMs) return
    lastCartSyncRef.current = now
    pullCartFromSupabase()
    pullFavoritesFromAccount()
  }

  useEffect(() => {
    supabase.auth.getSession().then(({ data }: any) => {
      const uid = data.session?.user?.id ?? null
      setUser(data.session?.user ?? null)
      setCartUserId(uid)
      setFavoritesUserId(uid)
      if (data.session?.user) {
        triggerAccountSync(5_000)
      }
    })
    const { data: { subscription } } = supabase.auth.onAuthStateChange((event: any, session: any) => {
      const uid = session?.user?.id ?? null
      setUser(session?.user ?? null)
      setCartUserId(uid)
      setFavoritesUserId(uid)
      if (event === 'INITIAL_SESSION') return
      if (session?.user) {
        triggerAccountSync(event === 'SIGNED_IN' ? 5_000 : 30_000)
      }
    })
    return () => subscription.unsubscribe()
  }, [supabase])

  // Cihazlar arası sepet ve favori senkronizasyonu: sekme tekrar açıldığında/odaklandığında en fazla 3 dk'da bir hesaptan çek
  useEffect(() => {
    if (!user) return
    const syncOnActive = () => {
      if (document.hidden) return
      triggerAccountSync(180_000)
    }
    window.addEventListener('focus', syncOnActive)
    document.addEventListener('visibilitychange', syncOnActive)
    return () => {
      window.removeEventListener('focus', syncOnActive)
      document.removeEventListener('visibilitychange', syncOnActive)
    }
  }, [user])

  const [isVisible, setIsVisible] = useState(true)
  const lastScrollY = useRef(0)
  const [isScrolled, setIsScrolled] = useState(false)
  const [announcementCoupon, setAnnouncementCoupon] = useState<{ kod: string; miktar: string } | null>(null)

  useEffect(() => {
    const CACHE_KEY = 'sescim_announcement_coupon_v1'
    const CACHE_TTL_MS = 10 * 60 * 1000
    try {
      const raw = sessionStorage.getItem(CACHE_KEY)
      if (raw) {
        const parsed = JSON.parse(raw)
        if (parsed && typeof parsed.ts === 'number' && Date.now() - parsed.ts < CACHE_TTL_MS) {
          setAnnouncementCoupon(parsed.data ?? null)
          return
        }
      }
    } catch {}

    const supabase = createClient()
    supabase
      .from('kuponlar')
      .select('kod, indirim_tipi, indirim_miktari')
      .eq('aktif', true)
      .or('ozel_mi.is.null,ozel_mi.eq.false')
      .order('created_at', { ascending: false })
      .limit(1)
      .then(({ data }: any) => {
        let nextCoupon: { kod: string; miktar: string } | null = null
        if (data && data.length > 0) {
          const k = data[0]
          nextCoupon = {
            kod: k.kod,
            miktar: k.indirim_tipi === 'yuzde' ? `%${k.indirim_miktari}` : `${k.indirim_miktari} ₺`
          }
        }
        setAnnouncementCoupon(nextCoupon)
        try {
          sessionStorage.setItem(CACHE_KEY, JSON.stringify({ ts: Date.now(), data: nextCoupon }))
        } catch {}
      })
      .catch(() => {})
  }, [])

  // Aşağı kaydırırken navbar'ı kayarak gizle, yukarı kaydırırken veya en tepede anında getir
  useEffect(() => {
    let ticking = false
    let anchorY = window.scrollY || document.documentElement.scrollTop || 0
    let lastDir: 'up' | 'down' | null = null

    const handleScroll = () => {
      if (ticking) return
      ticking = true

      window.requestAnimationFrame(() => {
        const currentScrollY = Math.max(0, window.scrollY || document.documentElement.scrollTop || 0)
        setIsScrolled(currentScrollY > 20)

        // Mobil çekmece açıkken gizleme
        if (mobileMenuOpen) {
          setIsVisible(true)
          lastScrollY.current = currentScrollY
          anchorY = currentScrollY
          lastDir = null
          ticking = false
          return
        }

        // Sayfa başında (ilk 80px) daima göster
        if (currentScrollY <= 80) {
          setIsVisible(true)
          lastScrollY.current = currentScrollY
          anchorY = currentScrollY
          lastDir = null
          ticking = false
          return
        }

        const stepDelta = currentScrollY - lastScrollY.current
        if (stepDelta !== 0) {
          const currentDir: 'up' | 'down' = stepDelta > 0 ? 'down' : 'up'
          // Yön değiştiğinde mesafe ölçümünü bu noktadan yeniden başlat
          if (lastDir !== currentDir) {
            anchorY = lastScrollY.current
            lastDir = currentDir
          }

          const accumulated = currentScrollY - anchorY

          // Aşağı kaydırırken (en az 12px net aşağı hareket ve 120px geçildiyse) gizle
          if (currentDir === 'down' && accumulated >= 12 && currentScrollY > 120) {
            setIsVisible(false)
            anchorY = currentScrollY
          }
          // Yukarı kaydırırken (yavaş veya hızlı, toplamda 8px net yukarı hareket olunca) hemen aç
          else if (currentDir === 'up' && accumulated <= -8) {
            setIsVisible(true)
            anchorY = currentScrollY
          }
        }

        lastScrollY.current = currentScrollY
        ticking = false
      })
    }

    window.addEventListener('scroll', handleScroll, { passive: true })
    return () => window.removeEventListener('scroll', handleScroll)
  }, [mobileMenuOpen])

  return (
    <header className={`${newYearActive ? 'bg-gradient-to-b from-[#f5f9ff] via-white to-white border-amber-300/50' : 'bg-white border-slate-200'} border-b w-full z-50 sticky top-0 transition-transform duration-300 ease-in-out will-change-transform ${
      isVisible ? 'translate-y-0' : '-translate-y-full'
    } ${isScrolled ? 'shadow-lg' : ''}`}>
      {/* Top announcement bar */}
      <div className={`${newYearActive ? 'bg-gradient-to-r from-[#1a0d14] via-[#121e33] to-[#0d221c] border-amber-400/25' : 'bg-slate-900 border-slate-800'} text-slate-200 text-[11px] sm:text-xs py-1.5 px-4 border-b`}>
        <div className="max-w-7xl mx-auto flex justify-between items-center">
          <div className="flex items-center gap-2 overflow-hidden">
            <span className={`${newYearActive ? 'bg-gradient-to-r from-brand-red to-amber-600 ring-1 ring-amber-300/40' : 'bg-brand-red'} text-white text-[9px] font-display font-black uppercase px-2 py-0.5 rounded tracking-wider shrink-0`}>
              {newYearActive ? 'YILBAŞI' : 'FIRSAT'}
            </span>
            <Link href="/kampanyalar" className="truncate hover:text-amber-300 transition-colors font-medium">
              {announcementCoupon ? (
                <>
                  🎉 İlk Siparişinize Özel <span className="font-mono font-bold text-amber-300">{announcementCoupon.kod}</span> Koduyla {announcementCoupon.miktar} İndirim! | ₺1.999 Üzeri Kargo Bedava
                </>
              ) : (
                <>
                  🎉 Güncel Kampanyalar &amp; İndirim Kuponlarını Keşfedin! | ₺1.999 Üzeri Kargo Bedava
                </>
              )}
            </Link>
          </div>
          <a 
            href="tel:+908503053870" 
            aria-label="Müşteri Hizmetleri Telefon: 0850 305 38 70"
            className="flex items-center gap-1.5 font-semibold text-slate-300 hover:text-white transition-colors shrink-0 ml-4"
          >
            <Phone size={12} className="text-brand-red" />
            <span className="hidden sm:inline">0850 305 38 70</span>
          </a>
        </div>
      </div>

      {/* Main Navbar */}
      <div className="relative overflow-x-clip">
        {newYearActive && <NewYearHeaderFrostCorners />}
        <div className="max-w-7xl mx-auto px-4 py-4 md:py-5 flex items-center justify-between gap-4 md:gap-8 relative">
        
        {/* Mobile Menu Button & Logo */}
        <div className="flex items-center gap-4">
          <button 
            className="md:hidden text-slate-700" 
            onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
            aria-label="Menüyü aç"
          >
            {mobileMenuOpen ? <X size={24} /> : <Menu size={24} />}
          </button>

          <Link href="/" className="shrink-0 relative inline-flex items-center">
            {newYearActive && <NewYearSantaHat />}
            <Image 
              src="/logo.png" 
              alt="sescim.com" 
              width={140} 
              height={45} 
              className="object-contain h-8 md:h-10 w-auto" 
              priority
            />
          </Link>
        </div>

        {/* Search Bar - Desktop */}
        <div className="flex-1 max-w-3xl hidden md:flex items-center lg:mx-8">
          <div className="w-full">
            <ProductSearch fullPage />
          </div>
        </div>

        {/* Right Actions */}
        <div className="flex items-center gap-4 md:gap-6 shrink-0">
          <Link href={user ? '/hesabim' : '/uye'} className="hidden lg:flex items-center gap-2 text-slate-700 hover:text-brand-red transition-colors group">
            <div className="p-2 bg-slate-100 rounded-full group-hover:bg-brand-red/10 group-hover:text-brand-red transition-colors">
              <User size={20} />
            </div>
            <div className="flex flex-col">
              <span className="text-[10px] text-slate-500 font-medium leading-tight">Hoş Geldiniz</span>
              <span className="text-sm font-semibold leading-tight">{user ? 'Hesabım' : 'Giriş Yap'}</span>
            </div>
          </Link>
          
          <Link href="/favoriler" className="hidden lg:flex flex-col items-center gap-1 text-slate-700 hover:text-brand-red transition-colors group">
            <div className="p-2 group-hover:bg-brand-red/10 rounded-full transition-colors relative">
              <Heart size={20} />
              {mounted && favCount > 0 && (
                <span className="absolute top-0 right-0 w-4 h-4 bg-brand-red text-white text-[9px] font-bold flex items-center justify-center rounded-full">
                  {favCount > 9 ? '9+' : favCount}
                </span>
              )}
            </div>
            <span className="text-[10px] font-semibold -mt-1">Favoriler</span>
          </Link>

          <CartIcon />
        </div>
        </div>
      </div>

      {/* Mobil Kalıcı Arama Çubuğu */}
      <div className="md:hidden px-4 pb-3 pt-0.5 bg-white border-b border-slate-100">
        <ProductSearch fullPage />
      </div>

      {/* Mobil Kayar Menü Çekmecesi (Native Drill-Down + 3 Sekmeli Gelişmiş Drawer) */}
      <MobileDrawer
        isOpen={mobileMenuOpen}
        onClose={() => setMobileMenuOpen(false)}
        user={user}
        announcementCoupon={announcementCoupon}
      />

      {/* Bottom Navbar (Categories) - Desktop */}
      <div className={`border-t ${newYearActive ? 'border-amber-200/70 bg-gradient-to-r from-white via-[#fffdf8] to-white' : 'border-slate-200 bg-white'} hidden md:block shadow-sm relative z-40`}>
        <div className="max-w-7xl mx-auto px-4">
          <div className="flex items-center justify-between">
            {/* Left: Mega Menu Trigger & Keşfet Button */}
            <div className="flex items-center">
              <div className="relative group">
                <Link href="/urunler" className="relative flex items-center gap-2 bg-brand-red text-white px-5 py-3.5 font-semibold hover:bg-brand-red/90 transition-colors">
                  {newYearActive && <NewYearSnowCap />}
                  <Menu size={20} />
                  <span>Tüm Kategoriler</span>
                </Link>

                {/* Mega Menu Dropdown */}
              <div className="absolute top-full left-0 w-[800px] lg:w-[950px] bg-white shadow-2xl shadow-slate-900/10 border border-slate-200 z-50 flex rounded-b-xl rounded-tr-xl overflow-hidden min-h-[450px] opacity-0 invisible group-hover:opacity-100 group-hover:visible transition-all duration-300 origin-top-left transform translate-y-2 group-hover:translate-y-0">
                {/* Left Sidebar - Main Categories */}
                <div className="w-1/3 bg-slate-50/80 border-r border-slate-200 flex flex-col py-3">
                  {NEW_KATEGORI_HIYERARSI.map((kat) => {
                    const isActive = (activeMegaCategory || NEW_KATEGORI_HIYERARSI[0]?.slug) === kat.slug
                    const Icon = categoryIcons[kat.name] || ChevronRight
                    return (
                      <Link
                        key={kat.slug}
                        href={`/urunler/${kat.slug}`}
                        className={`group/cat px-6 py-3.5 font-semibold text-[13px] transition-all duration-200 flex items-center justify-between ${
                          isActive
                            ? 'bg-white text-brand-red shadow-[inset_4px_0_0_0_#e11d48]'
                            : 'text-slate-600 hover:text-brand-red hover:bg-slate-100/50'
                        }`}
                        onMouseEnter={() => setActiveMegaCategory(kat.slug)}
                      >
                        <div className="flex items-center gap-3">
                          <Icon size={18} className={`transition-transform duration-300 ${
                            isActive ? 'text-brand-red scale-110' : 'text-slate-400 group-hover/cat:text-brand-red group-hover/cat:scale-110'
                          }`} />
                          {kat.name}
                        </div>
                        <ChevronRight size={16} className={`transition-all duration-300 ${
                          isActive ? 'text-brand-red translate-x-1' : 'text-slate-300 opacity-0 -translate-x-2 group-hover/cat:opacity-100 group-hover/cat:translate-x-0'
                        }`} />
                      </Link>
                    )
                  })}
                </div>

                {/* Right Content - Subcategories */}
                <div className="w-2/3 p-8 bg-white">
                  {NEW_KATEGORI_HIYERARSI.map((kat) => (
                    (activeMegaCategory || NEW_KATEGORI_HIYERARSI[0]?.slug) === kat.slug && (
                      <div key={kat.slug} className="grid grid-cols-2 lg:grid-cols-3 gap-x-6 gap-y-8">
                        {kat.children?.map((sub) => (
                          <div key={sub.slug} className="flex flex-col gap-3 group/sub">
                            <Link 
                              href={`/urunler/${kat.slug}/${sub.slug}`}
                              className="font-bold text-slate-800 text-sm hover:text-brand-red border-b border-slate-100 pb-2 flex items-center gap-2 transition-colors"
                            >
                              <span className="w-1.5 h-1.5 rounded-full bg-slate-300 group-hover/sub:bg-brand-red transition-colors" />
                              {sub.name}
                            </Link>
                            <ul className="flex flex-col gap-2.5 mt-1">
                              {sub.children?.map((detay) => (
                                <li key={detay.slug}>
                                  <Link
                                    href={`/urunler/${kat.slug}/${sub.slug}/${detay.slug}`}
                                    className="group/item flex items-center gap-2 text-[13px] text-slate-500 hover:text-brand-red transition-all duration-300"
                                  >
                                    <ChevronRight size={12} className="text-slate-300 opacity-0 -translate-x-2 group-hover/item:opacity-100 group-hover/item:translate-x-0 transition-all duration-300" />
                                    <span className="group-hover/item:translate-x-1 transition-transform duration-300">
                                      {detay.name}
                                    </span>
                                  </Link>
                                </li>
                              ))}
                            </ul>
                          </div>
                        ))}
                      </div>
                    )
                  ))}
                </div>
              </div>
            </div>

            {/* Ayrı Keşfet Sayfası Butonu (Masaüstü Kullanıcı Kolaylığı) */}
            <Link
              href="/urunler"
              className="flex items-center gap-2 px-4 py-3.5 font-display font-bold uppercase tracking-wider text-xs lg:text-sm text-slate-800 hover:text-brand-red hover:bg-slate-50 transition-all duration-200 border-r border-slate-200 group/kesfet ml-1"
              title="Tüm Ürün Kataloğunu ve İlham Veren Setleri Keşfedin"
            >
              <div className="w-7 h-7 rounded-lg bg-red-50 text-brand-red flex items-center justify-center group-hover/kesfet:bg-brand-red group-hover/kesfet:text-white transition-all shadow-xs">
                <Compass size={16} className="group-hover/kesfet:rotate-45 transition-transform duration-300" />
              </div>
              <span>Keşfet</span>
            </Link>
          </div>

            {/* Right: Static Links */}
            <div className="flex items-center gap-6 lg:gap-8">
              <Link href="/firsatlar" className="flex items-center gap-2 font-semibold text-[13px] lg:text-[14px] text-slate-700 hover:text-brand-red transition-all duration-200 group/link">
                <Sparkles size={16} className="text-amber-500 group-hover/link:animate-pulse" />
                Sescim Haftası
              </Link>
              <Link href="/kampanyalar" className={`flex items-center gap-2 font-semibold text-[13px] lg:text-[14px] transition-all duration-200 group/link ${newYearActive ? 'text-brand-red bg-gradient-to-r from-red-50 to-amber-50 border border-amber-200/80 px-3 py-1 rounded-full hover:border-brand-red/50 shadow-2xs' : 'text-slate-700 hover:text-brand-red'}`}>
                <Gift size={16} className="text-brand-red group-hover/link:-translate-y-0.5 transition-transform" />
                {newYearActive ? 'Yılbaşı Kampanyaları' : 'Kampanyalar'}
              </Link>
              <Link href="/yeni-gelenler" className="flex items-center gap-2 font-semibold text-[13px] lg:text-[14px] text-slate-700 hover:text-brand-red transition-all duration-200 group/link">
                <Zap size={16} className="text-blue-500 group-hover/link:rotate-12 transition-transform" />
                Yeni Gelenler
              </Link>
              <Link href="/outlet" className="flex items-center gap-2 font-semibold text-[13px] lg:text-[14px] text-slate-700 hover:text-brand-red transition-all duration-200 group/link">
                <Tag size={16} className="text-green-500 group-hover/link:scale-110 transition-transform" />
                Outlet
              </Link>
              <Link href="/iletisim" className="flex items-center gap-2 font-semibold text-[13px] lg:text-[14px] text-slate-700 hover:text-brand-red transition-all duration-200 group/link">
                <Phone size={16} className="text-slate-400 group-hover/link:text-brand-red transition-colors" />
                İletişim
              </Link>
            </div>
          </div>
        </div>
      </div>

      {/* Yılbaşı Teması: Navbar alt kenarında ince parıldayan ışık zinciri (hem mobilde hem masaüstünde) */}
      {newYearActive && <NewYearFairyLights />}
    </header>
  )
}
