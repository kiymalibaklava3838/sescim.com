import type { Metadata } from 'next'

export const metadata: Metadata = {
  title: 'Fiyat Teklifi',
  description: 'Size özel hazırlanmış ürün fiyat teklifi.',
  robots: {
    index: false,
    follow: false,
  },
}

export default function TeklifLayout({ children }: { children: React.ReactNode }) {
  return children
}
