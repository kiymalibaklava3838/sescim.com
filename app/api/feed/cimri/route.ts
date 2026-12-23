import { NextResponse } from 'next/server'
import { createAkdagServerClient } from '@/lib/supabase-akdag'
import { createServerSupabaseClient } from '@/lib/supabase-server'
import { getSescimPricingMap } from '@/lib/sescim-pricing'
import { getSiteUrl } from '@/lib/site-url'
import { dovizToTL, getKur } from '@/lib/kur'
import { isQuoteOnlyProduct } from '@/lib/distributor-rules'
import { resolveStock } from '@/lib/product-stock'

export const revalidate = 21600 // 6 saat Edge CDN önbellek (eski: 2 saat → egress azaltmak için 6 saate çıkarıldı)

export async function GET() {
  try {
    const baseUrl = getSiteUrl()
    const supabase = await createAkdagServerClient()
    const sescimDb = await createServerSupabaseClient()
    const kur = await getKur()

    // 1. Akdağ ve Sescim ürünlerini çek
    const [akdagRes, sescimRes] = await Promise.all([
      supabase.from('urunler').select('id, slug, ad, aciklama, kategori, alt_kategori, urun_tipi, fotograflar, fiyat, indirimli_fiyat, para_birimi, stok_durumu, stok_adedi, kritik_stok, marka, model_kodu').limit(10000),
      sescimDb ? sescimDb.from('urunler').select('id, slug, ad, aciklama, kategori:kategori_id, alt_kategori:alt_kategori_id, fotograflar, fiyat, indirimli_fiyat, para_birimi, stok_durumu, stok_adedi, kritik_stok, marka, model_kodu, sescim_fiyat, sescim_indirimli_fiyat, sescim_aktif').limit(5000) : Promise.resolve({ data: [] })
    ])

    const sProducts = (sescimRes.data || []).map((p: any) => ({
      ...p,
      sescim_fiyat: p.sescim_fiyat ?? p.fiyat ?? null,
      sescim_aktif: p.sescim_aktif !== false
    }))
    const aProducts = akdagRes.data || []

    const productMap = new Map<string, any>()
    aProducts.forEach((p: any) => productMap.set(p.id, p))
    sProducts.forEach((p: any) => {
      if (!productMap.has(p.id)) {
        productMap.set(p.id, p)
      } else {
        const existing = productMap.get(p.id)
        productMap.set(p.id, {
          ...existing,
          sescim_fiyat: p.sescim_fiyat ?? existing.sescim_fiyat,
          sescim_indirimli_fiyat: p.sescim_indirimli_fiyat ?? existing.sescim_indirimli_fiyat,
        })
      }
    })
    const products = Array.from(productMap.values())

    const urunIds = products.map((p: any) => p.id)
    const pricingMap = await getSescimPricingMap(urunIds)

    const validProducts = products.filter((p: any) => {
      const pricing = pricingMap.get(p.id)
      const isAktif = pricing ? pricing.sescim_aktif !== false : p.sescim_aktif !== false
      const isFiyatSorunuz = isQuoteOnlyProduct({
        marka: p.marka,
        ad: p.ad,
        fiyat_sorunuz: pricing ? pricing.fiyat_sorunuz : p.fiyat_sorunuz,
        fiyat_acik: pricing?.fiyat_acik ?? p.fiyat_acik ?? false,
      })
      return isAktif && !isFiyatSorunuz
    })

    // Cimri XML formatı
    let xml = '<?xml version="1.0" encoding="UTF-8"?>\n'
    xml += '<products>\n'

    for (const p of validProducts) {
      const pb = p.para_birimi || 'TRY'
      const pricing = pricingMap.get(p.id)

      const normalRaw = pricing?.sescim_fiyat ?? p.sescim_fiyat ?? p.fiyat ?? 0
      const discountedRaw = pricing?.sescim_indirimli_fiyat ?? p.sescim_indirimli_fiyat ?? (p.indirimli_fiyat && p.indirimli_fiyat < (p.fiyat || 0) ? p.indirimli_fiyat : null)

      const indirimPB = pricing?.sescim_indirimli_fiyat_pb || pb
      const normalPriceTL = normalRaw > 0 ? dovizToTL(normalRaw, pb, kur) : 0
      const discountedPriceTL = discountedRaw && discountedRaw > 0 ? dovizToTL(discountedRaw, indirimPB, kur) : null

      const hasDiscount = discountedPriceTL !== null && discountedPriceTL > 0 && normalPriceTL > 0 && discountedPriceTL < normalPriceTL
      const finalPriceTL = hasDiscount ? discountedPriceTL : (normalPriceTL > 0 ? normalPriceTL : (discountedPriceTL || 0))

      if (finalPriceTL <= 0) continue

      const stockInfo = resolveStock({
        stok_durumu: p.stok_durumu,
        stok_adedi: p.stok_adedi,
        kritik_stok: p.kritik_stok,
        sescim_stok: pricing?.sescim_stok,
        sescim_stok_durumu: pricing?.sescim_stok_durumu,
      })
      const isOutOfStock = stockInfo.isTukendi
      const stockStatus = isOutOfStock ? 0 : 1
      const stockQty = isOutOfStock ? 0 : (stockInfo.adet !== null ? stockInfo.adet : 10)
      const link = `${baseUrl}/urun/${encodeURIComponent(p.slug || p.id)}`
      const image = Array.isArray(p.fotograflar) && p.fotograflar[0] ? p.fotograflar[0] : `${baseUrl}/logo.png`
      const brand = p.marka || 'Akdağ Elektronik'
      const model = p.model_kodu || ''
      const barcode = p.barkod || ''
      const categoryHierarchy = [p.kategori, p.alt_kategori, p.urun_tipi].filter(Boolean).join(' > ')
      const shippingFee = finalPriceTL >= 1999 ? '0.00' : '149.00'

      xml += '  <product>\n'
      xml += `    <merchantItemId>${p.id}</merchantItemId>\n`
      xml += `    <productName><![CDATA[${p.ad || ''}]]></productName>\n`
      xml += `    <brand><![CDATA[${brand}]]></brand>\n`
      if (model) xml += `    <model><![CDATA[${model}]]></model>\n`
      if (barcode) xml += `    <barcode>${barcode}</barcode>\n`
      if (categoryHierarchy) xml += `    <categoryHierarchy><![CDATA[${categoryHierarchy}]]></categoryHierarchy>\n`
      xml += `    <pricePlusTax>${finalPriceTL.toFixed(2)}</pricePlusTax>\n`
      if (hasDiscount && normalPriceTL > 0) {
        xml += `    <listPricePlusTax>${normalPriceTL.toFixed(2)}</listPricePlusTax>\n`
      }
      xml += '    <currency>TRY</currency>\n'
      xml += `    <itemUrl>${link}</itemUrl>\n`
      xml += `    <imageUrl>${image}</imageUrl>\n`
      xml += `    <stockStatus>${stockStatus}</stockStatus>\n`
      xml += `    <stockQuantity>${stockQty}</stockQuantity>\n`
      xml += `    <shippingFee>${shippingFee}</shippingFee>\n`
      xml += '  </product>\n'
    }

    xml += '</products>'

    return new NextResponse(xml, {
      status: 200,
      headers: {
        'Content-Type': 'application/xml; charset=utf-8',
        'Cache-Control': 'public, max-age=21600, s-maxage=21600, stale-while-revalidate=86400',
      },
    })
  } catch (e: any) {
    console.error('Cimri feed generation error:', e)
    return new NextResponse(`Cimri feed oluşturma hatası: ${e.message}`, { status: 500 })
  }
}
