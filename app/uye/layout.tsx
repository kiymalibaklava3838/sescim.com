import type { Metadata } from 'next'

export const metadata: Metadata = {
  title: 'Üye Girişi ve Kayıt',
  description: 'Sescim hesabınıza giriş yapın veya yeni üyelik oluşturun.',
  robots: {
    index: false,
    follow: false,
  },
}

export default function UyeLayout({ children }: { children: React.ReactNode }) {
  return children
}
