import type { Metadata } from 'next'

export const metadata: Metadata = {
  title: 'Favorilerim',
  description: 'Beğendiğiniz ve takip ettiğiniz ürünler listesi.',
  robots: {
    index: false,
    follow: false,
  },
}

export default function FavorilerLayout({ children }: { children: React.ReactNode }) {
  return children
}
