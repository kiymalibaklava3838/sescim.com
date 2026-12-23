import { createAdminDb, createAkdagAdminDb } from '@/lib/admin-api-auth'
import { isQuoteOnlyProduct } from '@/lib/distributor-rules'
import { dovizToTL, getKur, type KurData } from '@/lib/kur'
import { resolveStock, type ResolvedStock } from '@/lib/product-stock'
import { getSescimPricingMap } from '@/lib/sescim-pricing'

export interface ComputedStorefrontPrice {
  pb: string
  aktifFiyat: number
  normalFiyatTL: number
  indirimliFiyatTL: number | null
  indirimPB: string
  hasDiscount: boolean
  effectivePriceTL: number
}

export interface HydratedCartProduct {
  id: string
  slug: string
  ad: string
  kategori: string
  marka: string | null
  fotograf: string
  fiyat_doviz: number
  para_birimi: string
  indirimli_fiyat_doviz: number | null
  indirimli_fiyat_pb: string | null
  pricing: ComputedStorefrontPrice
  stock: ResolvedStock
  quoteOnly: boolean
  sescimAktif: boolean
  fiyatSorunuz: boolean
  fiyatAcik: boolean
  hasVariants: boolean
  flasKampanya?: any
}

/**
 * Vitrin (`components/ProductGrid.tsx`) ile birebir aynı TL birim fiyat çözümleyici.
 * Döviz baz ürün + TRY flaş indirim / outlet / sescim_fiyatlar birleşiminde yanlış kur çarpımını önler.
 */
export function computeStorefrontUnitPriceTL(
  params: {
    para_birimi?: string | null
    fiyat?: number | null
    indirimli_fiyat?: number | null
    sescim_fiyat?: number | null
    sescim_indirimli_fiyat?: number | null
    sescim_indirimli_fiyat_pb?: string | null
  },
  kur: KurData
): ComputedStorefrontPrice {
  const pb = params.para_birimi || 'TRY'
  const rawAktif = params.sescim_fiyat ?? params.fiyat ?? 0
  const aktifFiyat = Number(rawAktif) || 0
  const rawNormalTL = aktifFiyat > 0 ? dovizToTL(aktifFiyat, pb, kur) : 0

  const rawIndirim = params.sescim_indirimli_fiyat ?? params.indirimli_fiyat ?? null
  const indirimPB = params.sescim_indirimli_fiyat_pb || pb
  const rawIndirimTL =
    rawIndirim !== null && rawIndirim !== undefined && Number(rawIndirim) > 0
      ? dovizToTL(Number(rawIndirim), indirimPB, kur)
      : null

  const hasDiscount =
    rawIndirimTL !== null &&
    rawNormalTL > 0 &&
    rawIndirimTL > 0 &&
    rawIndirimTL < rawNormalTL

  const normalFiyatTL = Math.ceil(rawNormalTL)
  const indirimliFiyatTL = hasDiscount && rawIndirimTL !== null ? Math.ceil(rawIndirimTL) : null
  const effectivePriceTL = hasDiscount && indirimliFiyatTL !== null ? indirimliFiyatTL : normalFiyatTL

  return {
    pb,
    aktifFiyat,
    normalFiyatTL,
    indirimliFiyatTL,
    indirimPB,
    hasDiscount,
    effectivePriceTL,
  }
}

/**
 * Verilen ürün ID'lerini Akdağ + Sescim DB + `getSescimPricingMap` (sescim_fiyatlar, aktif flas_indirimler,
 * aktif outlet_urunler) üzerinden canlı vitrin fiyatı ve stok bilgisiyle zenginleştirir.
 */
