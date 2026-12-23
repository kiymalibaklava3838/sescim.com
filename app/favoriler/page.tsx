'use client'

import { Suspense, useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { useSearchParams } from 'next/navigation'
import SafeProductImage from '@/components/SafeProductImage'
import {
  Heart,
  ShoppingCart,
  Trash2,
  ArrowRight,
  Check,
  MessageSquareText,
  SlidersHorizontal,
  Share2,
  Loader2,
  Tag,
  MessageCircle,
} from 'lucide-react'
import {
  addManyFavorites,
  clearFavorites,
  getFavorites,
  hydrateLocalFavorites,
  toggleFavorite,
  type SavedProduct,
} from '@/lib/product-lists'
import { formatFiyat, dovizToTL, DEFAULT_KUR, type KurData } from '@/lib/kur'
import { getKurClient } from '@/lib/kur-client'
import { addManyToCart, addToCart } from '@/lib/cart'
import { resolveStock } from '@/lib/product-stock'
import { isQuoteOnlyProduct } from '@/lib/distributor-rules'
import { createClient } from '@/lib/supabase'

type FilterMode = 'tumu' | 'stokta' | 'indirimli'
type SortMode = 'default' | 'price_asc' | 'price_desc'

function FavorilerContent() {
  const searchParams = useSearchParams()
  const sharedIdsParam = searchParams.get('ids')
  const isSharedView = !!sharedIdsParam && sharedIdsParam.trim().length > 0

  const [items, setItems] = useState<SavedProduct[]>([])
  const [kur, setKur] = useState<KurData>(DEFAULT_KUR)
  const [loading, setLoading] = useState(true)
  const [isLoggedIn, setIsLoggedIn] = useState(false)
  const [addedMap, setAddedMap] = useState<Record<string, boolean>>({})
  const [filterMode, setFilterMode] = useState<FilterMode>('tumu')
  const [sortMode, setSortMode] = useState<SortMode>('default')
  const [copiedLink, setCopiedLink] = useState(false)
  const [notice, setNotice] = useState('')

  useEffect(() => {
    let active = true
    const supabase = createClient()
    getKurClient().then((k) => active && setKur(k)).catch(() => {})

    supabase.auth.getSession().then(({ data }: any) => {
      if (active) setIsLoggedIn(!!data.session?.user)
    })

    const load = async () => {
      setLoading(true)
      try {
        if (isSharedView) {
          const res = await fetch(
            `/api/favoriler?ids=${encodeURIComponent(sharedIdsParam || '')}`,
            { cache: 'no-store' }
          )
          const json = await res.json().catch(() => ({}))
          if (active) setItems(Array.isArray(json.items) ? json.items : [])
        } else {
          // Önce yerel listeyi anında göster, ardından canlı fiyat/indirim/stok/distribütör kuralı ile yenile
          const local = getFavorites()
          if (active && local.length > 0) setItems(local)
          const hydrated = await hydrateLocalFavorites()
          if (active) setItems(hydrated)
        }
      } finally {
        if (active) setLoading(false)
      }
    }

    load()

    const onUpdate = () => {
      if (!isSharedView && active) {
        setItems(getFavorites())
      }
    }
    window.addEventListener('product-lists-updated', onUpdate)
    return () => {
      active = false
      window.removeEventListener('product-lists-updated', onUpdate)
    }
  }, [isSharedView, sharedIdsParam])

  const getProductPrices = (item: SavedProduct) => {
    const isQuote = isQuoteOnlyProduct({
      marka: item.marka,
      ad: item.ad,
      fiyat_sorunuz: item.fiyat_sorunuz,
      fiyat_acik: item.fiyat_acik,
    })
    if (isQuote) {
      return { isQuote: true, normalTL: null, discountTL: null, hasDiscount: false, effectiveTL: null, discountPct: 0 }
    }

    // API'den canlı gelen öğelerde fiyatlar zaten TL'dir (`is_live_tl: true`)
    const pb = item.is_live_tl ? 'TRY' : item.para_birimi || 'TRY'
    const normalTL = item.fiyat ? dovizToTL(item.fiyat, pb, kur) : null
    const discountTL = item.indirimli_fiyat ? dovizToTL(item.indirimli_fiyat, pb, kur) : null
    const hasDiscount = !!(
      normalTL &&
      discountTL &&
      discountTL > 0 &&
      discountTL < normalTL
    )
    const effectiveTL = hasDiscount ? discountTL : normalTL
    const discountPct =
      hasDiscount && normalTL && discountTL
        ? Math.round(((normalTL - discountTL) / normalTL) * 100)
        : 0

    return { isQuote: false, normalTL, discountTL, hasDiscount, effectiveTL, discountPct }
  }

  const getProductStock = (item: SavedProduct) => {
    const info = resolveStock({
      stok_durumu: item.stok_durumu,
      stok_adedi: item.stok_adedi,
      kritik_stok: item.kritik_stok,
    })
    return {
      ...info,
      canOrder: typeof item.can_order === 'boolean' ? item.can_order : info.canOrder,
    }
  }

  const handleAddToCart = (item: SavedProduct) => {
    const prices = getProductPrices(item)
    const stock = getProductStock(item)
    if (prices.isQuote || !stock.canOrder || !prices.normalTL) return

    const res = addToCart({
      id: item.id,
      slug: item.slug,
      ad: item.ad,
      kategori: item.kategori,
      fotograf: item.fotograf || item.fotograflar?.[0] || '',
      fiyat: prices.normalTL,
      fiyat_doviz: item.fiyat_doviz ?? prices.normalTL,
      para_birimi: item.orijinal_para_birimi || item.para_birimi || 'TRY',
      indirimli_fiyat: prices.hasDiscount ? prices.discountTL : null,
      indirimli_fiyat_doviz: prices.hasDiscount ? item.indirimli_fiyat || null : null,
      indirimli_fiyat_pb: prices.hasDiscount ? 'TRY' : null,
      stok_adedi: stock.adet,
      marka: item.marka,
      fiyat_sorunuz: prices.isQuote,
      fiyat_acik: item.fiyat_acik,
    })

    if (res.ok) {
      setAddedMap((prev) => ({ ...prev, [item.id]: true }))
      setTimeout(() => setAddedMap((prev) => ({ ...prev, [item.id]: false })), 2000)
    }
  }

  const handleAddAllInStockToCart = () => {
    const candidates = items
      .map((item) => {
        const prices = getProductPrices(item)
        const stock = getProductStock(item)
        if (prices.isQuote || item.has_variants || !stock.canOrder || !prices.normalTL) return null
        return {
          id: item.id,
          slug: item.slug,
          ad: item.ad,
          kategori: item.kategori,
          fotograf: item.fotograf || item.fotograflar?.[0] || '',
          fiyat: prices.normalTL,
          fiyat_doviz: item.fiyat_doviz ?? prices.normalTL,
          para_birimi: item.orijinal_para_birimi || item.para_birimi || 'TRY',
          indirimli_fiyat: prices.hasDiscount ? prices.discountTL : null,
          indirimli_fiyat_doviz: prices.hasDiscount ? item.indirimli_fiyat || null : null,
          indirimli_fiyat_pb: prices.hasDiscount ? 'TRY' : null,
          stok_adedi: stock.adet,
          marka: item.marka,
          fiyat_sorunuz: prices.isQuote,
          fiyat_acik: item.fiyat_acik,
          adet: 1,
        }
      })
      .filter(Boolean) as any[]

    if (candidates.length === 0) {
      setNotice('Toplu eklenebilir stokta ürün bulunmuyor.')
      setTimeout(() => setNotice(''), 3000)
      return
    }
    const addedCount = addManyToCart(candidates)
    setNotice(
      addedCount > 0
        ? `${addedCount} ürün sepetinize eklendi!`
        : 'Bu ürünler zaten maksimum stok adediyle sepetinizde.'
    )
    setTimeout(() => setNotice(''), 3500)
  }

  const getShareUrl = () => {
    if (typeof window === 'undefined') return ''
    const ids = items.map((x) => x.id).slice(0, 60).join(',')
    return `${window.location.origin}/favoriler?ids=${encodeURIComponent(ids)}`
  }

  const handleCopyShareLink = () => {
    const url = getShareUrl()
    if (!url) return
    navigator.clipboard.writeText(url).catch(() => {})
    setCopiedLink(true)
    setTimeout(() => setCopiedLink(false), 2500)
  }

  const handleSaveSharedToMine = () => {
    const count = addManyFavorites(items)
    setNotice(
      count > 0
        ? `${count} ürün kendi favorilerinize eklendi!`
        : 'Bu ürünlerin tamamı zaten favorilerinizde.'
    )
    setTimeout(() => setNotice(''), 3500)
  }

  const visibleItems = useMemo(() => {
    let list = items.filter((item) => {
      if (filterMode === 'stokta') return getProductStock(item).canOrder
      if (filterMode === 'indirimli') return getProductPrices(item).hasDiscount
      return true
    })

    if (sortMode === 'price_asc') {
      list = [...list].sort((a, b) => {
        const pa = getProductPrices(a).effectiveTL ?? Number.MAX_SAFE_INTEGER
        const pb = getProductPrices(b).effectiveTL ?? Number.MAX_SAFE_INTEGER
        return pa - pb
      })
    } else if (sortMode === 'price_desc') {
      list = [...list].sort((a, b) => {
        const pa = getProductPrices(a).effectiveTL ?? -1
        const pb = getProductPrices(b).effectiveTL ?? -1
        return pb - pa
      })
    }

    return list
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [items, filterMode, sortMode, kur])

  const inStockCount = items.filter((x) => getProductStock(x).canOrder).length
  const discountedCount = items.filter((x) => getProductPrices(x).hasDiscount).length
  const bulkAddableCount = items.filter((x) => {
    const p = getProductPrices(x)
    const s = getProductStock(x)
    return !p.isQuote && !x.has_variants && s.canOrder && !!p.normalTL
  }).length

  return (
    <div className="min-h-screen bg-slate-50 py-10 sm:py-12">
      <div className="max-w-7xl mx-auto px-4 sm:px-6">
        {/* Başlık */}
        <div className="flex flex-col items-center justify-center mb-8 text-center">
          <div className="w-14 h-14 bg-red-50 text-brand-red rounded-2xl flex items-center justify-center mb-4 border border-red-100">
            <Heart size={28} className="fill-brand-red" />
          </div>
          <h1 className="font-display font-black text-3xl sm:text-4xl uppercase tracking-tight text-slate-900">
            {isSharedView ? `Paylaşılan Favori Listesi (${items.length})` : `Favorilerim (${items.length})`}
          </h1>
          <p className="text-slate-500 font-body text-sm mt-2 max-w-lg">
            {isSharedView
              ? 'Sizinle paylaşılan bu listedeki tüm ürünlerin canlı fiyat ve stok durumları aşağıdadır.'
              : 'Beğendiğiniz ürünlerin canlı fiyatlarını ve stok durumlarını takip edin; tek tıkla sepete ekleyin veya listenizi paylaşın.'}
          </p>

          {/* Giriş yapmamış kullanıcı için sade hatırlatma */}
          {!isSharedView && !isLoggedIn && items.length > 0 && (
            <div className="mt-4">
              <Link
                href="/uye"
                className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-50 border border-amber-200 text-amber-800 hover:bg-amber-100 text-xs font-semibold transition-colors"
              >
                Favorilerinize tüm cihazlarınızdan erişmek için <strong>Giriş Yapın</strong>
              </Link>
            </div>
          )}
        </div>

        {/* Paylaşılan Liste Üst Bandı */}
        {isSharedView && items.length > 0 && (
          <div className="mb-6 bg-white border border-amber-200 rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-xs">
            <div className="text-xs sm:text-sm text-slate-700">
              Bu listeyi beğendiyseniz tek tıkla kendi favorilerinize kaydedebilir veya stoktakileri sepetinize ekleyebilirsiniz.
            </div>
            <div className="flex flex-wrap gap-2 shrink-0">
              <button
                type="button"
                onClick={handleSaveSharedToMine}
                className="px-4 py-2 rounded-xl bg-brand-red hover:bg-red-700 text-white text-xs font-display font-bold uppercase tracking-wider"
              >
                Favorilerime Kaydet
              </button>
              <Link
                href="/favoriler"
                className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-display font-bold uppercase tracking-wider"
              >
                Kendi Listem
              </Link>
            </div>
          </div>
        )}

        {notice && (
          <div className="mb-6 p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs sm:text-sm font-semibold text-center">
            {notice}
          </div>
        )}

        {loading && items.length === 0 ? (
          <div className="py-20 flex flex-col items-center justify-center gap-3 text-slate-400">
            <Loader2 size={32} className="animate-spin text-brand-red" />
            <span className="text-xs font-display uppercase tracking-widest">
              Canlı fiyatlar ve stoklar getiriliyor...
            </span>
          </div>
        ) : items.length === 0 ? (
          <div className="text-center py-20 bg-white shadow-sm rounded-2xl border border-slate-200/80 max-w-xl mx-auto p-8">
            <Heart size={48} className="text-slate-300 mx-auto mb-4" />
            <h3 className="font-display font-bold text-lg text-slate-800 mb-2">
              Favori listeniz henüz boş
            </h3>
            <p className="font-body text-slate-500 mb-6 text-sm">
              Gözünüze çarpan ses ve müzik ekipmanlarını kalp simgesine tıklayarak buraya ekleyebilirsiniz.
            </p>
            <Link
              href="/urunler"
              className="inline-flex items-center gap-2 px-6 py-3 bg-brand-red text-white text-xs font-display font-bold uppercase tracking-wider rounded-xl hover:bg-red-700 transition-colors shadow-sm"
            >
              Ürünleri Keşfet <ArrowRight size={14} />
            </Link>
          </div>
        ) : (
          <>
            {/* Filtre, Sıralama & Toplu Aksiyon Çubuğu */}
            <div className="bg-white border border-slate-200/80 rounded-2xl p-4 mb-6 flex flex-col lg:flex-row lg:items-center justify-between gap-4 shadow-xs">
              <div className="flex flex-wrap items-center gap-2">
                {(
                  [
                    { key: 'tumu', label: `Tümü (${items.length})` },
                    { key: 'stokta', label: `Stokta (${inStockCount})` },
                    { key: 'indirimli', label: `İndirimde (${discountedCount})` },
                  ] as Array<{ key: FilterMode; label: string }>
                ).map((f) => (
                  <button
                    key={f.key}
                    type="button"
                    onClick={() => setFilterMode(f.key)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-display font-bold uppercase tracking-wider transition-all ${
                      filterMode === f.key
                        ? 'bg-slate-900 text-white shadow-xs'
                        : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                    }`}
                  >
                    {f.label}
                  </button>
                ))}

                <select
                  value={sortMode}
                  onChange={(e) => setSortMode(e.target.value as SortMode)}
                  className="bg-slate-50 border border-slate-200 rounded-lg px-3 py-1.5 text-xs font-display font-bold uppercase tracking-wider text-slate-700 focus:outline-none focus:border-brand-red"
                >
                  <option value="default">Varsayılan Sıra</option>
                  <option value="price_asc">Fiyat: Artan</option>
                  <option value="price_desc">Fiyat: Azalan</option>
                </select>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {bulkAddableCount > 0 && (
                  <button
                    type="button"
                    onClick={handleAddAllInStockToCart}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-brand-red hover:bg-red-700 text-white text-xs font-display font-bold uppercase tracking-wider shadow-xs"
                  >
                    <ShoppingCart size={13} />
                    <span>Stoktakileri Sepete Ekle ({bulkAddableCount})</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={handleCopyShareLink}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-display font-bold uppercase tracking-wider"
                >
                  {copiedLink ? (
                    <>
                      <Check size={13} className="text-emerald-600" /> Link Kopyalandı
                    </>
                  ) : (
                    <>
                      <Share2 size={13} /> Paylaş
                    </>
                  )}
                </button>

                <a
                  href={`https://wa.me/?text=${encodeURIComponent(
                    `Sescim.com'da beğendiğim ekipman listesi:\n${getShareUrl()}`
                  )}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  title="WhatsApp'ta Paylaş"
                  className="p-2 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-700 hover:bg-emerald-600 hover:text-white transition-colors"
                >
                  <MessageCircle size={15} />
                </a>

                {!isSharedView && (
                  <button
                    type="button"
                    onClick={() => {
                      if (confirm('Tüm favori ürünlerinizi temizlemek istediğinize emin misiniz?')) {
                        clearFavorites()
                        setItems([])
                      }
                    }}
                    className="inline-flex items-center gap-1 px-3 py-2 rounded-xl border border-slate-200 text-slate-500 hover:text-rose-600 hover:border-rose-200 hover:bg-rose-50 text-xs font-display font-bold uppercase tracking-wider"
                  >
                    <Trash2 size={13} /> Temizle
                  </button>
                )}
              </div>
            </div>

            {/* Ürün Kartları */}
            {visibleItems.length === 0 ? (
              <div className="bg-white border border-slate-200 rounded-2xl p-12 text-center text-slate-400 text-sm">
                Seçili filtreye uygun favori ürün bulunmuyor.
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-5">
                {visibleItems.map((x) => {
                  const img = x.fotograf || x.fotograflar?.[0]
                  const prices = getProductPrices(x)
                  const stock = getProductStock(x)
                  const isAdded = addedMap[x.id]

                  return (
                    <div
                      key={x.id}
                      className="bg-white rounded-2xl p-4 shadow-sm hover:shadow-md border border-slate-200/80 transition-all flex flex-col h-full group relative"
                    >
                      {/* Görsel + İndirim / Stok Rozeti */}
                      <Link
                        href={`/urun/${x.slug || x.id}`}
                        className="block relative aspect-square bg-slate-50 rounded-xl overflow-hidden mb-4 border border-slate-100"
                      >
                        {prices.hasDiscount && prices.discountPct > 0 && (
                          <span className="absolute top-2.5 left-2.5 z-10 inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-brand-red text-white text-[10px] font-display font-black uppercase tracking-wider shadow-xs">
                            <Tag size={10} /> %{prices.discountPct}
                          </span>
                        )}
                        <span
                          className={`absolute top-2.5 right-2.5 z-10 px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                            stock.isStokta
                              ? 'bg-emerald-50/95 text-emerald-700 border-emerald-200'
                              : stock.isSipariseGore
                                ? 'bg-amber-50/95 text-amber-700 border-amber-200'
                                : 'bg-rose-50/95 text-rose-700 border-rose-200'
                          }`}
                        >
                          {stock.isSipariseGore
                            ? 'Siparişe Göre'
                            : stock.isTukendi
                              ? 'Tükendi'
                              : stock.isKritik && stock.adet
                                ? `Son ${stock.adet}`
                                : 'Stokta'}
                        </span>
                        <SafeProductImage
                          src={img}
                          alt={x.ad}
                          fill
                          className="object-contain p-4 group-hover:scale-105 transition-transform duration-300"
                          sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 25vw"
                          placeholderIconSize={36}
                        />
                      </Link>

                      {/* Bilgi */}
                      <div className="flex-1 flex flex-col">
                        <div className="font-display text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-1">
                          {x.kategori}
                        </div>
                        <Link
                          href={`/urun/${x.slug || x.id}`}
                          className="font-display font-bold text-slate-900 text-sm line-clamp-2 group-hover:text-brand-red transition-colors mb-2"
                        >
                          {x.ad}
                        </Link>

                        {x.marka && (
                          <p className="text-[11px] text-slate-500 mb-3">
                            Marka: <span className="font-semibold text-slate-700">{x.marka}</span>
                          </p>
                        )}

                        {/* Canlı Fiyat */}
                        <div className="mt-auto mb-4">
                          {prices.isQuote ? (
                            <div>
                              <span className="inline-flex items-center gap-1 text-[11px] font-bold text-amber-800 bg-amber-50 px-2 py-0.5 rounded border border-amber-200 mb-1">
                                Distribütör Özel Teklifi
                              </span>
                              <div className="font-display font-black text-base text-slate-900">
                                FİYAT SORUNUZ
                              </div>
                            </div>
                          ) : prices.hasDiscount && prices.discountTL && prices.normalTL ? (
                            <div>
                              <div className="text-xs text-slate-400 line-through font-medium leading-none mb-0.5">
                                {formatFiyat(prices.normalTL, 'TRY')}
                              </div>
                              <div className="font-display font-black text-xl text-brand-red">
                                {formatFiyat(prices.discountTL, 'TRY')}
                              </div>
                            </div>
                          ) : prices.normalTL ? (
                            <div>
                              <span className="font-display font-black text-lg text-slate-900">
                                {formatFiyat(prices.normalTL, 'TRY')}
                              </span>
                            </div>
                          ) : (
                            <span className="text-xs text-slate-500 font-medium">
                              Fiyat bilgisi için inceleyin
                            </span>
                          )}
                        </div>

                        {/* Aksiyonlar */}
                        <div className="space-y-2 pt-3 border-t border-slate-100">
                          {prices.isQuote ? (
                            <Link
                              href={`/urun/${x.slug || x.id}`}
                              className="w-full py-2.5 px-3 rounded-xl text-xs font-display font-bold uppercase tracking-wider flex items-center justify-center gap-1.5 transition-all bg-amber-500 hover:bg-amber-600 text-slate-950 font-black shadow-sm"
                            >
                              <MessageSquareText size={14} /> Fiyat Teklifi Al
                            </Link>
                          ) : x.has_variants && stock.canOrder ? (
                            <Link
                              href={`/urun/${x.slug || x.id}`}
                              className="w-full py-2.5 px-3 rounded-xl text-xs font-display font-bold uppercase tracking-wider flex items-center justify-center gap-1.5 transition-all bg-slate-900 hover:bg-brand-red text-white shadow-sm"
                            >
                              <SlidersHorizontal size={13} /> Seçenek Seç
                            </Link>
                          ) : prices.normalTL && stock.canOrder ? (
                            <button
                              type="button"
                              onClick={() => handleAddToCart(x)}
                              className={`w-full py-2.5 px-3 rounded-xl text-xs font-display font-bold uppercase tracking-wider flex items-center justify-center gap-1.5 transition-all ${
                                isAdded
                                  ? 'bg-emerald-600 text-white'
                                  : 'bg-brand-red text-white hover:bg-red-700 shadow-sm'
                              }`}
                            >
                              {isAdded ? (
                                <>
                                  <Check size={14} /> Eklendi
                                </>
                              ) : (
                                <>
                                  <ShoppingCart size={14} /> Sepete Ekle
                                </>
                              )}
                            </button>
                          ) : (
                            <Link
                              href={`/urun/${x.slug || x.id}`}
                              className="block w-full py-2 px-3 rounded-xl text-xs font-display font-bold uppercase tracking-wider text-center text-slate-500 bg-slate-100 hover:bg-slate-200 transition-colors"
                            >
                              Tükendi • İncele
                            </Link>
                          )}

                          <div className="flex gap-2">
                            <Link
                              href={`/urun/${x.slug || x.id}`}
                              className="flex-1 text-center py-2 px-3 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-display font-semibold rounded-lg transition-colors"
                            >
                              İncele
                            </Link>
                            {!isSharedView && (
                              <button
                                type="button"
                                onClick={() => {
                                  toggleFavorite(x)
                                  setItems(getFavorites())
                                }}
                                className="py-2 px-3 border border-slate-200 text-slate-500 hover:text-brand-red hover:border-red-200 hover:bg-red-50 text-xs font-semibold rounded-lg transition-colors flex items-center justify-center"
                                title="Favorilerden Kaldır"
                              >
                                <Trash2 size={14} />
                              </button>
                            )}
                          </div>
                        </div>
                      </div>
                    </div>
                  )
                })}
              </div>
            )}
          </>
        )}
      </div>
    </div>
  )
}

export default function FavorilerPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-slate-50 flex items-center justify-center">
          <Loader2 size={32} className="animate-spin text-brand-red" />
        </div>
      }
    >
      <FavorilerContent />
    </Suspense>
  )
}
