import type { Metadata } from 'next'

export const metadata: Metadata = {
  title: 'Güvenli Ödeme',
  description: 'Siparişinizi 256-Bit SSL güvencesiyle tamamlayın.',
  robots: {
    index: false,
    follow: false,
  },
}

export default function OdemeLayout({ children }: { children: React.ReactNode }) {
  return children
}
