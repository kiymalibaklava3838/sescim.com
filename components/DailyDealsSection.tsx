import { createAkdagServerClient } from '@/lib/supabase-akdag'
import { createServerSupabaseClient } from '@/lib/supabase-server'
import { LIGHT_PRODUCT_FIELDS } from '@/lib/product-queries'
import { getSescimPricingMap } from '@/lib/sescim-pricing'
import { getFlashCampaignMetaMap, normalizeFlashMeta } from '@/lib/flash-campaign'
import { resolveStock } from '@/lib/product-stock'
import { getKur, dovizToTL, formatFiyat } from '@/lib/kur'
import Image from 'next/image'
import SafeProductImage from './SafeProductImage'
import Link from 'next/link'
import { ArrowRight, Flame, Percent, Zap } from 'lucide-react'
import DailyDealsTimer from './DailyDealsTimer'
import { StaggerContainer, StaggerItem } from './MotionComponents'

export default async function DailyDealsSection() {
  const akdagSupabase = await createAkdagServerClient()
  const sescimSupabase = await createServerSupabaseClient()
  const kur = await getKur()

  // 1. Sescim aktif flaş indirimlerini çek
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

  // 2. Ürünleri çek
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
    const orderMap = new Map<string, number>(flasUrunIds.map((id, idx) => [id, idx]))
    allFlasProducts.sort((a, b) => (orderMap.get(a.id) ?? 999) - (orderMap.get(b.id) ?? 999))
    products = allFlasProducts
  }

  // Yeterli flaş indirim yoksa, indirimli_fiyat'ı olan ürünlerle tamamla
  if (products.length < 10) {
    const { data: indirimli } = (await akdagSupabase
      .from('urunler')
      .select(LIGHT_PRODUCT_FIELDS)
      .not('indirimli_fiyat', 'is', null)
      .order('created_at', { ascending: false })
      .limit(20)) as any

    if (indirimli) {
      const existingIds = new Set(products.map(p => p.id))
      for (const u of indirimli) {
        if (!existingIds.has(u.id)) {
          products.push(u)
          existingIds.add(u.id)
        }
      }
    }
  }

  // Hala yetersizse en son eklenenlerden al
  if (products.length === 0) {
    const { data: fallback } = (await akdagSupabase
      .from('urunler')
      .select(LIGHT_PRODUCT_FIELDS)
      .order('created_at', { ascending: false })
      .limit(10)) as any
    products = fallback || []
  }

  // Sescim fiyatlarını eşle
  const urunIds = products.map((p: any) => p.id)
  const pricingMap = await getSescimPricingMap(urunIds)

  const rawDeals = products.map((p: any) => {
    const pricing = pricingMap.get(p.id)
    const flasItem = flasDataMap.get(p.id)
    const indirimliFiyat = flasItem ? Number(flasItem.indirimli_fiyat) : (pricing?.sescim_indirimli_fiyat ?? p.indirimli_fiyat ?? null)
    const indirimliPB = flasItem?.fiyat_para_birimi || pricing?.sescim_indirimli_fiyat_pb || null

    return {
      ...p,
      sescim_fiyat: pricing?.sescim_fiyat ?? null,
      sescim_indirimli_fiyat: indirimliFiyat,
      sescim_indirimli_fiyat_pb: indirimliPB,
      flas_kampanya: flasItem?.kampanya ?? pricing?.flas_kampanya ?? null,
      sescim_aktif: pricing?.sescim_aktif ?? true,
      sescim_stok: pricing?.sescim_stok ?? null,
      sescim_stok_durumu: pricing?.sescim_stok_durumu ?? null,
      fiyat_sorunuz: pricing?.fiyat_sorunuz ?? false,
      fiyat_acik: pricing?.fiyat_acik ?? false,
      has_variants: pricing?.has_variants ?? false,
    }
  }).filter(p => {
    if (p.sescim_aktif === false || p.fiyat_sorunuz) return false
    if (excludedOzelUrunIds.has(p.id) || p.flas_kampanya?.kampanya_tipi === 'ozel') return false
    const stock = resolveStock(p)
    return stock.isOrderable
  })

  // 5'li ızgara (lg:grid-cols-5) için son satırda tek/eksik ürün kalmasını önle
  const dealsCount = Math.floor(rawDeals.length / 5) * 5
  const dealsProducts = dealsCount >= 5 ? rawDeals.slice(0, Math.min(dealsCount, 10)) : rawDeals

  if (dealsProducts.length === 0) return null

  return (
    <section className="py-12 md:py-16 bg-gradient-to-b from-white via-red-50/20 to-white border-y border-slate-100">
      <div className="max-w-7xl mx-auto px-4 sm:px-6">
        
        {/* Üst Başlık & Geri Sayım Barı */}
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-8">
          <div>
            <div className="flex items-center gap-2 mb-2">
              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-red-100 text-brand-red font-display font-bold text-[11px] uppercase tracking-wider">
                <Zap size={13} className="text-brand-red fill-brand-red" />
                Her Cuma 20.00
              </span>
              <DailyDealsTimer targetDate={enYakinBitis} />
            </div>
            
            <h2 className="text-2xl md:text-3xl font-display font-black tracking-tight text-slate-900 uppercase">
              Sescim Haftası
            </h2>
            <p className="text-xs md:text-sm text-slate-500 font-body mt-1">
              Sınırlı süreye özel indirimli profesyonel ses, stüdyo ve sahne ekipmanları
            </p>
          </div>

          <Link 
            href="/firsatlar" 
            className="inline-flex items-center gap-2 text-xs md:text-sm font-display font-bold text-brand-red hover:text-red-700 transition-colors group shrink-0"
          >
            <span>Tüm Fırsatları İncele</span>
            <ArrowRight size={16} className="group-hover:translate-x-1 transition-transform" />
          </Link>
        </div>

        {/* Ürün Izgarası */}
        <StaggerContainer className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-4 md:gap-6">
          {dealsProducts.map((product) => {
            const pb = product.para_birimi || 'TRY'
            const indirimPB = product.sescim_indirimli_fiyat_pb || pb
            const normalFiyatRaw = product.sescim_fiyat ?? product.fiyat ?? 0
            const indirimliFiyatRaw = product.sescim_indirimli_fiyat ?? null

            const normalFiyatTL = dovizToTL(normalFiyatRaw, pb, kur)
            const indirimliFiyatTL = indirimliFiyatRaw ? dovizToTL(indirimliFiyatRaw, indirimPB, kur) : null

            const gecerliFiyatTL = indirimliFiyatTL || normalFiyatTL
            const indirimOrani = (indirimliFiyatTL && normalFiyatTL > indirimliFiyatTL)
              ? Math.round(((normalFiyatTL - indirimliFiyatTL) / normalFiyatTL) * 100)
              : null

            return (
              <StaggerItem key={product.id} className="flex flex-col h-full">
                <div className="bg-white border border-slate-200 rounded-xl overflow-hidden group hover:shadow-lg hover:border-brand-red/30 transition-all flex flex-col h-full relative">
                  
                  {/* İndirim Rozeti */}
                  {indirimOrani && indirimOrani > 0 && (
                    <div className="absolute top-2.5 left-2.5 z-10 bg-brand-red text-white text-[10px] font-display font-black uppercase tracking-wider px-2 py-0.5 rounded-md shadow-xs flex items-center gap-1">
                      <Percent size={10} strokeWidth={3} />
                      %{indirimOrani} İndirim
                    </div>
                  )}

                  {/* Ürün Görseli */}
                  <Link 
                    href={`/urun/${product.slug || product.id}`} 
                    prefetch={true} 
                    className="block relative aspect-square bg-slate-50 p-3 overflow-hidden"
                  >
                    <SafeProductImage
                      src={product.fotograflar?.[0]}
                      alt={product.ad}
                      fill
                      sizes="(max-width: 768px) 50vw, (max-width: 1200px) 33vw, 20vw"
                      loading="lazy"
                      placeholderIconSize={32}
                      className="object-contain p-2 group-hover:scale-105 transition-transform duration-300"
                    />
                  </Link>

                  {/* Ürün Bilgileri */}
                  <div className="p-3.5 flex flex-col flex-1 justify-between bg-white">
                    <div>
                      {product.marka && (
                        <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider block truncate mb-1">
                          {product.marka}
                        </span>
                      )}
                      <Link 
                        href={`/urun/${product.slug || product.id}`}
                        className="font-display font-bold text-xs sm:text-sm text-slate-800 group-hover:text-brand-red transition-colors line-clamp-2 leading-snug"
                        title={product.ad}
                      >
                        {product.ad}
                      </Link>
                    </div>

                    {/* Fiyat Alanı - Kesinlikle TL */}
                    <div className="mt-3 pt-2.5 border-t border-slate-100 flex flex-col">
                      {indirimliFiyatTL && normalFiyatTL > indirimliFiyatTL && (
                        <span className="text-[11px] text-slate-400 line-through font-body leading-none mb-1">
                          {formatFiyat(normalFiyatTL, 'TRY')}
                        </span>
                      )}
                      <span className="font-display font-black text-brand-red text-sm sm:text-base leading-none">
                        {gecerliFiyatTL > 0 ? formatFiyat(gecerliFiyatTL, 'TRY') : 'Fiyat Sorun'}
                      </span>
                    </div>
                  </div>

                </div>
              </StaggerItem>
            )
          })}
        </StaggerContainer>

      </div>
    </section>
  )
}
