'use client'

import { useState, useEffect, useCallback, useMemo } from 'react'
import { AlertTriangle, Check, SlidersHorizontal, AlertCircle } from 'lucide-react'
import AddToCartButton from './AddToCartButton'
import ProductFavoriteButton from './ProductFavoriteButton'
import {
  validateVariantSelections,
  type VariantGroup,
} from '@/lib/product-variants'

interface Props {
  varyantlar: VariantGroup[]
  urun: {
    id: string
    slug?: string
    ad: string
    kategori: string
    fotograflar: string[]
    fiyat: number
    indirimli_fiyat?: number | null
    indirimli_fiyat_doviz?: string | null
    para_birimi?: string
    stok_adedi?: number | null
    marka?: string | null
    fiyat_sorunuz?: boolean
    fiyat_acik?: boolean
  }
  favoriteProduct: {
    id: string
    slug: string
    ad: string
    kategori: string
    fiyat: number
    para_birimi: string
    fotograflar: string[]
    indirimli_fiyat: number | null
    stok_durumu?: string
    stok_adedi?: number | null
    marka?: string | null
    fiyat_sorunuz?: boolean
    fiyat_acik?: boolean
    has_variants?: boolean
  }
}

export default function ProductPurchasePanel({ varyantlar, urun, favoriteProduct }: Props) {
  const [selections, setSelections] = useState<Record<string, string>>({})
  const [validationError, setValidationError] = useState<string | null>(null)
  const [missingGroupId, setMissingGroupId] = useState<string | null>(null)

  const hasVariants = Array.isArray(varyantlar) && varyantlar.length > 0

  const validation = useMemo(
    () => validateVariantSelections(varyantlar || [], selections),
    [varyantlar, selections]
  )

  // Seçim değiştikçe MobileStickyAddToCart ile senkronize et
  useEffect(() => {
    if (!hasVariants || typeof window === 'undefined') return
    window.dispatchEvent(
      new CustomEvent('product-variant-changed', {
        detail: {
          productId: urun.id,
          selections,
          valid: validation.ok,
          label: validation.label,
          priceDiffTL: validation.priceDiffTL,
          error: validation.error,
        },
      })
    )
  }, [hasVariants, urun.id, selections, validation])

  const handleSelectOption = (groupId: string, optionId: string) => {
    setSelections((prev) => ({ ...prev, [groupId]: optionId }))
    setValidationError(null)
    if (missingGroupId === groupId) {
      setMissingGroupId(null)
    }
  }

  const validateAndHighlight = useCallback((): boolean => {
    if (!hasVariants) return true
    const check = validateVariantSelections(varyantlar, selections)
    if (!check.ok) {
      setValidationError(check.error || 'Lütfen tüm zorunlu ürün seçeneklerini belirleyiniz.')
      setMissingGroupId(check.missingGroupId || null)
      if (typeof document !== 'undefined') {
        const el = document.getElementById('variant-selector-box')
        el?.scrollIntoView({ behavior: 'smooth', block: 'center' })
      }
      return false
    }
    setValidationError(null)
    setMissingGroupId(null)
    return true
  }, [hasVariants, varyantlar, selections])

  // Mobil sticky bardan "Seçenek Seç" uyarısı gelirse ilgili kutuya kaydır ve vurgula
  useEffect(() => {
    if (!hasVariants || typeof window === 'undefined') return
    const onPrompt = (e: Event) => {
      const detail = (e as CustomEvent).detail
      if (detail?.productId && detail.productId !== urun.id) return
      validateAndHighlight()
    }
    window.addEventListener('product-variant-prompt', onPrompt)
    return () => window.removeEventListener('product-variant-prompt', onPrompt)
  }, [hasVariants, urun.id, validateAndHighlight])

  return (
    <div className="space-y-4">
      {/* ── ÜRÜN SEÇENEKLERİ / VARYANT SEÇİCİ ─────────────────────── */}
      {hasVariants && (
        <div
          id="variant-selector-box"
          className={`rounded-2xl border bg-white p-4 space-y-4 transition-all ${
            validationError
              ? 'border-red-400 ring-2 ring-red-100'
              : 'border-slate-200'
          }`}
        >
          <div className="flex items-center justify-between gap-2 pb-2 border-b border-slate-100">
            <div className="flex items-center gap-2">
              <SlidersHorizontal size={14} className="text-brand-red" />
              <span className="font-display font-bold text-xs uppercase tracking-wider text-slate-900">
                Ürün Seçenekleri
              </span>
            </div>
            {validation.ok ? (
              <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-full">
                <Check size={11} /> Seçim Tamam
              </span>
            ) : (
              <span className="text-[11px] font-medium text-amber-700 bg-amber-50 border border-amber-200 px-2 py-0.5 rounded-full">
                Lütfen seçim yapınız
              </span>
            )}
          </div>

          {varyantlar.map((group) => {
            const selectedOptId = selections[group.id]
            const selectedOpt = group.secenekler.find((o) => o.id === selectedOptId || o.label === selectedOptId)
            const isMissing = missingGroupId === group.id

            return (
              <div
                key={group.id}
                className={`space-y-2 rounded-xl p-2 -mx-2 transition-colors ${
                  isMissing ? 'bg-red-50/70' : ''
                }`}
              >
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <label className="font-display font-bold text-xs uppercase tracking-wider text-slate-800 flex items-center gap-1.5">
                    <span>{group.ad}</span>
                    {group.zorunlu !== false && (
                      <span className="text-brand-red text-xs">*</span>
                    )}
                  </label>
                  {selectedOpt ? (
                    <span className="text-xs font-semibold text-brand-red">
                      {selectedOpt.label}
                    </span>
                  ) : (
                    <span className="text-[11px] text-slate-400">
                      Seçilmedi
                    </span>
                  )}
                </div>

                <div className="flex flex-wrap gap-2">
                  {group.secenekler.map((opt) => {
                    const isSelected = selectedOptId === opt.id || selectedOptId === opt.label
                    const isOut = opt.stokta === false
                    const diff = Number(opt.fiyat_farki) || 0

                    return (
                      <button
                        key={opt.id}
                        type="button"
                        disabled={isOut}
                        onClick={() => handleSelectOption(group.id, opt.id)}
                        className={`group relative inline-flex items-center gap-2 px-3 py-2 rounded-xl border text-xs font-semibold transition-all text-left ${
                          isOut
                            ? 'bg-slate-50 border-slate-200 text-slate-400 line-through cursor-not-allowed opacity-70'
                            : isSelected
                              ? 'bg-brand-red/5 border-brand-red text-brand-red ring-2 ring-brand-red/20 shadow-xs'
                              : 'bg-white border-slate-200 text-slate-800 hover:border-slate-400 hover:bg-slate-50 cursor-pointer'
                        }`}
                      >
                        {opt.renk_kodu && (
                          <span
                            className="w-3.5 h-3.5 rounded-full border border-slate-300 shrink-0 shadow-inner"
                            style={{ backgroundColor: opt.renk_kodu }}
                          />
                        )}
                        <span>{opt.label}</span>
                        {diff > 0 && !isOut && (
                          <span
                            className={`text-[10px] font-mono font-bold px-1.5 py-0.5 rounded ${
                              isSelected
                                ? 'bg-brand-red text-white'
                                : 'bg-slate-100 text-slate-600'
                            }`}
                          >
                            +{diff.toLocaleString('tr-TR')} ₺
                          </span>
                        )}
                        {isOut && (
                          <span className="text-[9px] font-bold uppercase tracking-wider bg-slate-200 text-slate-600 px-1.5 py-0.5 rounded no-underline">
                            Tükendi
                          </span>
                        )}
                        {isSelected && !isOut && (
                          <Check size={13} className="text-brand-red shrink-0" />
                        )}
                      </button>
                    )
                  })}
                </div>

                {/* Uyumluluk / Önemli Bilgi Notu */}
                {group.uyari_notu && (
                  <div className="flex items-start gap-2 p-2.5 rounded-lg bg-amber-50 border border-amber-200/80 text-[11px] text-amber-900 leading-relaxed">
                    <AlertTriangle size={14} className="text-amber-600 shrink-0 mt-0.5" />
                    <span>{group.uyari_notu}</span>
                  </div>
                )}
              </div>
            )
          })}

          {/* Seçenek Fiyat Farkı Özeti */}
          {validation.priceDiffTL > 0 && (
            <div className="flex items-center justify-between pt-2 border-t border-slate-100 text-xs">
              <span className="text-slate-500 font-medium">Seçilen seçenek fiyat farkı:</span>
              <span className="font-mono font-bold text-brand-red">
                +{validation.priceDiffTL.toLocaleString('tr-TR')} ₺
              </span>
            </div>
          )}

          {/* Doğrulama Hatası */}
          {validationError && (
            <div className="flex items-center gap-2 p-2.5 rounded-xl bg-red-50 border border-red-200 text-xs font-semibold text-red-700">
              <AlertCircle size={15} className="shrink-0" />
              <span>{validationError}</span>
            </div>
          )}
        </div>
      )}

      {/* ── SEPETE EKLE & FAVORİ BUTONLARI ────────────────────────── */}
      <div className="grid grid-cols-1 sm:grid-cols-4 gap-2">
        <div className="sm:col-span-3">
          <AddToCartButton
            urun={urun}
            varyantSecimleri={hasVariants && validation.ok ? selections : undefined}
            varyantEtiket={hasVariants && validation.ok ? validation.label : undefined}
            varyantFiyatFarki={hasVariants && validation.ok ? validation.priceDiffTL : undefined}
            onValidateBeforeAdd={hasVariants ? validateAndHighlight : undefined}
          />
        </div>
        <div className="sm:col-span-1">
          <ProductFavoriteButton product={{ ...favoriteProduct, has_variants: hasVariants }} />
        </div>
      </div>
    </div>
  )
}
