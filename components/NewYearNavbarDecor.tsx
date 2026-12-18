'use client'

/**
 * Sescim.com — Navbar için salt görsel Yılbaşı süslemeleri
 * Hiçbir tıklama, yönlendirme veya işlevsellik içermez (tamamı pointer-events-none / aria-hidden).
 */

const BULB_PALETTE = [
  { fill: '#F7D070', glow: 'rgba(247, 208, 112, 0.7)', cls: 'ny-bulb-a' },
  { fill: '#EF4444', glow: 'rgba(239, 68, 68, 0.65)', cls: 'ny-bulb-b' },
  { fill: '#BAE6FD', glow: 'rgba(186, 230, 253, 0.7)', cls: 'ny-bulb-c' },
  { fill: '#34D399', glow: 'rgba(52, 211, 153, 0.6)', cls: 'ny-bulb-a' },
] as const

/** Logo sol üst köşesine zarifçe oturan özel vektör Noel Baba şapkası */
export function NewYearSantaHat() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 40 34"
      className="pointer-events-none select-none absolute -top-2.5 -left-2.5 md:-top-3 md:-left-3 w-7 h-6 md:w-8 md:h-7 -rotate-[14deg] drop-shadow-[0_2px_3px_rgba(15,23,42,0.22)] z-10"
    >
      <defs>
        <linearGradient id="nyHatRed" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#EF4444" />
          <stop offset="55%" stopColor="#DA291C" />
          <stop offset="100%" stopColor="#991B1B" />
        </linearGradient>
        <linearGradient id="nyHatFur" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor="#FFFFFF" />
          <stop offset="100%" stopColor="#E2E8F0" />
        </linearGradient>
      </defs>
      {/* Şapka gövdesi */}
      <path
        d="M6 23 C8 11, 17 4, 28 6 C32 7, 35 10, 35 14 C31 12, 27 13, 25 22 Z"
        fill="url(#nyHatRed)"
      />
      {/* Şapka üzerinde hafif parlama */}
      <path
        d="M11 19 C13 12, 19 8, 26 9"
        fill="none"
        stroke="rgba(255,255,255,0.28)"
        strokeWidth="1.6"
        strokeLinecap="round"
      />
      {/* Beyaz ponpon */}
      <circle cx="35.2" cy="14.2" r="3.6" fill="url(#nyHatFur)" stroke="#CBD5E1" strokeWidth="0.5" />
      {/* Beyaz kürklü alt kenar */}
      <rect
        x="3.5"
        y="21"
        width="23.5"
        height="6.2"
        rx="3.1"
        fill="url(#nyHatFur)"
        stroke="#CBD5E1"
        strokeWidth="0.6"
      />
      {/* İnce altın yıldız dokunuşu */}
      <circle cx="17.5" cy="14" r="1.1" fill="#FDE68A" opacity="0.9" />
    </svg>
  )
}

/** Navbar sol ve sağ köşelerinde çok zarif çam dalı & altın yıldız köşe süsleri (yalnızca geniş ekranda) */
export function NewYearHeaderFrostCorners() {
  return (
    <>
      {/* Sol köşe çam dalı & mini süs */}
      <svg
        aria-hidden="true"
        viewBox="0 0 120 72"
        className="pointer-events-none select-none hidden xl:block absolute left-0 top-0 h-full w-28 opacity-[0.22]"
      >
        <g stroke="#15803D" strokeLinecap="round" fill="none">
          <path d="M-4 6 Q28 14 58 4" strokeWidth="1.5" />
          <path d="M12 10 L6 22 M20 11 L16 24 M30 10 L28 22 M40 8 L40 19 M48 6 L51 15" strokeWidth="1.1" />
          <path d="M-2 18 Q22 28 42 22" strokeWidth="1.2" opacity="0.7" />
        </g>
        <line x1="24" y1="12" x2="24" y2="30" stroke="#D9A74A" strokeWidth="0.9" />
        <circle cx="24" cy="34" r="4.5" fill="#DA291C" />
        <circle cx="22.7" cy="32.5" r="1.2" fill="#FECACA" />
        <line x1="46" y1="8" x2="46" y2="21" stroke="#D9A74A" strokeWidth="0.8" />
        <circle cx="46" cy="24.5" r="3.4" fill="#E5B95C" />
        <circle cx="45" cy="23.5" r="0.9" fill="#FEF3C7" />
      </svg>

      {/* Sağ köşe çam dalı & mini süs */}
      <svg
        aria-hidden="true"
        viewBox="0 0 120 72"
        className="pointer-events-none select-none hidden xl:block absolute right-0 top-0 h-full w-28 opacity-[0.22] -scale-x-100"
      >
        <g stroke="#15803D" strokeLinecap="round" fill="none">
          <path d="M-4 6 Q28 14 58 4" strokeWidth="1.5" />
          <path d="M12 10 L6 22 M20 11 L16 24 M30 10 L28 22 M40 8 L40 19 M48 6 L51 15" strokeWidth="1.1" />
          <path d="M-2 18 Q22 28 42 22" strokeWidth="1.2" opacity="0.7" />
        </g>
        <line x1="24" y1="12" x2="24" y2="30" stroke="#D9A74A" strokeWidth="0.9" />
        <circle cx="24" cy="34" r="4.5" fill="#E5B95C" />
        <circle cx="22.7" cy="32.5" r="1.2" fill="#FEF3C7" />
        <line x1="46" y1="8" x2="46" y2="21" stroke="#D9A74A" strokeWidth="0.8" />
        <circle cx="46" cy="24.5" r="3.4" fill="#DA291C" />
        <circle cx="45" cy="23.5" r="0.9" fill="#FECACA" />
      </svg>
    </>
  )
}

