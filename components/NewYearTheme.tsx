'use client'

import { useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { Snowflake, Sparkles, ArrowRight } from 'lucide-react'
import {
  getNewYearCountdown,
  shouldExcludeSeasonalPath,
  type NewYearCountdown,
} from '@/lib/seasonal-theme'
import { useNewYearTheme } from './SeasonalThemeProvider'
import './new-year-theme.css'

const SNOW_PREF_KEY = 'sescim_ny_snow_enabled'

interface Flake {
  x: number
  y: number
  r: number
  vy: number
  vx: number
  swayAmp: number
  swaySpeed: number
  phase: number
  alpha: number
  kind: 'ice' | 'snow' | 'gold'
  crystal: boolean
  angle: number
  spin: number
}

function drawCrystal(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, angle: number) {
  ctx.save()
  ctx.translate(x, y)
  ctx.rotate(angle)
  ctx.beginPath()
  for (let i = 0; i < 3; i++) {
    const a = (i * Math.PI) / 3
    const dx = Math.cos(a) * r
    const dy = Math.sin(a) * r
    ctx.moveTo(-dx, -dy)
    ctx.lineTo(dx, dy)
  }
  ctx.stroke()
  ctx.restore()
}

function drawFourPointStar(ctx: CanvasRenderingContext2D, x: number, y: number, r: number) {
  ctx.beginPath()
  ctx.moveTo(x, y - r)
  ctx.quadraticCurveTo(x, y, x + r, y)
  ctx.quadraticCurveTo(x, y, x, y + r)
  ctx.quadraticCurveTo(x, y, x - r, y)
  ctx.quadraticCurveTo(x, y, x, y - r)
  ctx.closePath()
  ctx.fill()
}

export default function NewYearTheme() {
  const pathname = usePathname()
  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const [snowEnabled, setSnowEnabled] = useState(true)
  const [reducedMotion, setReducedMotion] = useState(false)
  const [countdown, setCountdown] = useState<NewYearCountdown | null>(null)

  const newYearSetting = useNewYearTheme()
  const enabled = newYearSetting && !shouldExcludeSeasonalPath(pathname)

  // HTML köküne izole yılbaşı sınıfı ekle/kaldır
  useEffect(() => {
    const root = document.documentElement
    if (enabled) {
      root.classList.add('theme-new-year')
    } else {
      root.classList.remove('theme-new-year')
    }
    return () => {
      root.classList.remove('theme-new-year')
    }
  }, [enabled])

  // Hareket azaltma tercihi, kullanıcı kar tercihi ve geri sayım
  useEffect(() => {
    if (!enabled) return

    const media = window.matchMedia('(prefers-reduced-motion: reduce)')
    setReducedMotion(media.matches)
    const onMediaChange = (e: MediaQueryListEvent) => setReducedMotion(e.matches)
    media.addEventListener('change', onMediaChange)

    try {
      const saved = sessionStorage.getItem(SNOW_PREF_KEY)
      if (saved === '0') setSnowEnabled(false)
    } catch {
      // sessionStorage erişimi yoksa varsayılan açık kalır
    }

    const syncCountdown = () => setCountdown(getNewYearCountdown(new Date()))
    syncCountdown()
    const timer = window.setInterval(syncCountdown, 60_000)

    return () => {
      media.removeEventListener('change', onMediaChange)
      window.clearInterval(timer)
    }
  }, [enabled])

  // Mobil & Masaüstü optimize GPU-dostu hafif kar yağışı
  useEffect(() => {
    if (!enabled || !snowEnabled || reducedMotion) return
    const canvas = canvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext('2d', { alpha: true })
    if (!ctx) return

    let width = window.innerWidth
    let height = window.innerHeight
    let dpr = Math.min(window.devicePixelRatio || 1, 1.5)
    let rafId = 0
    let resizeTimer: number | null = null
    let paused = document.hidden

    const createFlakes = (w: number, h: number): Flake[] => {
      const isMobile = w < 768
      const count = isMobile ? 28 : 56
      const flakes: Flake[] = []

      for (let i = 0; i < count; i++) {
        const roll = Math.random()
        const kind: Flake['kind'] = roll < 0.62 ? 'ice' : roll < 0.84 ? 'snow' : 'gold'
        const r =
          kind === 'gold'
            ? 1.7 + Math.random() * 2.1
            : isMobile
              ? 1.8 + Math.random() * 2.8
              : 2.0 + Math.random() * 3.4

        flakes.push({
          x: Math.random() * w,
          y: Math.random() * h,
          r,
          vy: 0.38 + Math.random() * 0.82,
          vx: (Math.random() - 0.5) * 0.22,
          swayAmp: 0.28 + Math.random() * 0.6,
          swaySpeed: 0.008 + Math.random() * 0.013,
          phase: Math.random() * Math.PI * 2,
          alpha:
            kind === 'gold'
              ? 0.38 + Math.random() * 0.32
              : kind === 'ice'
                ? 0.45 + Math.random() * 0.36
                : 0.52 + Math.random() * 0.34,
          kind,
          crystal: kind !== 'gold' && r > 3.1 && Math.random() > 0.35,
          angle: Math.random() * Math.PI,
          spin: (Math.random() - 0.5) * 0.014,
        })
      }
      return flakes
    }

    const resizeCanvas = () => {
      width = window.innerWidth
      height = window.innerHeight
      dpr = Math.min(window.devicePixelRatio || 1, 1.5)
      canvas.width = Math.floor(width * dpr)
      canvas.height = Math.floor(height * dpr)
      canvas.style.width = `${width}px`
      canvas.style.height = `${height}px`
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    }

    resizeCanvas()
    let flakes = createFlakes(width, height)

    const onResize = () => {
      if (resizeTimer) window.clearTimeout(resizeTimer)
      resizeTimer = window.setTimeout(() => {
        const prevMobile = width < 768
        resizeCanvas()
        const nowMobile = width < 768
        if (prevMobile !== nowMobile) {
          flakes = createFlakes(width, height)
        } else {
          for (const f of flakes) {
            if (f.x > width) f.x = Math.random() * width
            if (f.y > height) f.y = Math.random() * height
          }
        }
      }, 180)
    }

    const onVisibility = () => {
      paused = document.hidden
      if (!paused) {
        lastTime = performance.now()
      }
    }

    window.addEventListener('resize', onResize, { passive: true })
    document.addEventListener('visibilitychange', onVisibility)

    let lastTime = performance.now()

    const render = (now: number) => {
      rafId = window.requestAnimationFrame(render)
      if (paused) return

      // Frame zaman farkını normalize et (60Hz / 120Hz ekranlarda aynı akıcılık)
      const dt = Math.min((now - lastTime) / 16.6667, 2.2)
      lastTime = now

      ctx.clearRect(0, 0, width, height)

      for (let i = 0; i < flakes.length; i++) {
        const f = flakes[i]
        f.phase += f.swaySpeed * dt
        f.y += f.vy * dt
        f.x += (f.vx + Math.sin(f.phase) * f.swayAmp) * dt
        f.angle += f.spin * dt

        if (f.y > height + 8) {
          f.y = -8
          f.x = Math.random() * width
        }
        if (f.x < -10) f.x = width + 10
        else if (f.x > width + 10) f.x = -10

        if (f.kind === 'gold') {
          ctx.fillStyle = `rgba(217, 167, 74, ${f.alpha})`
          drawFourPointStar(ctx, f.x, f.y, f.r * 1.55)
        } else if (f.crystal) {
          ctx.strokeStyle =
            f.kind === 'ice'
              ? `rgba(116, 168, 224, ${f.alpha})`
              : `rgba(148, 163, 184, ${f.alpha * 0.85})`
          ctx.lineWidth = 1.15
          drawCrystal(ctx, f.x, f.y, f.r * 1.35, f.angle)
        } else {
          // Açık beyaz arka planda da koyu bannerlarda da net ve zarifçe seçilebilen kar tanesi
          ctx.beginPath()
          ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2)
          ctx.fillStyle =
            f.kind === 'ice'
              ? `rgba(125, 175, 228, ${f.alpha})`
              : `rgba(255, 255, 255, ${Math.min(0.92, f.alpha + 0.28)})`
          ctx.fill()

          if (f.kind === 'snow') {
            ctx.strokeStyle = `rgba(125, 155, 195, ${f.alpha * 0.55})`
            ctx.lineWidth = 0.75
            ctx.stroke()
          }
        }
      }
    }

    rafId = window.requestAnimationFrame(render)

    return () => {
      window.cancelAnimationFrame(rafId)
      if (resizeTimer) window.clearTimeout(resizeTimer)
      window.removeEventListener('resize', onResize)
      document.removeEventListener('visibilitychange', onVisibility)
      ctx.clearRect(0, 0, width, height)
    }
  }, [enabled, snowEnabled, reducedMotion])

  const toggleSnow = () => {
    setSnowEnabled((prev) => {
      const next = !prev
      try {
        sessionStorage.setItem(SNOW_PREF_KEY, next ? '1' : '0')
      } catch {
        // ignore
      }
      return next
    })
  }

  if (!enabled) return null

  return (
    <>
      {/* 1. Zarif Yılbaşı Üst Şeridi (Sayfa kaydırıldıkça doğal olarak yukarıda kalır, mobil alanı yemez) */}
      <div className="ny-ribbon w-full text-slate-100 select-none">
        <div className="max-w-7xl mx-auto px-3 sm:px-4 h-9 flex items-center justify-between gap-2 text-[11px] sm:text-xs">
          {/* Sol & Orta Mesaj */}
          <div className="flex items-center gap-2 min-w-0">
            <span className="ny-gold-pill inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-display font-bold uppercase tracking-wider shrink-0">
              <Sparkles className="w-3 h-3 text-amber-300" />
              <span>{countdown ? countdown.targetYear : 'YENİ YIL'}</span>
            </span>

            <Link
              href="/kampanyalar"
              className="truncate text-slate-100 hover:text-amber-200 transition-colors font-medium"
            >
              <span className="sm:hidden">
                {countdown?.isCelebrationWindow
                  ? `Mutlu Yıllar ${countdown.targetYear}! Yeni Yıl Fırsatları`
                  : 'Mutlu Yıllar! Yeni Yıl Fırsatlarını Keşfet'}
              </span>
              <span className="hidden sm:inline">
                {countdown?.isCelebrationWindow
                  ? `Mutlu Yıllar ${countdown.targetYear}! Yeni yılda da ses, ışık ve sahne tutkunuzun yanındayız.`
                  : 'Mutlu Yıllar! Yeni yıla özel ses, ışık ve stüdyo ekipmanı fırsatlarını keşfedin.'}
              </span>
            </Link>
          </div>

          {/* Sağ Aksiyonlar: Geri Sayım + Fırsat Linki + Kar Aç/Kapat */}
          <div className="flex items-center gap-2 sm:gap-3 shrink-0">
            {countdown && !countdown.isCelebrationWindow && (
              <div
                className="hidden md:flex items-center gap-1.5 text-[11px] text-amber-200/95 bg-white/5 border border-amber-300/20 px-2.5 py-0.5 rounded-full font-mono"
                title={`${countdown.targetYear} yılına kalan süre`}
              >
                <span className="text-slate-300 font-sans text-[10px] uppercase tracking-wider">
                  Yeni Yıla
                </span>
                <span className="font-bold text-amber-300">
                  {countdown.days}g {String(countdown.hours).padStart(2, '0')}s{' '}
                  {String(countdown.minutes).padStart(2, '0')}dk
                </span>
              </div>
            )}

            <Link
              href="/kampanyalar"
              className="hidden sm:inline-flex items-center gap-1 text-[11px] font-semibold text-amber-200 hover:text-white transition-colors"
            >
              <span>Fırsatlar</span>
              <ArrowRight className="w-3 h-3" />
            </Link>

            {!reducedMotion && (
              <button
                type="button"
                onClick={toggleSnow}
                aria-label={snowEnabled ? 'Kar efektini kapat' : 'Kar efektini aç'}
                title={snowEnabled ? 'Kar efektini kapat' : 'Kar efektini aç'}
                className={`inline-flex items-center gap-1 px-2 py-1 rounded-full border text-[10px] font-medium transition-colors ${
                  snowEnabled
                    ? 'bg-sky-400/15 border-sky-300/35 text-sky-200 hover:bg-sky-400/25'
                    : 'bg-white/5 border-white/15 text-slate-400 hover:text-slate-200'
                }`}
              >
                <Snowflake className="w-3 h-3" />
                <span className="hidden lg:inline">{snowEnabled ? 'Kar Açık' : 'Kar Kapalı'}</span>
              </button>
            )}
          </div>
        </div>
      </div>

      {/* 2. Hafif & Akıcı Kar Yağışı Katmanı (Tıklamaları ve kaydırmayı asla engellemez) */}
      {snowEnabled && !reducedMotion && (
        <canvas
          ref={canvasRef}
          aria-hidden="true"
          className="fixed inset-0 pointer-events-none z-[45]"
        />
      )}
    </>
  )
}
