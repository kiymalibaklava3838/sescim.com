import { notFound, redirect, permanentRedirect } from 'next/navigation'
import { Phone, Mail, ChevronRight, Bell, ShieldCheck, Truck, CreditCard, Zap } from 'lucide-react'
import DailyDealsTimer from '@/components/DailyDealsTimer'
import CampaignBadge from '@/components/CampaignBadge'
import { BADGE_COLOR_THEMES, DEFAULT_SESCIM_HAFTASI_META, type FlashCampaignMeta } from '@/lib/flash-campaign'
import Link from 'next/link'
import Image from 'next/image'
import ProductImageGallery from '@/components/ProductImageGallery'
import ShareButtons from '@/components/ShareButtons'
import AddToCartButton from '@/components/AddToCartButton'
import ProductPurchasePanel from '@/components/ProductPurchasePanel'
import ProductFavoriteButton from '@/components/ProductFavoriteButton'
import { getProductVariants } from '@/lib/product-variants'
import UrunFiyatGosterge from '@/components/UrunFiyatGosterge'
import type { Metadata } from 'next'
import { getSiteUrl } from '@/lib/site-url'
import { getBreadcrumbs } from '@/lib/categories'
import { getKur, dovizToTL } from '@/lib/kur'
import ProductFaq from '@/components/ProductFaq'
import ProductBadges from '@/components/ProductBadges'
import InstallmentTrigger from '@/components/InstallmentTrigger'

export const revalidate = 1800 // 30 dakika Vercel Edge CDN önbelleği

import { getProductBySlug, getRelatedProducts, getCrossSellProducts, findClosestProductBySlug, getApprovedProductReviews } from '@/lib/product-service'
import { isQuoteOnlyProduct } from '@/lib/distributor-rules'
import { resolveStock } from '@/lib/product-stock'
import { ProductCard } from '@/components/ProductGrid'
import RecentlyViewed from '@/components/RecentlyViewed'
import ProductViewTracker from '@/components/ProductViewTracker'
import StockNotifyButton from '@/components/StockNotifyButton'
import ProductReviews, { parseReviewContent } from '@/components/ProductReviews'
import SmartBundleBuilder from '@/components/SmartBundleBuilder'
import MobileStickyAddToCart from '@/components/MobileStickyAddToCart'

interface Props { params: { slug: string } }

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { data: product } = await getProductBySlug(params.slug)
  if (!product) return { title: 'Ürün Bulunamadı' }

  const url = `${getSiteUrl()}/urun/${product.slug}`
  const brand = product.marka || 'Akdağ Elektronik'
  
  // Arama motorları için zengin ve temiz açıklama (155 karakter)
  const cleanDescription = product.aciklama
    ? product.aciklama.replace(/<[^>]*>?/gm, '').replace(/\s+/g, ' ').trim().slice(0, 155)
    : `${product.ad}, ${brand} distribütör güvencesi ve en iyi fiyat avantajıyla Sescim'de. Hemen inceleyin, hızlı kargo ile güvenle sipariş verin.`

  const image = product.fotograflar?.[0] || `${getSiteUrl()}/og-default.png`

  return {
    title: `${product.ad} Fiyatı ve Özellikleri`,
    description: cleanDescription,
    alternates: { canonical: url },
    openGraph: {
      title: `${product.ad} | Sescim`,
      description: cleanDescription,
      url,
      siteName: 'Sescim',
      locale: 'tr_TR',
      images: [{ url: image, width: 1200, height: 630, alt: product.ad }],
      type: 'website',
    },
    twitter: {
      card: 'summary_large_image',
      title: `${product.ad} | Sescim`,
      description: cleanDescription,
      images: [image],
    },
  }
}