/** Tüm Kategoriler kırmızı butonunun üst kenarına oturan ince kar birikintisi */
export function NewYearSnowCap() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 180 12"
      preserveAspectRatio="none"
      className="pointer-events-none select-none absolute -top-[1px] left-0 right-0 w-full h-[9px] z-10"
    >
      <path
        d="M0 0 H180 V4.5 C168 9, 155 2.5, 142 6.5 C128 10.5, 114 3, 98 6 C84 8.5, 70 2, 54 6.5 C38 10.5, 22 3.5, 10 6.5 C4 8, 1 5.5, 0 4 Z"
        fill="#FFFFFF"
        fillOpacity="0.92"
      />
      <path
        d="M0 4 C8 7, 18 3.5, 32 6 C46 8.5, 62 2.5, 78 5.5 C95 8.5, 114 3, 132 6.2 C148 9, 165 3.5, 180 4.5"
        fill="none"
        stroke="#BAE6FD"
        strokeWidth="0.9"
        strokeOpacity="0.85"
      />
    </svg>
  )
}

/** Navbar'ın alt kenarına zarifçe asılı parıldayan yılbaşı ışık zinciri (hem mobilde hem masaüstünde sticky ile gezer) */
export function NewYearFairyLights() {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none select-none absolute left-0 right-0 -bottom-[11px] h-[12px] overflow-hidden z-40"
    >
      {/* Mobil: 10 zarif ampul */}
      <svg viewBox="0 0 400 14" preserveAspectRatio="none" className="w-full h-full sm:hidden">
        <path
          d="M0 1 Q20 7.5 40 1 T80 1 T120 1 T160 1 T200 1 T240 1 T280 1 T320 1 T360 1 T400 1"
          fill="none"
          stroke="rgba(100, 116, 139, 0.35)"
          strokeWidth="0.85"
        />
        {Array.from({ length: 10 }).map((_, idx) => {
          const cx = 20 + idx * 40
          const bulb = BULB_PALETTE[idx % BULB_PALETTE.length]
          return (
            <g key={idx} className={bulb.cls}>
              <circle cx={cx} cy={6.2} r={4.6} fill={bulb.glow} opacity="0.38" />
              <circle cx={cx} cy={6.2} r={2} fill={bulb.fill} />
              <circle cx={cx - 0.4} cy={5.6} r={0.55} fill="#FFFFFF" opacity="0.85" />
            </g>
          )
        })}
      </svg>

      {/* Masaüstü: 24 zarif ampul */}
      <svg viewBox="0 0 1200 14" preserveAspectRatio="none" className="hidden sm:block w-full h-full">
        <path
          d="M0 1 Q25 7.5 50 1 T100 1 T150 1 T200 1 T250 1 T300 1 T350 1 T400 1 T450 1 T500 1 T550 1 T600 1 T650 1 T700 1 T750 1 T800 1 T850 1 T900 1 T950 1 T1000 1 T1050 1 T1100 1 T1150 1 T1200 1"
          fill="none"
          stroke="rgba(100, 116, 139, 0.32)"
          strokeWidth="0.9"
        />
        {Array.from({ length: 24 }).map((_, idx) => {
          const cx = 25 + idx * 50
          const bulb = BULB_PALETTE[idx % BULB_PALETTE.length]
          return (
            <g key={idx} className={bulb.cls}>
              <circle cx={cx} cy={6.2} r={4.8} fill={bulb.glow} opacity="0.38" />
              <circle cx={cx} cy={6.2} r={2.1} fill={bulb.fill} />
              <circle cx={cx - 0.5} cy={5.6} r={0.6} fill="#FFFFFF" opacity="0.85" />
            </g>
          )
        })}
      </svg>
    </div>
  )
}