export async function hydrateProductsWithStorefrontPricing(
  urunIds: string[]
): Promise<Map<string, HydratedCartProduct>> {
  const result = new Map<string, HydratedCartProduct>()
  const uniqueIds = Array.from(new Set(urunIds.filter(Boolean)))
  if (uniqueIds.length === 0) return result

  const db = createAdminDb()
  const akdagDb = createAkdagAdminDb()

  const [akdagRes, sescimRes, pricingMap, kur] = await Promise.all([
    akdagDb
      .from('urunler')
      .select('id, slug, ad, kategori, marka, fotograflar, fiyat, para_birimi, stok_adedi, stok_durumu, kritik_stok')
      .in('id', uniqueIds),
    db
      .from('urunler')
      .select('id, slug, ad, kategori_id, marka, fotograflar, fiyat, indirimli_fiyat, para_birimi, stok_adedi, stok_durumu, kritik_stok, sescim_fiyat, sescim_indirimli_fiyat')
      .in('id', uniqueIds),
    getSescimPricingMap(uniqueIds),
    getKur(),
  ])

  const akdagMap = new Map<string, any>((akdagRes.data || []).map((p: any) => [p.id, p]))
  const sescimMap = new Map<string, any>((sescimRes.data || []).map((p: any) => [p.id, p]))

  for (const id of uniqueIds) {
    const akdag = akdagMap.get(id)
    const sescim = sescimMap.get(id)
    if (!akdag && !sescim) continue

    const base = akdag || sescim
    const sp = pricingMap.get(id)

    const mergedSescimFiyat =
      sp?.sescim_fiyat !== null && sp?.sescim_fiyat !== undefined
        ? sp.sescim_fiyat
        : sescim?.sescim_fiyat !== null && sescim?.sescim_fiyat !== undefined
          ? Number(sescim.sescim_fiyat)
          : null

    const mergedIndirimliFiyat =
      sp?.sescim_indirimli_fiyat !== null && sp?.sescim_indirimli_fiyat !== undefined
        ? sp.sescim_indirimli_fiyat
        : sescim?.sescim_indirimli_fiyat !== null && sescim?.sescim_indirimli_fiyat !== undefined
          ? Number(sescim.sescim_indirimli_fiyat)
          : sescim?.indirimli_fiyat !== null && sescim?.indirimli_fiyat !== undefined
            ? Number(sescim.indirimli_fiyat)
            : null

    const mergedIndirimliPB =
      sp?.sescim_indirimli_fiyat !== null && sp?.sescim_indirimli_fiyat !== undefined
        ? sp.sescim_indirimli_fiyat_pb || null
        : null

    const pricing = computeStorefrontUnitPriceTL(
      {
        para_birimi: base.para_birimi || 'TRY',
        fiyat: base.fiyat,
        indirimli_fiyat: sescim?.indirimli_fiyat ?? null,
        sescim_fiyat: mergedSescimFiyat,
        sescim_indirimli_fiyat: mergedIndirimliFiyat,
        sescim_indirimli_fiyat_pb: mergedIndirimliPB,
      },
      kur
    )

    const stock = resolveStock({
      stok_durumu: base.stok_durumu,
      stok_adedi: base.stok_adedi,
      kritik_stok: base.kritik_stok,
      sescim_stok: sp?.sescim_stok,
      sescim_stok_durumu: sp?.sescim_stok_durumu,
    })

    const fiyatSorunuz = !!sp?.fiyat_sorunuz
    const fiyatAcik = !!sp?.fiyat_acik
    const quoteOnly = isQuoteOnlyProduct({
      marka: base.marka,
      ad: base.ad,
      fiyat_sorunuz: fiyatSorunuz,
      fiyat_acik: fiyatAcik,
    })

    const photos =
      Array.isArray(base.fotograflar) && base.fotograflar.length > 0
        ? base.fotograflar
        : Array.isArray(sescim?.fotograflar)
          ? sescim.fotograflar
          : []

    result.set(id, {
      id,
      slug: base.slug || sescim?.slug || id,
      ad: base.ad || sescim?.ad || 'Ürün',
      kategori: base.kategori || base.kategori_id || sescim?.kategori_id || '',
      marka: base.marka || sescim?.marka || null,
      fotograf: photos[0] || '',
      fiyat_doviz: pricing.aktifFiyat,
      para_birimi: pricing.pb,
      indirimli_fiyat_doviz: pricing.hasDiscount ? mergedIndirimliFiyat : null,
      indirimli_fiyat_pb: pricing.hasDiscount ? mergedIndirimliPB || pricing.pb : null,
      pricing,
      stock,
      quoteOnly,
      sescimAktif: sp ? sp.sescim_aktif !== false : true,
      fiyatSorunuz,
      fiyatAcik,
      hasVariants: !!sp?.has_variants,
      flasKampanya: sp?.flas_kampanya ?? null,
    })
  }

  return result
}
