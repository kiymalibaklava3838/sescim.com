import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@supabase/supabase-js'
import { terkedilmisSepetHTML } from '@/lib/email'
import { sendEmail } from '@/lib/send-email'
import { getSiteUrl } from '@/lib/site-url'
import { hydrateProductsWithStorefrontPricing } from '@/lib/cart-pricing-server'

export const dynamic = 'force-dynamic'

const supabaseAdmin = () =>
  createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
    { auth: { autoRefreshToken: false, persistSession: false } }
  )

export async function GET(req: NextRequest) {
  return handleAbandonedCarts(req)
}

export async function POST(req: NextRequest) {
  return handleAbandonedCarts(req)
}

async function handleAbandonedCarts(req: NextRequest) {
  try {
    // Güvenlik: Cron secret veya admin oturum doğrulaması
    const authHeader = req.headers.get('authorization')
    const cronSecret = process.env.CRON_SECRET
    const isAuthorized = cronSecret && authHeader === `Bearer ${cronSecret}`

    // Eğer secret tanımlıysa ve uyuşmuyorsa yetkisiz dön
    if (cronSecret && !isAuthorized) {
      return NextResponse.json({ error: 'Yetkisiz erişim' }, { status: 401 })
    }

    const supabase = supabaseAdmin()
    const baseUrl = getSiteUrl()

    // 2 saat öncesi ile 48 saat öncesi arasındaki sepet kayıtları
    const twoHoursAgo = new Date(Date.now() - 2 * 60 * 60 * 1000).toISOString()
    const fortyEightHoursAgo = new Date(Date.now() - 48 * 60 * 60 * 1000).toISOString()

    // 1. Sepet verilerini çek
    const { data: sepetEntries, error: sepetErr } = await supabase
      .from('sepet')
      .select('user_id, urun_id, adet, created_at')
      .lt('created_at', twoHoursAgo)
      .gt('created_at', fortyEightHoursAgo)

    if (sepetErr || !sepetEntries || sepetEntries.length === 0) {
      return NextResponse.json({
        message: 'Hatırlatılacak terk edilmiş sepet bulunamadı',
        processed: 0,
      })
    }

    // Kullanıcı bazında sepetleri grupla
    const userCartMap = new Map<string, Array<{ urun_id: string; adet: number }>>()
    for (const item of sepetEntries) {
      if (!item.user_id) continue
      const current = userCartMap.get(item.user_id) || []
      current.push({ urun_id: item.urun_id, adet: item.adet })
      userCartMap.set(item.user_id, current)
    }

    let sentCount = 0
    const processedUsers: string[] = []

    for (const [userId, items] of Array.from(userCartMap.entries())) {
      // 2. Kullanıcının son 48 saatte tamamlanmış siparişi var mı kontrol et
      const { data: recentOrders } = await supabase
        .from('siparisler')
        .select('id')
        .eq('user_id', userId)
        .gt('created_at', fortyEightHoursAgo)
        .limit(1)

      if (recentOrders && recentOrders.length > 0) {
        continue // Kullanıcı zaten sipariş vermiş
      }

      // 3. Kullanıcı bilgilerini çek
      const { data: profile } = await supabase
        .from('uye_profiller')
        .select('ad, soyad')
        .eq('user_id', userId)
        .maybeSingle()

      const userName = profile ? `${profile.ad || ''} ${profile.soyad || ''}`.trim() : ''

      // auth.users üzerinden e-posta bul
      const { data: authUser } = await supabase.auth.admin.getUserById(userId)
      const userEmail = authUser?.user?.email

      if (!userEmail) continue

      // 4. Sepetteki ürünlerin canlı vitrin fiyatlarını çek (flas_indirimler, outlet, sescim_fiyatlar dahil)
      const urunIds = items.map((i: any) => i.urun_id)
      const hydratedMap = await hydrateProductsWithStorefrontPricing(urunIds)

      let totalTL = 0
      const formattedUrunler = items
        .map((cartItem: any) => {
          const hp = hydratedMap.get(cartItem.urun_id)
          if (!hp) return null
          const adet = Number(cartItem?.adet) || 1
          const fiyatTL = hp.pricing.effectivePriceTL
          totalTL += fiyatTL * adet
          return {
            ad: hp.ad,
            fiyat: fiyatTL,
            adet,
            fotograf: hp.fotograf || undefined,
          }
        })
        .filter(Boolean) as Array<{ ad: string; fiyat: number; adet: number; fotograf?: string }>

      if (formattedUrunler.length === 0) continue

      // 5. Hatırlatma e-postasını oluştur ve gönder
      const html = terkedilmisSepetHTML({
        ad_soyad: userName || undefined,
        urunler: formattedUrunler,
        toplam_tutar: totalTL,
        sepet_url: `${baseUrl}/sepet`,
        kupon_kodu: 'HOSGELDIN',
      })

      await sendEmail(
        userEmail,
        'Sepetinizde kalan ürünleri sizin için ayırdık! 🎵',
        html
      )

      sentCount++
      processedUsers.push(userEmail)
    }

    return NextResponse.json({
      success: true,
      message: `${sentCount} adet terk edilmiş sepet hatırlatması gönderildi.`,
      processed: sentCount,
      recipients: processedUsers,
    })
  } catch (error: any) {
    console.error('Abandoned cart cron error:', error)
    return NextResponse.json({ error: error.message || 'İşlem başarısız' }, { status: 500 })
  }
}
