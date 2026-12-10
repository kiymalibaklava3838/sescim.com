/**
 * Sescim.com - Merkezi Stok ve Tedarik Çözümleyici (Product Stock Engine)
 *
 * İş Kuralı:
 * 1. Ana ürün kataloğu ve ana fiziksel stok Akdağ Elektronik veritabanında tutulur (örn: 8 adet).
 * 2. Sescim admini dilerse Sescim mağazasına özel bir stok ayırabilir (sescim_stok, örn: 5 adet).
 * 3. Sescim'e özel stok girildiğinde:
 *    - Sescim frontend'i, sepeti, ödeme kontrolü ve XML feed'leri 5 adedi baz alır.
 *    - Akdağ Elektronik ana veritabanındaki stok (8 adet) KESİNLİKLE değiştirilmez, korunur.
 * 4. Sescim stoğu girilmemişse (null ise):
 *    - Akdağ veritabanındaki stok_durumu ve stok_adedi varsayılan olarak kullanılır.
 * 5. Stok Durumları:
 *    - 'stokta': Normal stoklu ürün. Tükendiğinde veya sescim_stok <= 0 olduğunda 'tukendi' olur.
 *    - 'siparise_gore': Siparişe göre temin edilen ürün. Adet 0 olsa bile 'Tükendi' YAZMAZ, sipariş edilebilir.
 *    - 'tukendi': Stok tükenmiş, sipariş verilemez.
 */

export interface ResolvedStock {
  durum: 'stokta' | 'siparise_gore' | 'tukendi'
  status: 'stokta' | 'siparise_gore' | 'tukendi'
  adet: number | null
  isTukendi: boolean
  isSipariseGore: boolean
  isStokta: boolean
  isKritik: boolean
  canOrder: boolean
  isOrderable: boolean
  badgeLabel: string
  badgeColor: 'emerald' | 'amber' | 'slate' | 'rose'
}

export function resolveStock(product: {
  stok_durumu?: string | null
  stok_adedi?: number | null
  stok_miktari?: number | null
  stok?: number | null
  kritik_stok?: number | null
  sescim_stok?: number | null
  sescim_stok_durumu?: string | null
}): ResolvedStock {
  // 1. Sescim'e özel atanmış stok var mı? (null, undefined veya boş string değilse)
  const rawSescimStok = product.sescim_stok
  const hasSescimStok = rawSescimStok !== null && 
                        rawSescimStok !== undefined && 
                        rawSescimStok !== ('' as any) && 
                        !isNaN(Number(rawSescimStok))
  const sescimAdet = hasSescimStok ? Number(rawSescimStok) : null

  // 2. Ham durumları normalize et
  const rawSescimDurum = product.sescim_stok_durumu ? String(product.sescim_stok_durumu).toLowerCase().trim() : null
  const rawAkdagDurum = (product.stok_durumu || 'stokta').toLowerCase().trim()
  
  const isSescimTukendi = 
    rawSescimDurum === 'tukendi' || 
    rawSescimDurum === 'tükendi'

  const isSescimSipariseGore = 
    rawSescimDurum === 'siparise_gore' || 
    rawSescimDurum === 'siparise-gore' || 
    rawSescimDurum === 'siparişe göre' || 
    rawSescimDurum === 'siparise gore'

  const isAkdagSipariseGore = 
    rawAkdagDurum === 'siparise_gore' || 
    rawAkdagDurum === 'siparise-gore' || 
    rawAkdagDurum === 'siparişe göre' || 
    rawAkdagDurum === 'siparise gore'

  const isAkdagTukendi = 
    rawAkdagDurum === 'tukendi' || 
    rawAkdagDurum === 'tükendi'

  let durum: 'stokta' | 'siparise_gore' | 'tukendi' = 'stokta'
  let adet: number | null = null

  // Sescim admininin özel ayarı (Öncelikli kontrol)
  if (isSescimTukendi || (hasSescimStok && sescimAdet! <= 0)) {
    // Sescim admini tükendi olarak işaretlemiş veya kota 0 verilmiş
    durum = 'tukendi'
    adet = hasSescimStok ? Math.max(0, sescimAdet!) : 0
  } else if (hasSescimStok) {
    // Sescim'e özel ayrılan stok adedi pozitif
    adet = Math.max(0, sescimAdet!)
    if (isSescimSipariseGore) {
      durum = 'siparise_gore'
    } else {
      durum = 'stokta'
    }
  } else if (isSescimSipariseGore) {
    durum = 'siparise_gore'
    const rawAdet = product.stok_adedi ?? (product as any).stok_miktari ?? (product as any).stok
    adet = rawAdet !== null && rawAdet !== undefined && rawAdet !== '' && !isNaN(Number(rawAdet)) ? Number(rawAdet) : null
  } else {
    // Sescim'e özel stok veya durum girilmemiş -> Akdağ ortak stoğu geçerlidir
    const rawAdet = product.stok_adedi ?? (product as any).stok_miktari ?? (product as any).stok
    adet = rawAdet !== null && rawAdet !== undefined && rawAdet !== '' && !isNaN(Number(rawAdet)) ? Number(rawAdet) : null

    if (isAkdagTukendi) {
      durum = 'tukendi'
    } else if (isAkdagSipariseGore) {
      durum = 'siparise_gore'
      // Siparişe göre ürünlerde adet 0 olsa dahi bu 'tükendi' DEĞİLDİR, sipariş verilebilir
    } else {
      // Durum 'stokta' olarak işaretli ama adet 0 veya negatif ise fiilen tükenmiştir
      if (adet !== null && adet <= 0) {
        durum = 'tukendi'
      } else {
        durum = 'stokta'
      }
    }
  }

  const isTukendi = durum === 'tukendi'
  const isSipariseGore = durum === 'siparise_gore'
  const isStokta = durum === 'stokta'
  const canOrder = !isTukendi // Stokta veya Siparişe Göre ise sipariş edilebilir

  const kritikEşik = product.kritik_stok ?? 5
  const isKritik = isStokta && adet !== null && adet > 0 && adet <= kritikEşik

  let badgeLabel = 'Stokta'
  let badgeColor: 'emerald' | 'amber' | 'slate' | 'rose' = 'emerald'

  if (isTukendi) {
    badgeLabel = 'Tükendi'
    badgeColor = 'slate'
  } else if (isSipariseGore) {
    badgeLabel = 'Siparişe Göre'
    badgeColor = 'amber'
  } else if (isKritik) {
    badgeLabel = `Son ${adet} Adet`
    badgeColor = 'amber'
  } else if (adet !== null && adet > 20) {
    badgeLabel = 'Stokta (20+ Adet)'
  } else if (adet !== null && adet > 0) {
    badgeLabel = `Stokta (${adet} Adet)`
  }

  return {
    durum,
    status: durum,
    adet,
    isTukendi,
    isSipariseGore,
    isStokta,
    isKritik,
    canOrder,
    isOrderable: canOrder,
    badgeLabel,
    badgeColor
  }
}

