import { Metadata } from 'next'
import Link from 'next/link'
import { Tag, Sparkles, ArrowRight, ShieldCheck, Flame, Zap } from 'lucide-react'
import { createAkdagServerClient } from '@/lib/supabase-akdag'
import { createServerSupabaseClient } from '@/lib/supabase-server'
import { LIGHT_PRODUCT_FIELDS } from '@/lib/product-queries'
import { getSescimPricingMap } from '@/lib/sescim-pricing'
import { getFlashCampaignMetaMap, normalizeFlashMeta } from '@/lib/flash-campaign'
import ProductGrid from '@/components/ProductGrid'
import DealCountdown from '@/components/DealCountdown'
import SpecialSectionExplorer from '@/components/SpecialSectionExplorer'

import { getSiteUrl } from '@/lib/site-url'

export const revalidate = 1800 // 30 dakika Vercel Edge CDN önbelleği

export const metadata: Metadata = {
  title: "Sescim Haftası - Her Cuma 20.00'da Haftalık İndirimler",
  description: "Her Cuma 20.00'da başlayan Sescim Haftası ile seçili profesyonel ses sistemleri, stüdyo monitörleri, sahne ışıkları ve DJ ekipmanlarında haftalık özel indirimler.",
  alternates: {
    canonical: `${getSiteUrl()}/firsatlar`,
  },
  openGraph: {
    title: "Sescim Haftası - Her Cuma 20.00'da Haftalık İndirimler | Sescim",
    description: "Her Cuma 20.00'da başlayan Sescim Haftası ile seçili profesyonel ses, stüdyo ve sahne ekipmanlarında haftalık özel indirimler.",
    url: `${getSiteUrl()}/firsatlar`,
    images: [{ url: `${getSiteUrl()}/og-default.png`, width: 1200, height: 630, alt: 'Sescim Haftası İndirimleri' }],
  },
}