export default async function UrunDetayPage({ params }: Props) {
  const { data: product } = await getProductBySlug(params.slug)
  if (!product) {
    // 1. Akıllı slug eşleştirme: Eski Wix linkleri, ChatGPT veya arama motorlarındaki değişen sluglar
    const matchedSlug = await findClosestProductBySlug(params.slug)
    if (matchedSlug && matchedSlug !== params.slug) {
      permanentRedirect(`/urun/${matchedSlug}`)
    }

    // 2. Tam eşleşen ürün bulunamazsa 404 yerine arama sonuçlarına yönlendir
    const cleanQuery = decodeURIComponent(params.slug).replace(/[-_]+/g, ' ').trim()
    if (cleanQuery.length > 2) {
      redirect(`/arama?q=${encodeURIComponent(cleanQuery)}`)
    }

    notFound()
  }

  // SEO için: Eğer link UUID ile girilmişse ve ürünün bir slug'ı varsa, slug linkine yönlendir (301)
  const isUUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(params.slug)
  if (isUUID && product.slug) {
    redirect(`/urun/${product.slug}`)
  }

  const [related, crossSellData, productVariants] = await Promise.all([
    getRelatedProducts(product.kategori, product.id),
    getCrossSellProducts(
      product.id,
      product.ad,
      product.kategori || '',
      product.alt_kategori || '',
      (product as any).urun_tipi || ''
    ),
    getProductVariants(product.id).catch(() => []),
  ])

  const stockInfo = resolveStock({
    stok_durumu: product.stok_durumu,
    stok_adedi: product.stok_adedi,
    kritik_stok: product.kritik_stok,
    sescim_stok: (product as any).sescim_stok,
    sescim_stok_durumu: (product as any).sescim_stok_durumu,
  })
  const stok = stockInfo.durum
  const base = getSiteUrl()
  const kur = await getKur()
  const pb = product.para_birimi || 'TRY'

  // Fiyat hesaplama (TL)
  const isFiyatAcik = !!(product as any).fiyat_acik
  const isFiyatSorunuz = isQuoteOnlyProduct({
    marka: product.marka,
    ad: product.ad,
    fiyat_sorunuz: !!(product as any).fiyat_sorunuz,
    fiyat_acik: isFiyatAcik,
  })
  ;(product as any).fiyat_sorunuz = isFiyatSorunuz

  // Para birimi ve indirim hesaplama:
  // Flaş indirimler veya outlet TL olarak girildiğinde kur ile çarpılmaz (TRY korunur).
  const indirimPB = (product as any).sescim_indirimli_fiyat_pb || pb
  const rawBasePrice = (product as any).sescim_fiyat ?? product.fiyat ?? 0
  const basePriceTL = (!isFiyatSorunuz && rawBasePrice) ? dovizToTL(rawBasePrice, pb, kur) : 0

  const rawDiscountPrice = (product as any).sescim_indirimli_fiyat ?? product.indirimli_fiyat ?? null
  const discountPriceTL = (!isFiyatSorunuz && rawDiscountPrice) ? dovizToTL(rawDiscountPrice, indirimPB, kur) : null

  const hasDiscount = !isFiyatSorunuz && discountPriceTL !== null && discountPriceTL > 0 && basePriceTL > 0 && discountPriceTL < basePriceTL
  const priceTL = isFiyatSorunuz ? null : (hasDiscount ? discountPriceTL : (basePriceTL > 0 ? basePriceTL : null))

  // Breadcrumb hiyerarşisi
  const breadcrumbs = getBreadcrumbs(product.kategori, product.alt_kategori, product.urun_tipi)

  // Onaylı yorumları, puan ortalamasını ve review listesini merkezi önbellekten çek (çift sorguları önler)
  let aggregateRating: any = undefined
  let reviewsJsonLd: any[] = []
  const approvedReviews = await getApprovedProductReviews(product.id).catch(() => [])

  if (approvedReviews && approvedReviews.length > 0) {
    const totalPuan = approvedReviews.reduce((acc: number, r: any) => acc + (r.puan || 5), 0)
    const avg = Number((totalPuan / approvedReviews.length).toFixed(1))
    aggregateRating = {
      '@type': 'AggregateRating',
      ratingValue: avg,
      reviewCount: approvedReviews.length,
      bestRating: 5,
      worstRating: 1,
    }
    reviewsJsonLd = approvedReviews.map((r: any) => {
      const { cleanYorum } = parseReviewContent(r.yorum || '')
      return {
        '@type': 'Review',
        author: {
          '@type': 'Person',
          name: r.ad_soyad || 'Müşteri',
        },
        datePublished: r.created_at ? new Date(r.created_at).toISOString().split('T')[0] : '2025-01-01',
        reviewRating: {
          '@type': 'Rating',
          ratingValue: r.puan || 5,
          bestRating: 5,
          worstRating: 1,
        },
        reviewBody: cleanYorum || 'Ürün değerlendirmesi',
      }
    })
  }

  const brandName = product.marka || 'Akdağ Elektronik'

  // Google Merchant ve SERP Uyumlu Product Schema
  const realMpn = (product as any).model_kodu && typeof (product as any).model_kodu === 'string' && (product as any).model_kodu.trim()
    ? (product as any).model_kodu.trim()
    : undefined

  const productJsonLd: any = {
    '@context': 'https://schema.org',
    '@type': 'Product',
    name: product.ad,
    description: product.aciklama ? product.aciklama.slice(0, 5000) : product.ad,
    image: product.fotograflar?.length ? product.fotograflar : [`${base}/logo.png`],
    sku: product.id,
    ...(realMpn ? { mpn: realMpn } : {}),
    category: product.kategori,
    brand: {
      '@type': 'Brand',
      name: brandName,
    },
  }

  if (aggregateRating) {
    productJsonLd.aggregateRating = aggregateRating
  }

  if (reviewsJsonLd.length > 0) {
    productJsonLd.review = reviewsJsonLd
  }

  const effectivePrice = (!isFiyatSorunuz && priceTL && priceTL > 0) ? priceTL : 0
  const isAvailable = !isFiyatSorunuz && effectivePrice > 0 && stockInfo.canOrder
  const validFromDate = product.created_at
    ? new Date(product.created_at).toISOString().split('T')[0]
    : '2024-01-01'
  const priceValidUntilDate = new Date(Date.now() + 90 * 24 * 60 * 60 * 1000).toISOString().split('T')[0]

  if (!isFiyatSorunuz && effectivePrice > 0) {
    productJsonLd.offers = {
      '@type': 'Offer',
      price: effectivePrice,
      priceCurrency: 'TRY',
      validFrom: validFromDate,
      priceValidUntil: priceValidUntilDate,
      availability: isAvailable
        ? 'https://schema.org/InStock'
        : 'https://schema.org/OutOfStock',
      url: `${base}/urun/${product.slug}`,
      itemCondition: (product as any).is_outlet ? 'https://schema.org/RefurbishedCondition' : 'https://schema.org/NewCondition',
      seller: {
        '@type': 'Organization',
        name: 'Sescim',
        legalName: 'Mustafa Akdağ - Akdağ Elektronik',
        url: base,
      },
      hasMerchantReturnPolicy: {
        '@type': 'MerchantReturnPolicy',
        applicableCountry: 'TR',
        returnPolicyCategory: 'https://schema.org/MerchantReturnFiniteReturnWindow',
        merchantReturnDays: 14,
        returnMethod: 'https://schema.org/ReturnByMail',
        returnFees: 'https://schema.org/FreeReturn',
        merchantReturnLink: `${base}/iptal-ve-iade`,
      },
      shippingDetails: {
        '@type': 'OfferShippingDetails',
        shippingRate: {
          '@type': 'MonetaryAmount',
          value: effectivePrice >= 1999 ? 0 : 149,
          currency: 'TRY',
        },
        shippingDestination: {
          '@type': 'DefinedRegion',
          addressCountry: 'TR',
        },
        shippingSettingsLink: `${base}/teslimat-ve-kargo`,
        deliveryTime: {
          '@type': 'ShippingDeliveryTime',
          handlingTime: {
            '@type': 'QuantitativeValue',
            minValue: 0,
            maxValue: 1,
            unitCode: 'DAY',
          },
          transitTime: {
            '@type': 'QuantitativeValue',
            minValue: 1,
            maxValue: 3,
            unitCode: 'DAY',
          },
        },
      },
    }
  }

  const hasOffers = !!productJsonLd.offers
  const hasReviews = !!productJsonLd.aggregateRating || (productJsonLd.review && productJsonLd.review.length > 0)

  // Google Rich Results Kuralı: Product şemasında 'offers', 'review' veya 'aggregateRating' en az biri bulunmalıdır.
  // Fiyatı internet satışına açık olmayan (Fiyat Sorunuz) ve henüz yorumu bulunmayan ürünlerde geçersiz Product şeması yerine
  // Google'ın hata vermeyeceği geçerli ItemPage şeması sunulur.
  const schemaJsonLd = (hasOffers || hasReviews) ? productJsonLd : {
    '@context': 'https://schema.org',
    '@type': 'ItemPage',
    name: product.ad,
    description: product.aciklama ? product.aciklama.slice(0, 5000) : product.ad,
    image: product.fotograflar?.length ? product.fotograflar : [`${base}/logo.png`],
    url: `${base}/urun/${product.slug}`,
    mainEntity: {
      '@type': 'Thing',
      name: product.ad,
      description: product.aciklama ? product.aciklama.slice(0, 500) : product.ad,
      category: product.kategori,
      brand: brandName,
    }
  }

  // Google BreadcrumbList Schema (SERP URL Hiyerarşisi için)
  const breadcrumbJsonLd = {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: [
      {
        '@type': 'ListItem',
        position: 1,
        name: 'Ana Sayfa',
        item: base,
      },
      ...breadcrumbs.map((crumb, idx) => ({
        '@type': 'ListItem',
        position: idx + 2,
        name: crumb.name,
        item: `${base}${crumb.href}`,
      })),
      {
        '@type': 'ListItem',
        position: breadcrumbs.length + 2,
        name: product.ad,
        item: `${base}/urun/${product.slug}`,
      },
    ],
  }

  return (
    <div className="min-h-screen pt-4 sm:pt-8 pb-24 w-full overflow-x-clip">
      <ProductViewTracker product={{
        id: product.id,
        slug: product.slug,
        name: product.ad,
        image: product.fotograflar?.[0] || null,
        price: priceTL,
        currency: 'TRY',
        category: product.kategori || product.urun_tipi || product.alt_kategori || null,
        timestamp: Date.now()
      }} />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(schemaJsonLd) }} />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbJsonLd) }} />
      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-6 sm:py-12 w-full min-w-0">
        
        {/* Tam Hiyerarşik Breadcrumb (Madde 1) */}
        <div className="flex flex-wrap items-center gap-y-2 text-slate-500 text-[11px] sm:text-xs font-display font-semibold uppercase tracking-widest mb-6 sm:mb-10 overflow-hidden">
          {breadcrumbs.map((crumb, idx) => (
            <div key={crumb.href} className="flex items-center">
              <Link href={crumb.href} className="hover:text-brand-red transition-colors whitespace-nowrap">
                {crumb.name}
              </Link>
              {idx < breadcrumbs.length - 1 && (
                <ChevronRight size={12} className="mx-2 text-slate-300 flex-shrink-0" />
              )}
            </div>
          ))}
          <ChevronRight size={12} className="mx-2 text-slate-300 flex-shrink-0" />
          <span className="text-slate-600 truncate max-w-[200px] sm:max-w-xs">{product.ad}</span>
        </div>

        <div className="grid md:grid-cols-2 gap-8 lg:gap-16 items-start w-full min-w-0">
          <div className="w-full min-w-0 md:sticky md:top-24 md:self-start">
            <ProductImageGallery images={product.fotograflar || []} alt={product.ad} />
          </div>

          <div className="w-full min-w-0">
            <div className="font-display font-semibold text-xs tracking-widest uppercase text-brand-red mb-3">
              {product.urun_tipi || product.alt_kategori || product.kategori}
            </div>
            <h1 className="font-display font-black text-2xl sm:text-3xl md:text-5xl uppercase text-slate-900 leading-tight mb-3 break-words">{product.ad}</h1>

            {/* Marka Bağlantısı (Amazon / Hepsiburada Stili) */}
            {product.marka && product.marka.trim() && (
              <div className="flex flex-wrap items-center gap-2 mb-4">
                <span className="text-xs font-body text-slate-500">Marka:</span>
                <Link
                  href={`/urunler?marka=${encodeURIComponent(product.marka.trim())}`}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-brand-red/10 border border-slate-200 hover:border-brand-red/30 text-xs font-display font-bold uppercase tracking-wider text-slate-800 hover:text-brand-red transition-all group"
                  title={`${product.marka.trim()} markasına ait tüm ürünleri gör`}
                >
                  <span>{product.marka.trim()}</span>
                  <ChevronRight size={13} className="text-slate-400 group-hover:text-brand-red group-hover:translate-x-0.5 transition-all" />
                </Link>
              </div>
            )}

            <div className="w-12 h-0.5 bg-brand-red mb-4" />

            {/* Ürün Rozetleri & Aciliyet Tetikleyicileri */}
            <div className="mb-4">
              <ProductBadges
                stokAdedi={product.stok_adedi}
                kritikStok={product.kritik_stok ?? 5}
                stokDurumu={stok}
                fiyat={isFiyatSorunuz || (product as any).is_flas_aktif ? undefined : (basePriceTL || undefined)}
                indirimliFiyat={hasDiscount && !(product as any).is_flas_aktif ? (discountPriceTL || undefined) : undefined}
              />
            </div>

            {/* Kampanya / Flaş İndirim Bandı (Varsa) */}
            {hasDiscount && (product as any).is_flas_aktif && (() => {
              const kampanya: FlashCampaignMeta = (product as any).flas_kampanya || DEFAULT_SESCIM_HAFTASI_META
              const theme = BADGE_COLOR_THEMES[kampanya.rozet_rengi] || BADGE_COLOR_THEMES.red
              const discountPct =
                basePriceTL && discountPriceTL && basePriceTL > discountPriceTL
                  ? Math.round(((basePriceTL - discountPriceTL) / basePriceTL) * 100)
                  : null
              const isSescimHaftasi = kampanya.kampanya_tipi === 'sescim_haftasi'
              const isDarkBanner = kampanya.rozet_rengi === 'black'

              return (
                <div
                  className={`mb-4 p-3.5 rounded-xl border shadow-sm flex items-center justify-between gap-3 flex-wrap ${
                    isSescimHaftasi
                      ? 'bg-gradient-to-r from-red-600 via-brand-red to-orange-600 text-white border-red-500/40 shadow-md'
                      : `${theme.bannerBg} ${theme.bannerBorder}`
                  }`}
                >
                  <div className="flex flex-col gap-1.5">
                    <div className="flex items-center gap-2 flex-wrap">
                      <CampaignBadge kampanya={kampanya} discountPercent={discountPct} size="sm" />
                      <span
                        className={`text-xs font-display font-black uppercase tracking-wider ${
                          isSescimHaftasi || isDarkBanner ? 'text-white' : 'text-slate-900'
                        }`}
                      >
                        {kampanya.kampanya_adi}
                      </span>
                    </div>
                    <div
                      className={`text-[11px] font-body ${
                        isSescimHaftasi || isDarkBanner ? 'text-white/85' : 'text-slate-600'
                      }`}
                    >
                      {kampanya.vurgu_metni || 'Bu indirimli fiyattan sipariş için sınırlı süre:'}
                    </div>
                  </div>
                  {kampanya.urun_sayfasinda_sayac !== false && (
                    <DailyDealsTimer targetDate={(product as any).flas_bitis_tarihi || undefined} />
                  )}
                </div>
              )
            })()}

            {/* Fiyat veya Distribütör Fiyat Koruması Kutusu */}
            {isFiyatSorunuz ? (
              <div className="mb-6 p-5 rounded-2xl bg-gradient-to-br from-amber-500/10 via-amber-500/5 to-slate-50 border border-amber-500/30 shadow-xs">
                <div className="flex items-center gap-2 mb-2">
                  <span className="w-2.5 h-2.5 rounded-full bg-amber-500 animate-pulse" />
                  <span className="font-display font-black text-xs uppercase tracking-widest text-amber-800">
                    DİSTRİBÜTÖR SATIŞ KURALI
                  </span>
                </div>
                <h2 className="font-display font-black text-2xl sm:text-3xl text-slate-900 uppercase tracking-tight mb-2">
                  FİYAT TEKLİFİ İÇİN BİZE ULAŞIN
                </h2>
                <p className="text-xs sm:text-sm text-slate-600 font-body leading-relaxed mb-4">
                  Bu ürün, yetkili distribütör satış politikaları gereği internet üzerinde açık fiyat listelenmesine kapalıdır. Güncel stok durumu ve avantajlı distribütör fiyat teklifi almak için satış ekibimizle anında iletişime geçebilirsiniz.
                </p>
                <div className="flex flex-wrap gap-2 pt-2 border-t border-amber-200/60 text-xs font-semibold text-slate-700">
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-white border border-amber-200 rounded-lg">
                    ✓ Orijinal Distribütör Garantili
                  </span>
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-white border border-amber-200 rounded-lg">
                    ✓ Hızlı Sigortalı Teslimat
                  </span>
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-white border border-amber-200 rounded-lg">
                    ✓ Kurumsal Faturalı Satış
                  </span>
                </div>
              </div>
            ) : (
              <>
                {/* Fiyat — client component ile kur dönüşümü */}
                <UrunFiyatGosterge
                  fiyat={rawBasePrice}
                  indirimliFiyat={hasDiscount ? (rawDiscountPrice || undefined) : undefined}
                  paraBirimi={pb}
                  indirimliParaBirimi={indirimPB}
                  fiyatGuncelleme={product.fiyat_guncelleme}
                  urunAdi={product.ad}
                />

                {/* Taksit Seçenekleri Modalı */}
                {priceTL && priceTL > 0 && (
                  <div className="mb-4">
                    <InstallmentTrigger
                      fiyat={priceTL}
                      urunAdi={product.ad}
                    />
                  </div>
                )}
              </>
            )}

            {/* Stok Durumu */}
            <div className="flex items-center gap-2 mb-6">
              <div className={`w-2.5 h-2.5 rounded-full ${stockInfo.isStokta ? 'bg-emerald-500' : stockInfo.isTukendi ? 'bg-red-500' : 'bg-amber-500'}`} />
              <span className="font-body text-sm text-slate-700 font-medium">
                {stockInfo.isSipariseGore ? (
                  'Siparişe Göre Temin Edilir'
                ) : stockInfo.isTukendi ? (
                  'Tükendi'
                ) : stockInfo.isKritik ? (
                  <span className="text-amber-700 font-bold">Son {stockInfo.adet} Adet!</span>
                ) : stockInfo.adet !== null && stockInfo.adet > 20 ? (
                  'Stokta: 20+ Adet'
                ) : stockInfo.adet !== null ? (
                  `Stokta: ${stockInfo.adet} Adet`
                ) : (
                  'Stokta Mevcut'
                )}
              </span>
            </div>

            <p className="font-body text-slate-600 text-sm sm:text-base leading-relaxed mb-8 whitespace-pre-line break-words">{product.aciklama}</p>

            <ShareButtons productName={product.ad} />

            {/* CTA */}
            <div className="border border-slate-200 bg-slate-50 p-4 sm:p-6 space-y-3 mt-8 rounded-2xl shadow-sm w-full min-w-0">
              {isFiyatSorunuz ? (
                <div className="space-y-3">
                  <a
                    href={`https://wa.me/908503053870?text=${encodeURIComponent(
                      `Merhaba, sescim.com'da incelediğim "${product.ad}" ürünü için distribütör özel fiyat teklifi almak istiyorum.\nÜrün Linki: ${getSiteUrl()}/urun/${product.slug}`
                    )}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="w-full flex items-center justify-center gap-2.5 py-3.5 px-6 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-display font-bold uppercase tracking-wider transition-colors shadow-md hover:shadow-lg"
                  >
                    <svg width="18" height="18" viewBox="0 0 24 24" fill="white">
                      <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413z"/>
                    </svg>
                    WhatsApp ile Fiyat Teklifi Al
                  </a>

                  <div className="grid grid-cols-2 gap-3">
                    <a
                      href="tel:+908503053870"
                      className="btn-outline text-xs justify-center py-2.5 rounded-xl"
                    >
                      <Phone size={13} />
                      Satış Hattını Ara
                    </a>
                    <ProductFavoriteButton
                      product={{
                        id: product.id,
                        slug: product.slug,
                        ad: product.ad,
                        kategori: product.kategori,
                        fiyat: rawBasePrice,
                        para_birimi: pb,
                        fotograflar: product.fotograflar || [],
                        indirimli_fiyat: hasDiscount ? rawDiscountPrice : null,
                        stok_durumu: product.stok_durumu,
                        stok_adedi: product.stok_adedi,
                        marka: product.marka,
                        fiyat_sorunuz: isFiyatSorunuz,
                        fiyat_acik: isFiyatAcik,
                        has_variants: productVariants.length > 0,
                      }}
                    />
                  </div>
                </div>
              ) : (rawBasePrice && stockInfo.canOrder) ? (
                <ProductPurchasePanel
                  varyantlar={productVariants}
                  urun={{
                    id: product.id,
                    slug: product.slug,
                    ad: product.ad,
                    kategori: product.kategori,
                    fotograflar: product.fotograflar || [],
                    fiyat: rawBasePrice,
                    indirimli_fiyat: hasDiscount ? rawDiscountPrice : null,
                    indirimli_fiyat_doviz: hasDiscount ? indirimPB : null,
                    para_birimi: pb,
                    stok_adedi: stockInfo.adet,
                    marka: product.marka,
                    fiyat_sorunuz: isFiyatSorunuz,
                    fiyat_acik: isFiyatAcik,
                  }}
                  favoriteProduct={{
                    id: product.id,
                    slug: product.slug,
                    ad: product.ad,
                    kategori: product.kategori,
                    fiyat: rawBasePrice,
                    para_birimi: pb,
                    fotograflar: product.fotograflar || [],
                    indirimli_fiyat: hasDiscount ? rawDiscountPrice : null,
                    stok_durumu: stockInfo.durum,
                    stok_adedi: stockInfo.adet,
                    marka: product.marka,
                    fiyat_sorunuz: isFiyatSorunuz,
                    fiyat_acik: isFiyatAcik,
                    has_variants: productVariants.length > 0,
                  }}
                />
              ) : stockInfo.isTukendi ? (
                <div className="space-y-3">
                  <div className="font-display font-bold text-sm uppercase text-center text-slate-500 tracking-widest py-3 border border-slate-200 bg-white rounded-xl">
                    TÜKENDİ
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <StockNotifyButton urun_id={product.id} urun_ad={product.ad} />
                    <ProductFavoriteButton
                      product={{
                        id: product.id,
                        slug: product.slug,
                        ad: product.ad,
                        kategori: product.kategori,
                        fiyat: (product as any).sescim_fiyat ?? product.fiyat,
                        para_birimi: product.para_birimi,
                        fotograflar: product.fotograflar || [],
                        indirimli_fiyat: (product as any).sescim_indirimli_fiyat ?? null,
                        stok_durumu: product.stok_durumu,
                        stok_adedi: product.stok_adedi,
                        marka: product.marka,
                      }}
                    />
                  </div>
                </div>
              ) : null}

              {/* Ses Uzmanına Danış (WhatsApp) */}
              <a
                href={`https://wa.me/908503053870?text=${encodeURIComponent(
                  `Merhaba, sescim.com'da incelediğim "${product.ad}" ürünü hakkında teknik danışmanlık almak istiyorum.\nÜrün Linki: ${getSiteUrl()}/urun/${product.slug}`
                )}`}
                target="_blank"
                rel="noopener noreferrer"
                className="w-full flex items-center justify-center gap-2 py-3 px-4 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-display font-bold uppercase tracking-wider transition-colors shadow-sm"
              >
                <svg width="18" height="18" viewBox="0 0 24 24" fill="white">
                  <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413z"/>
                </svg>
                Ses Uzmanına Danış (WhatsApp)
              </a>
              
              <div className="grid grid-cols-2 gap-3">
                <a href="tel:+908503053870"
                  className="btn-outline text-xs justify-center py-2.5 rounded-xl">
                  <Phone size={13} />
                  Hızlı Arama
                </a>
                <a href={`mailto:info@sescim.com?subject=${encodeURIComponent(`${product.ad} hakkında bilgi`)}`}
                  className="btn-outline text-xs justify-center py-2.5 rounded-xl">
                  <Mail size={13} />E-posta
                </a>
              </div>

              {/* B2C Güven & Satın Alma Rozetleri */}
              <div className="grid grid-cols-3 gap-2 pt-4 border-t border-slate-200/80 text-[11px] text-slate-600 font-medium">
                <div className="flex items-center gap-1.5 justify-center text-center">
                  <Truck size={15} className="text-brand-red flex-shrink-0" />
                  <span>Hızlı Kargo</span>
                </div>
                <div className="flex items-center gap-1.5 justify-center text-center border-x border-slate-200">
                  <ShieldCheck size={15} className="text-emerald-600 flex-shrink-0" />
                  <span>Distribütör Garantisi</span>
                </div>
                <div className="flex items-center gap-1.5 justify-center text-center">
                  <CreditCard size={15} className="text-brand-red flex-shrink-0" />
                  <span>Taksit İmkanı</span>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Sıkça Birlikte Alınanlar — Akıllı Bundle Motoru */}
        {crossSellData && crossSellData.length > 0 && (
          <SmartBundleBuilder
            mainProduct={{ ...product, has_variants: productVariants.length > 0 } as any}
            accessories={crossSellData as any}
            kur={kur}
          />
        )}

        {/* Benzer ürünler */}
        {related && related.length > 0 && (
          <div className="mt-16 pt-12 border-t border-slate-200">
            <div className="flex items-center gap-3 mb-8">
              <div className="w-8 h-px bg-brand-red" />
              <span className="font-display font-semibold text-xs tracking-[0.3em] uppercase text-brand-red">BENZER ÜRÜNLER</span>
            </div>
            <div className="grid grid-cols-2 md:grid-cols-4 gap-2">
              {related.map((r: any) => (
                <div key={r.id} className="h-full">
                  <ProductCard product={r} />
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Değerlendirmeler / Yorumlar */}
        <ProductReviews urun_id={product.id} initialReviews={approvedReviews} />

        {/* Sıkça Sorulan Sorular & FAQPage Şeması */}
        <ProductFaq productName={product.ad} brandName={brandName} />

        <RecentlyViewed />
      </div>

      {/* Mobilde ekran altına sabitlenen Satın Alma Çubuğu */}
      <MobileStickyAddToCart product={{
        ...product,
        sescim_fiyat: rawBasePrice,
        sescim_indirimli_fiyat: hasDiscount ? rawDiscountPrice : null,
        sescim_indirimli_fiyat_pb: indirimPB,
        has_variants: productVariants.length > 0,
      } as any} />
    </div>
  )
}