/**
 * Sipariş tamamlandığında Sescim akıllı stok kuralını uygular:
 * - Sescim'de özel stok (sescim_stok !== null) girilmişse: Yalnızca Sescim özel stoğunu düşer (Akdağ stoğuna dokunmaz).
 * - Sescim'de özel stok girilmemişse (sescim_stok === null -> Ortak Stok): Yeni sescim_stok satırı AÇMAZ;
 *   doğrudan Akdağ Elektronik ana stoğunu (apply_stock_change RPC) atomik olarak düşer.
 */
export async function deductSescimStock(
  sescimDb: any,
  product: { id: string; stok_adedi?: number | null },
  adet: number,
  referansNo?: string | null
) {
  if (!sescimDb || !product?.id || adet <= 0) return

  const { data: sf, error: sfErr } = await sescimDb
    .from('sescim_fiyatlar')
    .select('urun_id, sescim_stok, sescim_stok_durumu')
    .eq('urun_id', product.id)
    .maybeSingle()

  if (sfErr) {
    throw new Error(`[deductSescimStock] sescim_fiyatlar okunamadı: ${sfErr.message}`)
  }

  const hasCustomSescimStock =
    sf &&
    sf.sescim_stok !== null &&
    sf.sescim_stok !== undefined &&
    !isNaN(Number(sf.sescim_stok))

  if (hasCustomSescimStock) {
    // AYRI ÖZEL STOK MODU: Yalnızca Sescim özel stoğunu düş (Akdağ ana stoğuna dokunma)
    const { error: rpcErr } = await sescimDb.rpc('deduct_sescim_stock', {
      p_urun_id: product.id,
      p_adet: adet,
    })
    if (!rpcErr) return

    const yeniStok = Math.max(0, Number(sf.sescim_stok) - adet)
    const yeniDurum = yeniStok <= 0 ? 'tukendi' : (sf.sescim_stok_durumu === 'tukendi' ? 'stokta' : (sf.sescim_stok_durumu || 'stokta'))

    const { error } = await sescimDb
      .from('sescim_fiyatlar')
      .upsert(
        {
          urun_id: product.id,
          sescim_stok: yeniStok,
          sescim_stok_durumu: yeniDurum,
          updated_at: new Date().toISOString(),
        },
        { onConflict: 'urun_id' }
      )
    if (error && error.code !== 'PGRST204') {
      throw new Error(`[deductSescimStock] DB yazma hatası: ${error.message}`)
    }
    return
  }

  // ORTAK STOK MODU (sescim_stok === null): Doğrudan Akdağ Elektronik ana deposundan düş
  const akdagUrl = process.env.NEXT_PUBLIC_AKDAG_SUPABASE_URL
  const akdagKey = process.env.AKDAG_SERVICE_ROLE_KEY
  if (!akdagUrl || !akdagKey) {
    console.warn('[deductSescimStock] Ortak stok düşümü için AKDAG_SERVICE_ROLE_KEY tanımlı değil.')
    return
  }

  const { createClient } = await import('@supabase/supabase-js')
  const akdagDb = createClient(akdagUrl, akdagKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  })

  const { error: akdagRpcErr } = await akdagDb.rpc('apply_stock_change', {
    p_urun_id: product.id,
    p_delta: -Math.abs(adet),
    p_kaynak: 'sescim_online',
    p_referans_no: referansNo || null,
    p_aciklama: 'Sescim.com Online Satış (Ortak Stok)',
    p_user_id: null,
  })

  if (akdagRpcErr) {
    // RPC henüz kurulmadıysa güvenli fallback
    const { data: u } = await akdagDb
      .from('urunler')
      .select('stok_adedi, stok_durumu')
      .eq('id', product.id)
      .single()

    if (u && typeof u.stok_adedi === 'number') {
      const yeni = Math.max(0, u.stok_adedi - adet)
      const yeniDurum = u.stok_durumu === 'siparise_gore' ? 'siparise_gore' : (yeni <= 0 ? 'tukendi' : 'stokta')
      await akdagDb
        .from('urunler')
        .update({ stok_adedi: yeni, stok_durumu: yeniDurum, updated_at: new Date().toISOString() })
        .eq('id', product.id)
    }
  }
}