export default async function FirsatlarPage() {
  const akdagSupabase = await createAkdagServerClient()
  const sescimSupabase = await createServerSupabaseClient()

  // 1. Sescim'deki aktif flaş indirimleri çek
  let flasUrunIds: string[] = []
  let enYakinBitis: string | undefined = undefined
  const flasDataMap = new Map<string, any>()
  const excludedOzelUrunIds = new Set<string>()

  if (sescimSupabase) {
    try {
      const nowIso = new Date().toISOString()
      const [{ data: flasData }, flashMetaMap] = await Promise.all([
        sescimSupabase
          .from('flas_indirimler')
          .select('*')
          .eq('aktif', true)
          .lte('baslangic_tarihi', nowIso)
          .gt('bitis_tarihi', nowIso)
          .order('bitis_tarihi', { ascending: true }),
        getFlashCampaignMetaMap(),
      ])

      const sescimHaftasiData: any[] = []
      for (const f of flasData || []) {
        const meta = normalizeFlashMeta(flashMetaMap[f.id])
        if (meta.kampanya_tipi === 'ozel') {
          excludedOzelUrunIds.add(f.urun_id)
        } else {
          sescimHaftasiData.push({ ...f, kampanya: meta })
        }
      }

      if (sescimHaftasiData.length > 0) {
        flasUrunIds = sescimHaftasiData.map((f: any) => f.urun_id)
        enYakinBitis = sescimHaftasiData[0].bitis_tarihi
        sescimHaftasiData.forEach((f: any) => flasDataMap.set(f.urun_id, f))
      }
    } catch (e) {
      console.error('Flas indirimler fetch error:', e)
    }
  }

  // 2. Akdağ / Sescim ürünlerini çek
  let products: any[] = []

  if (flasUrunIds.length > 0) {
    const { data } = (await akdagSupabase
      .from('urunler')
      .select(LIGHT_PRODUCT_FIELDS)
      .in('id', flasUrunIds)) as any
    const akdagProducts = (data || []) as any[]

    // Sescim kataloğundan eklenmiş veya aynalanmış eksik ürünleri de Sescim DB'sinden çek
    const foundIds = new Set(akdagProducts.map((p: any) => p.id))
    const missingIds = flasUrunIds.filter(id => !foundIds.has(id))
    let sescimProducts: any[] = []
    if (missingIds.length > 0 && sescimSupabase) {
      const { data: sData } = await sescimSupabase
        .from('urunler')
        .select(LIGHT_PRODUCT_FIELDS)
        .in('id', missingIds)
      sescimProducts = (sData || []) as any[]
    }

    const allFlasProducts = [...akdagProducts, ...sescimProducts]
    // Flaş indirim sırasını koru (en yeni / en yakın bitişli fırsatlar en başta)
    const orderMap = new Map<string, number>(flasUrunIds.map((id, idx) => [id, idx]))
    allFlasProducts.sort((a, b) => (orderMap.get(a.id) ?? 999) - (orderMap.get(b.id) ?? 999))
    products = allFlasProducts
  }

  // Eğer özel flaş indirim listesi az ise genel indirimli ürünleri de ekle
  if (products.length < 12) {
    const { data: indirimliUrunler } = (await akdagSupabase
      .from('urunler')
      .select(LIGHT_PRODUCT_FIELDS)
      .not('indirimli_fiyat', 'is', null)
      .order('created_at', { ascending: false })
      .limit(20)) as any

    if (indirimliUrunler) {
      const existingIds = new Set(products.map(p => p.id))
      for (const u of (indirimliUrunler as any[])) {
        if (!existingIds.has(u.id)) {
          products.push(u)
          existingIds.add(u.id)
        }
      }
    }
  }

  // Eğer hala ürün yoksa en popüler ürünleri fırsat olarak sun
  if (products.length === 0) {
    const { data: defaultProducts } = (await akdagSupabase
      .from('urunler')
      .select(LIGHT_PRODUCT_FIELDS)
      .order('created_at', { ascending: false })
      .limit(16)) as any
    products = defaultProducts || []
  }

  // Sescim özel fiyatlarını eşle
  if (products.length > 0) {
    const urunIds = products.map((p: any) => p.id)
    const pricingMap = await getSescimPricingMap(urunIds)
    products = products.map((p: any) => {
      const pricing = pricingMap.get(p.id)
      const flasItem = flasDataMap.get(p.id)
      const indirimliFiyat = flasItem ? Number(flasItem.indirimli_fiyat) : (pricing?.sescim_indirimli_fiyat ?? p.indirimli_fiyat ?? null)
      // Flaş indirim fiyatı hangi para birimiyle kaydedildiyse onu kullan.
      // Bu sayede TL ile girilmiş fiyatlar kur dönüşümünden etkilenmez.
      const indirimliPB = flasItem?.fiyat_para_birimi ?? pricing?.sescim_indirimli_fiyat_pb ?? null
      return {
        ...p,
        sescim_fiyat: pricing?.sescim_fiyat ?? null,
        sescim_indirimli_fiyat: indirimliFiyat,
        // Flaş indirim para birimini override olarak ilet; null ise ürünün kendi para birimi kullanılır
        sescim_indirimli_fiyat_pb: indirimliPB,
        flas_kampanya: flasItem?.kampanya ?? pricing?.flas_kampanya ?? null,
        flas_bitis_tarihi: flasItem?.bitis_tarihi ?? pricing?.flas_bitis_tarihi ?? null,
        sescim_aktif: pricing?.sescim_aktif ?? true,
        sescim_stok: pricing?.sescim_stok ?? null,
        sescim_stok_durumu: pricing?.sescim_stok_durumu ?? null,
        fiyat_sorunuz: pricing?.fiyat_sorunuz ?? false,
        fiyat_acik: pricing?.fiyat_acik ?? false,
        has_variants: pricing?.has_variants ?? false,
      }
    }).filter(p => p.sescim_aktif !== false && !excludedOzelUrunIds.has(p.id) && p.flas_kampanya?.kampanya_tipi !== 'ozel')
  }

  const baseUrl = getSiteUrl()
  const breadcrumbJsonLd = {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: [
      {
        '@type': 'ListItem',
        position: 1,
        name: 'Ana Sayfa',
        item: baseUrl,
      },
      {
        '@type': 'ListItem',
        position: 2,
        name: 'Sescim Haftası',
        item: `${baseUrl}/firsatlar`,
      },
    ],
  }

  return (
    <div className="min-h-screen bg-slate-50 py-10 font-body text-slate-800">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbJsonLd) }}
      />
      <div className="max-w-7xl mx-auto px-4 sm:px-6">
        
        {/* Breadcrumb */}
        <div className="flex items-center gap-2 text-xs font-display font-semibold uppercase tracking-widest text-slate-400 mb-6">
          <Link href="/" className="hover:text-brand-red transition-colors">Ana Sayfa</Link>
          <span>/</span>
          <span className="text-brand-red">Sescim Haftası</span>
        </div>

        {/* Flaş İndirim Geri Sayım Bandı */}
        <DealCountdown targetDate={enYakinBitis} />

        {/* Güven ve Teslimat Bilgilendirme Kartları */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-10">
          <div className="bg-white border border-slate-200 rounded-xl p-4 flex items-center gap-3 shadow-sm">
            <div className="p-2.5 bg-red-50 text-brand-red rounded-lg">
              <Zap size={20} />
            </div>
            <div>
              <div className="font-display font-bold text-xs uppercase text-slate-800">Anında İndirim</div>
              <div className="text-[11px] text-slate-500">Sepette ekstra sürpriz fiyatlar</div>
            </div>
          </div>
          <div className="bg-white border border-slate-200 rounded-xl p-4 flex items-center gap-3 shadow-sm">
            <div className="p-2.5 bg-emerald-50 text-emerald-600 rounded-lg">
              <ShieldCheck size={20} />
            </div>
            <div>
              <div className="font-display font-bold text-xs uppercase text-slate-800">Distribütör Garantisi</div>
              <div className="text-[11px] text-slate-500">2 Yıl resmi garanti güvencesi</div>
            </div>
          </div>
          <div className="bg-white border border-slate-200 rounded-xl p-4 flex items-center gap-3 shadow-sm">
            <div className="p-2.5 bg-blue-50 text-blue-600 rounded-lg">
              <Tag size={20} />
            </div>
            <div>
              <div className="font-display font-bold text-xs uppercase text-slate-800">Taksit İmkanı</div>
              <div className="text-[11px] text-slate-500">Tüm kartlara taksit seçenekleri</div>
            </div>
          </div>
          <div className="bg-white border border-slate-200 rounded-xl p-4 flex items-center gap-3 shadow-sm">
            <div className="p-2.5 bg-orange-50 text-orange-600 rounded-lg">
              <Flame size={20} />
            </div>
            <div>
              <div className="font-display font-bold text-xs uppercase text-slate-800">Hızlı Kargo</div>
              <div className="text-[11px] text-slate-500">Aynı gün kargoya teslimat</div>
            </div>
          </div>
        </div>

        {/* Ürün Listesi */}
        <div className="bg-white border border-slate-200 rounded-2xl p-6 shadow-sm">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6 pb-4 border-b border-slate-100">
            <div>
              <h1 className="font-display font-black text-2xl uppercase text-slate-900">
                Sescim Haftası Fırsat Ürünleri ({products.length})
              </h1>
              <p className="text-xs text-slate-500 mt-0.5">
                Her Cuma 20.00&apos;da yenilenen, stoklarla sınırlı haftalık kampanya ve fırsat ürünleri.
              </p>
            </div>
            <Link 
              href="/urunler" 
              className="inline-flex items-center gap-1.5 text-xs font-display font-bold uppercase tracking-wider text-brand-red hover:underline"
            >
              Tüm Kataloğu Gör <ArrowRight size={14} />
            </Link>
          </div>

          <SpecialSectionExplorer 
            products={products} 
            sectionType="firsatlar" 
            sectionTitle="Sescim Haftası" 
          />
        </div>
      </div>
    </div>
  )
}
