'use client'

import { useCartStore } from '@/store/useCartStore'
import { getCart, removeFromCart, updateQty, getCartTotal, getCartItemKey, type CartItem } from '@/lib/cart'
import { X, Trash2, ShoppingBag, Plus, Minus, ArrowRight, Gift, Sparkles, Snowflake } from 'lucide-react'
import Link from 'next/link'
import Image from 'next/image'
import SafeProductImage from './SafeProductImage'
import { useEffect, useState } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { createPortal } from 'react-dom'
import CartCrossSell from './CartCrossSell'
import FreeShippingBar from './FreeShippingBar'
import { isNewYearThemeEnabled } from '@/lib/seasonal-theme'

export default function CartDrawer() {
  const { isDrawerOpen, toggleDrawer } = useCartStore()
  const newYearActive = isNewYearThemeEnabled()
  const [items, setItems] = useState<CartItem[]>([])
  const [mounted, setMounted] = useState(false)

  useEffect(() => {
    setMounted(true)
    setItems(getCart())
    const onUpd = () => setItems(getCart())
    window.addEventListener('cart-updated', onUpd)
    return () => window.removeEventListener('cart-updated', onUpd)
  }, [])

  // Mobil ve masaüstünde drawer açıkken arkaplan kaydırmasını kilitle & ESC tuşuyla kapat
  useEffect(() => {
    if (!mounted) return

    if (isDrawerOpen) {
      const originalOverflow = document.body.style.overflow
      document.body.style.overflow = 'hidden'

      const handleKeyDown = (e: KeyboardEvent) => {
        if (e.key === 'Escape') toggleDrawer()
      }
      window.addEventListener('keydown', handleKeyDown)

      return () => {
        document.body.style.overflow = originalOverflow
        window.removeEventListener('keydown', handleKeyDown)
      }
    }
  }, [isDrawerOpen, toggleDrawer, mounted])

  const subtotal = getCartTotal()

  if (!mounted) return null

  const drawerContent = (
    <AnimatePresence>
      {isDrawerOpen && (
        <>
          {/* Overlay / Backdrop */}
          <motion.div 
            key="cart-backdrop"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            className="fixed inset-0 bg-slate-950/70 backdrop-blur-sm z-[99998]"
            onClick={toggleDrawer}
            aria-hidden="true"
          />

          {/* Drawer Panel */}
          <motion.div 
            key="cart-panel"
            initial={{ x: '100%' }}
            animate={{ x: 0 }}
            exit={{ x: '100%' }}
            transition={{ type: 'spring', damping: 28, stiffness: 280 }}
            className="fixed inset-y-0 right-0 w-full sm:w-[440px] max-w-full h-[100dvh] max-h-[100dvh] bg-slate-50 z-[99999] shadow-2xl flex flex-col overflow-hidden gpu-accelerate"
            role="dialog"
            aria-modal="true"
            aria-label="Sepetim"
          >
            {/* Header */}
            <div className={`shrink-0 relative overflow-hidden flex items-center justify-between px-4 sm:px-6 py-3.5 sm:py-4 border-b ${
              newYearActive
                ? 'bg-gradient-to-r from-[#1a0d14] via-[#121e33] to-[#0d221c] border-amber-400/35 text-white'
                : 'bg-white border-slate-200'
            }`}>
              {newYearActive && (
                <Snowflake
                  size={56}
                  aria-hidden="true"
                  className="pointer-events-none select-none absolute -right-3 -top-3 text-sky-200/10 rotate-12"
                />
              )}
              <div className="flex items-center gap-2.5 relative z-10">
                <div className={`w-8 h-8 rounded-lg flex items-center justify-center ${
                  newYearActive
                    ? 'bg-amber-400/15 border border-amber-300/35 text-amber-300'
                    : 'bg-brand-red/10 text-brand-red'
                }`}>
                  {newYearActive ? <Gift size={17} /> : <ShoppingBag size={18} />}
                </div>
                <div className="flex items-center gap-2">
                  <span className={`font-display font-black text-base sm:text-lg uppercase tracking-wide ${
                    newYearActive ? 'text-white' : 'text-slate-800'
                  }`}>Sepetim</span>
                  <span className={`text-white text-[10px] font-bold px-2 py-0.5 rounded-full ${
                    newYearActive
                      ? 'bg-gradient-to-r from-brand-red to-amber-600 ring-1 ring-amber-300/40'
                      : 'bg-brand-red'
                  }`}>
                    {items.reduce((acc, item) => acc + item.adet, 0)} Ürün
                  </span>
                </div>
              </div>
              <button 
                onClick={toggleDrawer}
                className={`p-1.5 rounded-lg transition-colors relative z-10 ${
                  newYearActive
                    ? 'text-slate-300 hover:text-white hover:bg-white/10'
                    : 'text-slate-400 hover:text-slate-700 hover:bg-slate-100'
                }`}
                aria-label="Sepeti Kapat"
              >
                <X size={22} />
              </button>
            </div>

            {/* Yılbaşı Zarif Bilgi Şeridi (Sadece görsel) */}
            {newYearActive && (
              <div className="shrink-0 bg-gradient-to-r from-amber-50/90 via-red-50/45 to-emerald-50/60 border-b border-amber-200/70 px-4 sm:px-6 py-2 flex items-center justify-center gap-1.5 text-[11px] font-medium text-slate-700">
                <Sparkles size={13} className="text-amber-500 shrink-0" />
                <span>Mutlu Yıllar! Tüm siparişleriniz özenli paketleme ile hızlı kargoda.</span>
              </div>
            )}

            {/* Scrollable Content */}
            <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-4 sm:p-5 space-y-4">
              {items.length === 0 ? (
                <div className="flex flex-col items-center justify-center h-full text-slate-400 py-16 space-y-4">
                  <div className={`w-16 h-16 rounded-full flex items-center justify-center ${
                    newYearActive
                      ? 'bg-gradient-to-br from-red-50 via-amber-50 to-sky-50 border border-amber-200/80 shadow-xs'
                      : 'bg-slate-100'
                  }`}>
                    {newYearActive ? (
                      <Gift size={30} className="text-brand-red/75" />
                    ) : (
                      <ShoppingBag size={32} className="opacity-40 text-slate-500" />
                    )}
                  </div>
                  <div className="text-center px-4">
                    <p className="font-display font-bold text-slate-700 text-base">Sepetiniz şu an boş</p>
                    <p className="font-body text-xs text-slate-400 mt-1">
                      {newYearActive
                        ? 'Yeni yıl fırsatlarını ve ilham veren setleri keşfetmeye başlayın.'
                        : 'İlham veren setleri ve ürünleri keşfetmeye başlayın.'}
                    </p>
                  </div>
                  <button 
                    onClick={toggleDrawer}
                    className="mt-2 btn-primary text-xs py-2.5 px-6 rounded-xl font-display font-bold uppercase tracking-wider shadow-sm"
                  >
                    Alışverişe Başla
                  </button>
                </div>
              ) : (
                <div className="space-y-3">
                  {items.map((item) => {
                    const itemKey = getCartItemKey(item)
                    const priceDiff = Number(item.varyant_fiyat_farki) || 0
                    const unitBase = item.indirimli_fiyat ? item.indirimli_fiyat : item.fiyat
                    const unitFinal = unitBase + priceDiff
                    const unitOrig = item.fiyat + priceDiff
                    const atMaxStock =
                      typeof item.stok_adedi === 'number' &&
                      item.stok_adedi > 0 &&
                      item.adet >= item.stok_adedi
                    return (
                    <div key={itemKey} className="flex gap-3 bg-white p-3 sm:p-3.5 rounded-xl border border-slate-200/80 shadow-xs hover:border-slate-300 transition-colors">
                      <Link
                        href={`/urun/${item.slug || item.id}`}
                        onClick={toggleDrawer}
                        className="w-16 h-16 sm:w-20 sm:h-20 bg-slate-50 rounded-lg flex-shrink-0 relative border border-slate-100 overflow-hidden"
                      >
                        <SafeProductImage
                          src={item.fotograf}
                          alt={item.ad}
                          fill
                          sizes="80px"
                          unoptimized={true}
                          loading="eager"
                          placeholderIconSize={20}
                          className="object-contain p-1.5"
                        />
                      </Link>
                      <div className="flex-1 min-w-0 flex flex-col justify-between">
                        <div>
                          <Link
                            href={`/urun/${item.slug || item.id}`}
                            onClick={toggleDrawer}
                            className="block font-display font-bold text-xs sm:text-sm text-slate-800 hover:text-brand-red line-clamp-2 leading-snug transition-colors"
                          >
                            {item.ad}
                          </Link>
                          {item.varyant_etiket && (
                            <div className="mt-1 inline-flex items-center px-2 py-0.5 rounded-md bg-slate-100 border border-slate-200 text-[10px] font-semibold text-slate-700 leading-tight">
                              {item.varyant_etiket}
                            </div>
                          )}
                          <div className="flex items-baseline gap-2 mt-1">
                            <span className="font-display font-black text-xs sm:text-sm text-brand-red">
                              {Math.ceil(unitFinal).toLocaleString('tr-TR')} ₺
                            </span>
                            {item.indirimli_fiyat && item.indirimli_fiyat < item.fiyat && (
                              <span className="text-[11px] text-slate-400 line-through">
                                {Math.ceil(unitOrig).toLocaleString('tr-TR')} ₺
                              </span>
                            )}
                          </div>
                        </div>
                        <div className="flex items-center justify-between mt-2 pt-2 border-t border-slate-100">
                          {/* Adet Kontrolü */}
                          <div className="flex items-center gap-1.5 bg-slate-100 p-0.5 sm:p-1 rounded-lg border border-slate-200">
                            <button
                              type="button"
                              onClick={() => updateQty(itemKey, item.adet - 1)}
                              className="w-7 h-7 sm:w-6 sm:h-6 rounded bg-white border border-slate-200 flex items-center justify-center text-slate-700 hover:text-brand-red active:scale-95 transition-all shadow-xs cursor-pointer"
                              aria-label="Adet Azalt"
                            >
                              <Minus size={13} />
                            </button>
                            <span className="w-6 text-center font-display font-bold text-xs text-slate-800">
                              {item.adet}
                            </span>
                            <button
                              type="button"
                              onClick={() => updateQty(itemKey, item.adet + 1)}
                              disabled={atMaxStock}
                              title={atMaxStock ? `Stoktaki maksimum adet (${item.stok_adedi})` : 'Adet Artır'}
                              className="w-7 h-7 sm:w-6 sm:h-6 rounded bg-white border border-slate-200 flex items-center justify-center text-slate-700 hover:text-brand-red active:scale-95 transition-all shadow-xs cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                              aria-label="Adet Artır"
                            >
                              <Plus size={13} />
                            </button>
                          </div>

                          {/* Silme Butonu */}
                          <button 
                            onClick={() => removeFromCart(itemKey)}
                            className="p-1.5 text-slate-400 hover:text-red-600 rounded-md hover:bg-red-50 transition-colors"
                            title="Ürünü Çıkar"
                            aria-label="Ürünü Sepetten Çıkar"
                          >
                            <Trash2 size={15} />
                          </button>
                        </div>
                      </div>
                    </div>
                  )})}
                </div>
              )}

              {/* Tamamlayıcı Aksesuar Önerisi (Cross-Sell) */}
              {items.length > 0 && (
                <CartCrossSell items={items} isDrawer={true} />
              )}
            </div>

            {/* Footer */}
            {items.length > 0 && (
              <div className={`shrink-0 border-t p-4 sm:p-5 space-y-3 pb-safe shadow-[0_-4px_20px_rgba(0,0,0,0.06)] ${
                newYearActive ? 'bg-gradient-to-b from-[#fffdf9] to-white border-amber-200/80' : 'bg-white border-slate-200'
              }`}>
                {/* Kargo Bedava Barı */}
                <FreeShippingBar total={subtotal} />

                <div className="flex items-center justify-between font-display font-black text-slate-800 uppercase text-base sm:text-lg">
                  <span className="text-slate-500 text-xs tracking-wider">Ara Toplam</span>
                  <span className="text-brand-red font-mono">{subtotal.toLocaleString('tr-TR')} ₺</span>
                </div>
                
                <div className="grid grid-cols-2 gap-2 pt-1">
                  <button 
                    type="button"
                    onClick={toggleDrawer}
                    className="w-full py-3 px-3 rounded-xl border border-slate-200 text-slate-700 font-display font-bold text-xs uppercase tracking-wider hover:bg-slate-50 transition-colors text-center"
                  >
                    Alışverişe Dön
                  </button>
                  <Link 
                    href="/sepet"
                    onClick={toggleDrawer}
                    className="w-full py-3 px-3 rounded-xl bg-brand-red text-white font-display font-bold text-xs uppercase tracking-wider hover:bg-brand-red-dark transition-all shadow-md shadow-brand-red/20 text-center flex items-center justify-center gap-1.5 active:scale-98"
                  >
                    Sepete Git <ArrowRight size={14} />
                  </Link>
                </div>

                <p className="text-[10px] text-slate-400 text-center font-body">Kargo ve kupon indirimleri ödeme adımında hesaplanır.</p>
              </div>
            )}
          </motion.div>
        </>
      )}
    </AnimatePresence>
  )

  return createPortal(drawerContent, document.body)
}