/**
 * İptal edilen siparişlerde Sescim akıllı stok kuralına göre stoğu geri iade eder:
 * - Özel Sescim stoğu varsa Sescim'e iade eder.
 * - Ortak stok kullanılıyorsa (sescim_stok === null) Akdağ ana stoğuna geri iade eder.
 */
export async function restoreSescimStock(
  sescimDb: any,
  urunId: string,
  adet: number,
  referansNo?: string | null
) {
  if (!sescimDb || !urunId || adet <= 0) return

  try {
    const { data: sf } = await sescimDb
      .from('sescim_fiyatlar')
      .select('sescim_stok, sescim_stok_durumu')
      .eq('urun_id', urunId)
      .maybeSingle()

    if (sf && typeof sf.sescim_stok === 'number') {
      const yeniStok = sf.sescim_stok + adet
      const yeniDurum = yeniStok > 0 && sf.sescim_stok_durumu === 'tukendi' ? 'stokta' : sf.sescim_stok_durumu

      await sescimDb
        .from('sescim_fiyatlar')
        .update({
          sescim_stok: yeniStok,
          sescim_stok_durumu: yeniDurum,
          updated_at: new Date().toISOString(),
        })
        .eq('urun_id', urunId)
      return
    }

    // Ortak stok modu -> Akdağ ana deposuna geri ekle
    const akdagUrl = process.env.NEXT_PUBLIC_AKDAG_SUPABASE_URL
    const akdagKey = process.env.AKDAG_SERVICE_ROLE_KEY
    if (!akdagUrl || !akdagKey) return

    const { createClient } = await import('@supabase/supabase-js')
    const akdagDb = createClient(akdagUrl, akdagKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    })

    const { error: rpcErr } = await akdagDb.rpc('apply_stock_change', {
      p_urun_id: urunId,
      p_delta: Math.abs(adet),
      p_kaynak: 'iade_iptal',
      p_referans_no: referansNo || null,
      p_aciklama: 'Sescim.com Sipariş İptali / İade (Ortak Stok)',
      p_user_id: null,
    })

    if (rpcErr) {
      const { data: u } = await akdagDb
        .from('urunler')
        .select('stok_adedi, stok_durumu')
        .eq('id', urunId)
        .single()
      if (u && typeof u.stok_adedi === 'number') {
        const yeni = u.stok_adedi + adet
        await akdagDb
          .from('urunler')
          .update({
            stok_adedi: yeni,
            stok_durumu: u.stok_durumu === 'siparise_gore' ? 'siparise_gore' : (yeni > 0 ? 'stokta' : 'tukendi'),
            updated_at: new Date().toISOString(),
          })
          .eq('id', urunId)
      }
    }
  } catch (err) {
    console.error('[restoreSescimStock] Hata:', err)
  }
}
