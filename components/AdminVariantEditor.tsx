'use client'

import { Plus, Trash2, Layers, AlertTriangle, Check, X } from 'lucide-react'
import {
  VARIANT_PRESETS,
  slugifyVariantKey,
  type VariantGroup,
  type VariantOption,
} from '@/lib/product-variants'

interface AdminVariantEditorProps {
  value: VariantGroup[]
  onChange: (groups: VariantGroup[]) => void
  loading?: boolean
}

export default function AdminVariantEditor({
  value,
  onChange,
  loading = false,
}: AdminVariantEditorProps) {
  const addPreset = (presetKey: string) => {
    const preset = VARIANT_PRESETS.find((p) => p.key === presetKey)
    if (!preset) return
    const newGroup: VariantGroup = {
      id: `${slugifyVariantKey(preset.group.ad)}-${Date.now().toString(36).slice(-3)}`,
      ad: preset.group.ad,
      zorunlu: preset.group.zorunlu,
      tip: preset.group.tip,
      uyari_notu: preset.group.uyari_notu,
      secenekler: preset.group.secenekler.map((o) => ({ ...o })),
    }
    onChange([...value, newGroup])
  }

  const addCustomGroup = () => {
    const newGroup: VariantGroup = {
      id: `grup-${Date.now().toString(36).slice(-4)}`,
      ad: '',
      zorunlu: true,
      tip: 'buton',
      uyari_notu: '',
      secenekler: [
        { id: `sec-1-${Date.now().toString(36).slice(-3)}`, label: '', stokta: true, fiyat_farki: 0 },
      ],
    }
    onChange([...value, newGroup])
  }

  const updateGroup = (idx: number, patch: Partial<VariantGroup>) => {
    onChange(value.map((g, i) => (i === idx ? { ...g, ...patch } : g)))
  }

  const removeGroup = (idx: number) => {
    onChange(value.filter((_, i) => i !== idx))
  }

  const addOption = (groupIdx: number) => {
    const group = value[groupIdx]
    const nextOpt: VariantOption = {
      id: `opt-${Date.now().toString(36).slice(-4)}`,
      label: '',
      stokta: true,
      fiyat_farki: 0,
      ...(group.tip === 'renk' ? { renk_kodu: '#111827' } : {}),
    }
    updateGroup(groupIdx, { secenekler: [...group.secenekler, nextOpt] })
  }

  const updateOption = (groupIdx: number, optIdx: number, patch: Partial<VariantOption>) => {
    const group = value[groupIdx]
    const nextOpts = group.secenekler.map((o, i) => (i === optIdx ? { ...o, ...patch } : o))
    updateGroup(groupIdx, { secenekler: nextOpts })
  }

  const removeOption = (groupIdx: number, optIdx: number) => {
    const group = value[groupIdx]
    updateGroup(groupIdx, { secenekler: group.secenekler.filter((_, i) => i !== optIdx) })
  }

  return (
    <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-slate-200">
        <div>
          <div className="flex items-center gap-2">
            <Layers size={15} className="text-brand-red" />
            <h4 className="font-display font-black text-xs uppercase tracking-wider text-slate-900">
              Ürün Seçenekleri / Varyantlar (Frekans, Renk, Sürüm vb.)
            </h4>
          </div>
          <p className="text-[11px] text-slate-500 mt-0.5">
            Eklediğiniz seçenek grupları ürün sayfasında müşteriye zorunlu seçim olarak sunulur ve siparişe/faturaya otomatik işlenir.
          </p>
        </div>
        {value.length > 0 && (
          <span className="shrink-0 text-[10px] font-display font-bold uppercase tracking-wider bg-brand-red/10 text-brand-red px-2.5 py-1 rounded-full">
            {value.length} Grup Aktif
          </span>
        )}
      </div>

      {/* 1-Tık Hazır Şablonlar */}
      <div className="space-y-1.5">
        <div className="text-[10px] font-display font-bold uppercase tracking-wider text-slate-500">
          Hızlı Seçenek Grubu Ekle:
        </div>
        <div className="flex flex-wrap gap-1.5">
          {VARIANT_PRESETS.map((preset) => (
            <button
              key={preset.key}
              type="button"
              onClick={() => addPreset(preset.key)}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white border border-slate-200 hover:border-brand-red hover:text-brand-red text-[11px] font-display font-bold text-slate-700 transition-colors shadow-2xs"
            >
              <Plus size={12} /> {preset.label}
            </button>
          ))}
          <button
            type="button"
            onClick={addCustomGroup}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-[11px] font-display font-bold transition-colors"
          >
            <Plus size={12} /> Özel Grup Ekle
          </button>
        </div>
      </div>

      {loading ? (
        <div className="py-6 text-center text-xs text-slate-400">Mevcut seçenekler yükleniyor...</div>
      ) : value.length === 0 ? (
        <div className="py-5 px-4 bg-white border border-dashed border-slate-200 rounded-lg text-center text-xs text-slate-400">
          Bu ürün için henüz seçenek tanımlanmamış. Yukarıdaki hazır şablonlardan veya &ldquo;Özel Grup Ekle&rdquo; butonundan ekleyebilirsiniz.
        </div>
      ) : (
        <div className="space-y-4">
          {value.map((group, gIdx) => (
            <div key={group.id || gIdx} className="bg-white border border-slate-200 rounded-xl p-4 space-y-3 shadow-2xs">
              {/* Grup Üst Bar */}
              <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-end">
                <div className="sm:col-span-5">
                  <label className="block text-[10px] font-display font-bold uppercase tracking-wider text-slate-500 mb-1">
                    Seçenek Grubu Adı
                  </label>
                  <input
                    type="text"
                    value={group.ad}
                    onChange={(e) => updateGroup(gIdx, { ad: e.target.value })}
                    placeholder="Örn: Frekans Aralığı, Renk, Sürüm"
                    className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-brand-red font-semibold"
                  />
                </div>
                <div className="sm:col-span-3">
                  <label className="block text-[10px] font-display font-bold uppercase tracking-wider text-slate-500 mb-1">
                    Görünüm Tipi
                  </label>
                  <select
                    value={group.tip}
                    onChange={(e) => {
                      const nextTip = e.target.value === 'renk' ? 'renk' : 'buton'
                      updateGroup(gIdx, {
                        tip: nextTip,
                        secenekler:
                          nextTip === 'renk'
                            ? group.secenekler.map((o) => ({ ...o, renk_kodu: o.renk_kodu || '#111827' }))
                            : group.secenekler,
                      })
                    }}
                    className="w-full px-2.5 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-brand-red"
                  >
                    <option value="buton">Metin Butonu</option>
                    <option value="renk">Renk Daireli</option>
                  </select>
                </div>
                <div className="sm:col-span-3 flex items-center h-9">
                  <label className="flex items-center gap-1.5 text-xs font-medium text-slate-700 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={group.zorunlu}
                      onChange={(e) => updateGroup(gIdx, { zorunlu: e.target.checked })}
                      className="accent-brand-red h-4 w-4 rounded"
                    />
                    <span>Seçim Zorunlu</span>
                  </label>
                </div>
                <div className="sm:col-span-1 flex justify-end">
                  <button
                    type="button"
                    onClick={() => removeGroup(gIdx)}
                    className="p-2 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors"
                    title="Grubu Sil"
                  >
                    <Trash2 size={15} />
                  </button>
                </div>
              </div>

              {/* Müşteri Uyarı Notu */}
              <div>
                <label className="block text-[10px] font-display font-bold uppercase tracking-wider text-slate-500 mb-1">
                  Müşteri Bilgilendirme / Uyumluluk Uyarısı (İsteğe Bağlı)
                </label>
                <input
                  type="text"
                  value={group.uyari_notu || ''}
                  onChange={(e) => updateGroup(gIdx, { uyari_notu: e.target.value })}
                  placeholder="Örn: Mevcut alıcınızın arkasındaki frekans bandını kontrol ederek seçiniz."
                  className="w-full px-3 py-1.5 text-xs bg-amber-50/50 border border-amber-200 rounded-lg focus:outline-none focus:border-amber-400 text-slate-700"
                />
              </div>

              {/* Seçenek Satırları */}
              <div className="space-y-2 pt-2 border-t border-slate-100">
                <div className="flex items-center justify-between">
                  <span className="text-[10px] font-display font-bold uppercase tracking-wider text-slate-500">
                    Seçenekler ({group.secenekler.length})
                  </span>
                  <button
                    type="button"
                    onClick={() => addOption(gIdx)}
                    className="inline-flex items-center gap-1 text-[11px] font-display font-bold text-brand-red hover:underline"
                  >
                    <Plus size={12} /> Seçenek Ekle
                  </button>
                </div>

                {group.secenekler.map((opt, oIdx) => (
                  <div
                    key={opt.id || oIdx}
                    className="grid grid-cols-12 gap-2 items-center bg-slate-50 p-2 rounded-lg border border-slate-200/80"
                  >
                    {group.tip === 'renk' && (
                      <div className="col-span-2 sm:col-span-1 flex justify-center">
                        <input
                          type="color"
                          value={opt.renk_kodu || '#111827'}
                          onChange={(e) => updateOption(gIdx, oIdx, { renk_kodu: e.target.value })}
                          className="w-7 h-7 rounded cursor-pointer border border-slate-300 bg-white p-0.5"
                          title="Renk seç"
                        />
                      </div>
                    )}

                    <div className={group.tip === 'renk' ? 'col-span-10 sm:col-span-5' : 'col-span-12 sm:col-span-6'}>
                      <input
                        type="text"
                        value={opt.label}
                        onChange={(e) => updateOption(gIdx, oIdx, { label: e.target.value })}
                        placeholder="Seçenek adı (örn: A Bandı 518-542 MHz)"
                        className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded focus:outline-none focus:border-brand-red"
                      />
                    </div>

                    <div className="col-span-5 sm:col-span-3">
                      <div className="relative">
                        <input
                          type="number"
                          min={0}
                          step={1}
                          value={opt.fiyat_farki ?? 0}
                          onChange={(e) =>
                            updateOption(gIdx, oIdx, {
                              fiyat_farki: Math.max(0, Number(e.target.value) || 0),
                            })
                          }
                          placeholder="0"
                          title="Bu seçenek seçilince eklenecek TL fiyat farkı"
                          className="w-full pl-2.5 pr-9 py-1.5 text-xs font-mono bg-white border border-slate-200 rounded focus:outline-none focus:border-brand-red"
                        />
                        <span className="absolute right-2 top-1/2 -translate-y-1/2 text-[10px] font-bold text-slate-400">
                          +₺
                        </span>
                      </div>
                    </div>

                    <div className="col-span-5 sm:col-span-2 flex justify-center">
                      <button
                        type="button"
                        onClick={() => updateOption(gIdx, oIdx, { stokta: !opt.stokta })}
                        className={`w-full py-1.5 px-2 rounded text-[10px] font-display font-bold uppercase tracking-wider flex items-center justify-center gap-1 transition-colors ${
                          opt.stokta
                            ? 'bg-emerald-100 text-emerald-700 hover:bg-emerald-200'
                            : 'bg-red-100 text-red-700 hover:bg-red-200'
                        }`}
                      >
                        {opt.stokta ? <Check size={11} /> : <X size={11} />}
                        {opt.stokta ? 'Stokta' : 'Tükendi'}
                      </button>
                    </div>

                    <div className="col-span-2 sm:col-span-1 flex justify-end">
                      <button
                        type="button"
                        onClick={() => removeOption(gIdx, oIdx)}
                        className="p-1.5 text-slate-400 hover:text-red-600 rounded"
                        title="Seçeneği Sil"
                      >
                        <Trash2 size={13} />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ))}

          {/* Canlı Vitrin Önizlemesi */}
          <div className="bg-white border border-slate-200 rounded-xl p-3.5 space-y-2.5">
            <div className="text-[10px] font-display font-bold uppercase tracking-widest text-slate-400">
              Ürün Sayfası Canlı Önizleme
            </div>
            {value
              .filter((g) => g.ad.trim() && g.secenekler.some((o) => o.label.trim()))
              .map((g, idx) => (
                <div key={g.id || idx} className="space-y-1.5">
                  <div className="text-xs font-display font-bold text-slate-800 uppercase">
                    {g.ad} {g.zorunlu && <span className="text-brand-red">*</span>}
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {g.secenekler
                      .filter((o) => o.label.trim())
                      .map((o, oi) => (
                        <span
                          key={o.id || oi}
                          className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-[11px] font-semibold ${
                            !o.stokta
                              ? 'border-slate-200 bg-slate-100 text-slate-400 line-through'
                              : oi === 0
                                ? 'border-brand-red bg-brand-red/5 text-brand-red'
                                : 'border-slate-200 bg-white text-slate-700'
                          }`}
                        >
                          {g.tip === 'renk' && o.renk_kodu && (
                            <span
                              className="w-3 h-3 rounded-full border border-slate-300 shrink-0"
                              style={{ backgroundColor: o.renk_kodu }}
                            />
                          )}
                          <span>{o.label}</span>
                          {o.fiyat_farki && o.fiyat_farki > 0 ? (
                            <span className="text-[10px] text-emerald-700 font-mono">
                              +{o.fiyat_farki.toLocaleString('tr-TR')}₺
                            </span>
                          ) : null}
                        </span>
                      ))}
                  </div>
                  {g.uyari_notu && g.uyari_notu.trim() && (
                    <div className="flex items-center gap-1.5 text-[11px] text-amber-800 bg-amber-50 border border-amber-200 rounded-md px-2.5 py-1">
                      <AlertTriangle size={12} className="shrink-0" />
                      <span>{g.uyari_notu}</span>
                    </div>
                  )}
                </div>
              ))}
          </div>
        </div>
      )}
    </div>
  )
}
