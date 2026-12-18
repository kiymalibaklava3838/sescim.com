'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { Sparkles, Gift, Ticket, ArrowDown, ArrowRight, Snowflake, ShieldCheck, Truck } from 'lucide-react'

interface Props {
  dealCount: number
  couponCount: number
}

interface LiveCountdown {
  targetYear: number
  isCelebration: boolean
  days: number
  hours: number
  minutes: number
  seconds: number
}

function computeLiveCountdown(now: Date): LiveCountdown {
  const year = now.getFullYear()
  if (now.getMonth() === 0 && now.getDate() <= 7) {
    return { targetYear: year, isCelebration: true, days: 0, hours: 0, minutes: 0, seconds: 0 }
  }
  const targetYear = year + 1
  const target = new Date(targetYear, 0, 1, 0, 0, 0, 0)
  const diff = Math.max(0, target.getTime() - now.getTime())
  const totalSeconds = Math.floor(diff / 1000)
  const days = Math.floor(totalSeconds / 86400)
  const hours = Math.floor((totalSeconds % 86400) / 3600)
  const minutes = Math.floor((totalSeconds % 3600) / 60)
  const seconds = totalSeconds % 60
  return { targetYear, isCelebration: false, days, hours, minutes, seconds }
}

export default function NewYearKampanyalarHero({ dealCount, couponCount }: Props) {
  const [countdown, setCountdown] = useState<LiveCountdown | null>(null)

  useEffect(() => {
    const tick = () => setCountdown(computeLiveCountdown(new Date()))
    tick()
    const timer = window.setInterval(tick, 1000)
    return () => window.clearInterval(timer)
  }, [])

  const pad = (n: number) => String(n).padStart(2, '0')

  return (
    <section className="relative overflow-hidden rounded-3xl border border-amber-300/35 bg-gradient-to-br from-[#0b1324] via-[#132238] to-[#240f17] text-white shadow-2xl mb-12">
      {/* Yumuşak yılbaşı ortam ışıkları */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-24 -left-20 w-72 h-72 rounded-full bg-brand-red/20 blur-3xl"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -bottom-24 -right-16 w-80 h-80 rounded-full bg-amber-400/15 blur-3xl"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-96 h-48 rounded-full bg-emerald-500/10 blur-3xl"
      />

      {/* İnce üst altın-yakut-çam çizgisi */}
      <div
        aria-hidden="true"
        className="h-1 w-full bg-gradient-to-r from-brand-red via-amber-300 via-50% to-emerald-400 opacity-90"
      />

      {/* Dekoratif köşe kar tanesi filigranları */}
      <Snowflake
        aria-hidden="true"
        size={130}
        className="pointer-events-none select-none absolute -right-8 -top-6 text-sky-200/[0.06] rotate-12"
      />
      <Snowflake
        aria-hidden="true"
        size={96}
        className="pointer-events-none select-none hidden sm:block absolute left-6 -bottom-8 text-amber-200/[0.06] -rotate-12"
      />

      <div className="relative z-10 p-6 sm:p-10 lg:p-12 grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
        {/* Sol Metin & Aksiyonlar */}
        <div className="lg:col-span-7 space-y-5">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-gradient-to-r from-amber-400/20 to-brand-red/25 border border-amber-300/45 text-amber-200 text-[11px] font-display font-black uppercase tracking-widest">
              <Sparkles size={13} className="text-amber-300" />
              <span>{countdown ? `${countdown.targetYear} Yılbaşı Özel` : 'Yılbaşı Özel Kampanyası'}</span>
            </span>

            {dealCount > 0 && (
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-brand-red/90 text-white text-[11px] font-display font-bold uppercase tracking-wider shadow-sm">
                <Gift size={12} />
                <span>{dealCount} Fırsat Ürünü Canlıda</span>
              </span>
            )}
          </div>

          <h1 className="text-3xl sm:text-4xl lg:text-5xl font-display font-black tracking-tight leading-[1.08] text-white">
            Yılbaşı Büyük{' '}
            <span className="bg-gradient-to-r from-amber-200 via-amber-300 to-yellow-100 bg-clip-text text-transparent">
              Müzik &amp; Sahne
            </span>{' '}
            Kampanyası
          </h1>

          <p className="text-slate-300 text-sm sm:text-base font-body max-w-2xl leading-relaxed">
            Yeni yıla profesyonel ekipmanlarla girin! Seçili ses, ışık, stüdyo ve DJ sistemlerinde
            yılbaşına özel sınırlı stoklu indirimler ve sepette anında geçerli kupon fırsatları Sescim.com&apos;da.
          </p>

          <div className="flex flex-wrap items-center gap-3 pt-1">
            {dealCount > 0 ? (
              <a
                href="#yilbasi-urunleri"
                className="inline-flex items-center justify-center gap-2 px-6 py-3 rounded-xl bg-gradient-to-r from-brand-red to-red-600 hover:from-red-600 hover:to-brand-red text-white font-display font-bold text-xs sm:text-sm uppercase tracking-wider shadow-lg shadow-brand-red/30 border border-amber-300/30 transition-all hover:scale-[1.02] active:scale-[0.98]"
              >
                <Gift size={16} />
                <span>Yılbaşı Ürünlerini İncele ({dealCount})</span>
                <ArrowDown size={14} />
              </a>
            ) : (
              <Link
                href="/urunler"
                className="inline-flex items-center justify-center gap-2 px-6 py-3 rounded-xl bg-gradient-to-r from-brand-red to-red-600 hover:from-red-600 hover:to-brand-red text-white font-display font-bold text-xs sm:text-sm uppercase tracking-wider shadow-lg shadow-brand-red/30 border border-amber-300/30 transition-all hover:scale-[1.02] active:scale-[0.98]"
              >
                <Sparkles size={16} />
                <span>Tüm Kataloğu Keşfet</span>
                <ArrowRight size={14} />
              </Link>
            )}

            <a
              href="#kuponlar"
              className="inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-white/10 hover:bg-white/15 backdrop-blur-sm text-amber-100 border border-amber-200/25 font-display font-bold text-xs sm:text-sm uppercase tracking-wider transition-all"
            >
              <Ticket size={15} className="text-amber-300" />
              <span>İndirim Kuponları{couponCount > 0 ? ` (${couponCount})` : ''}</span>
            </a>
          </div>
        </div>

        {/* Sağ Geri Sayım & Özet Kartı */}
        <div className="lg:col-span-5">
          <div className="rounded-2xl bg-white/[0.06] backdrop-blur-md border border-amber-200/20 p-5 sm:p-6 space-y-5 shadow-inner">
            {countdown?.isCelebration ? (
              <div className="text-center py-3 space-y-2">
                <div className="inline-flex items-center justify-center w-12 h-12 rounded-2xl bg-amber-400/20 border border-amber-300/40 text-amber-300 mx-auto">
                  <Sparkles size={24} />
                </div>
                <div className="font-display font-black text-2xl sm:text-3xl text-amber-200 uppercase tracking-wide">
                  Mutlu Yıllar {countdown.targetYear}!
                </div>
                <p className="text-xs text-slate-300">
                  Yeni yılın ilk fırsatları ve avantajlı kuponları yayında.
                </p>
              </div>
            ) : (
              <div className="space-y-3">
                <div className="flex items-center justify-between text-[11px] font-display font-bold uppercase tracking-widest text-amber-200/90">
                  <span className="flex items-center gap-1.5">
                    <Snowflake size={13} className="text-sky-300" />
                    Yeni Yıla Kalan Süre
                  </span>
                  {countdown && <span className="text-amber-300 font-mono">{countdown.targetYear}</span>}
                </div>

                <div className="grid grid-cols-4 gap-2 sm:gap-2.5">
                  {[
                    { value: countdown ? pad(countdown.days) : '--', label: 'GÜN' },
                    { value: countdown ? pad(countdown.hours) : '--', label: 'SAAT' },
                    { value: countdown ? pad(countdown.minutes) : '--', label: 'DAKİKA' },
                    { value: countdown ? pad(countdown.seconds) : '--', label: 'SANİYE' },
                  ].map((box) => (
                    <div
                      key={box.label}
                      className="rounded-xl bg-slate-950/60 border border-amber-300/20 py-3 px-1.5 text-center shadow-sm"
                    >
                      <div className="font-mono font-black text-xl sm:text-2xl text-amber-300 leading-none">
                        {box.value}
                      </div>
                      <div className="font-display text-[9px] sm:text-[10px] font-bold tracking-widest text-slate-400 mt-1.5">
                        {box.label}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div className="grid grid-cols-2 gap-2.5 pt-3 border-t border-white/10 text-[11px]">
              <div className="flex items-center gap-2 text-slate-200 bg-white/[0.04] rounded-xl px-3 py-2 border border-white/10">
                <ShieldCheck size={15} className="text-emerald-400 shrink-0" />
                <span className="leading-tight font-medium">Resmi Distribütör Garantisi</span>
              </div>
              <div className="flex items-center gap-2 text-slate-200 bg-white/[0.04] rounded-xl px-3 py-2 border border-white/10">
                <Truck size={15} className="text-amber-300 shrink-0" />
                <span className="leading-tight font-medium">₺1.999 Üzeri Ücretsiz Kargo</span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  )
}
