import { NextRequest, NextResponse } from 'next/server'
import { verifyAdminRequest } from '@/lib/admin-api-auth'
import { sendEmail } from '@/lib/send-email'
import { ozelKuponHTML } from '@/lib/email'
import { getSiteUrl } from '@/lib/site-url'

export const dynamic = 'force-dynamic'

function generateUniqueCouponCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
  let suffix = ''
  for (let i = 0; i < 6; i++) {
    suffix += chars[Math.floor(Math.random() * chars.length)]
  }
  return `OZEL${suffix}`
}

export async function POST(
  req: NextRequest,
  context: { params: { id: string } }
) {
  try {
    const auth = await verifyAdminRequest(req)
    if (!auth.ok) {
      return NextResponse.json({ error: auth.error }, { status: auth.status })
    }
    const { db } = auth
    const userId = (context.params?.id || '').trim()

    if (!userId) {
      return NextResponse.json({ error: 'Üye ID zorunludur' }, { status: 400 })
    }

    const body = await req.json().catch(() => ({}))
    const indirimTipi: 'yuzde' | 'sabit' = body.indirim_tipi === 'sabit' ? 'sabit' : 'yuzde'
    const indirimMiktari = Number(body.indirim_miktari)
    const minTutar = body.min_tutar ? Number(body.min_tutar) : null
    const gecerlilikGun = body.gecerlilik_gun ? Math.max(1, Math.min(365, Math.floor(Number(body.gecerlilik_gun)))) : 30
    const sendEmailFlag = body.send_email === true

    if (!Number.isFinite(indirimMiktari) || indirimMiktari <= 0) {
      return NextResponse.json({ error: 'Geçerli bir indirim miktarı giriniz.' }, { status: 400 })
    }
    if (indirimTipi === 'yuzde' && indirimMiktari > 100) {
      return NextResponse.json({ error: 'Yüzde indirim 100\'den büyük olamaz.' }, { status: 400 })
    }

    const rawCode = String(body.kod || '')
      .trim()
      .toUpperCase()
      .replace(/[^A-Z0-9_-]/g, '')
    const code = rawCode || generateUniqueCouponCode()

    const validUntil = new Date(Date.now() + gecerlilikGun * 86400000).toISOString()
    const aciklama =
      String(body.aciklama || '').trim() || 'Size özel tanımlanmış tek kullanımlık indirim kuponu.'

    // Üye bilgisini çek (e-posta ve WhatsApp metni için)
    const [authUserRes, profileRes] = await Promise.all([
      db.auth.admin.getUserById(userId).catch(() => ({ data: { user: null } })),
      db.from('uye_profiller').select('ad, soyad, email').or(`user_id.eq.${userId},id.eq.${userId}`).maybeSingle(),
    ])
    const memberEmail = (authUserRes?.data?.user?.email || profileRes.data?.email || '').trim()
    const memberName = (
      authUserRes?.data?.user?.user_metadata?.full_name ||
      `${profileRes.data?.ad || ''} ${profileRes.data?.soyad || ''}`
    ).trim()

    // 1. Kuponu `kuponlar` tablosuna ekle
    const insertPayload: Record<string, any> = {
      kod: code,
      indirim_tipi: indirimTipi,
      indirim_miktari: indirimMiktari,
      min_tutar: minTutar && minTutar > 0 ? minTutar : null,
      max_kullanim: 1,
      kullanim_sayisi: 0,
      gecerlilik_tarihi: validUntil,
      aktif: true,
      ozel_mi: true,
      aciklama,
    }

    let { data: couponRow, error: couponErr } = await db
      .from('kuponlar')
      .insert(insertPayload)
      .select()
      .single()

    if (couponErr && (couponErr.code === '42703' || couponErr.message?.includes('kategori'))) {
      const retryPayload = { ...insertPayload }
      delete retryPayload.kategori
      const retry = await db.from('kuponlar').insert(retryPayload).select().single()
      couponRow = retry.data
      couponErr = retry.error
    }

    if (couponErr || !couponRow) {
      const isDup =
        couponErr?.code === '23505' || String(couponErr?.message || '').toLowerCase().includes('duplicate')
      return NextResponse.json(
        { error: isDup ? `"${code}" kupon kodu zaten mevcut.` : couponErr?.message || 'Kupon oluşturulamadı.' },
        { status: isDup ? 409 : 500 }
      )
    }

    // 2. `kullanici_kuponlari` tablosuna tanımla
    const { error: assignErr } = await db.from('kullanici_kuponlari').insert({
      user_id: userId,
      kupon_id: couponRow.id,
      kupon_kodu: code,
      kullanildi: false,
    })

    if (assignErr) {
      // Eski şemalarda `kullanildi` kolonu olmayabilir, onsuz tekrar dene
      if (assignErr.code === '42703') {
        await db.from('kullanici_kuponlari').insert({
          user_id: userId,
          kupon_id: couponRow.id,
          kupon_kodu: code,
        })
      } else {
        console.warn('[uyeler/[id]/kupon] kullanici_kuponlari insert uyarısı:', assignErr.message)
      }
    }

    const discountLabel =
      indirimTipi === 'yuzde'
        ? `%${indirimMiktari} indirim`
        : `${indirimMiktari.toLocaleString('tr-TR')} TL indirim`
    const minText = minTutar && minTutar > 0 ? ` (${minTutar.toLocaleString('tr-TR')} TL ve üzeri alışverişlerde)` : ''
    const validDateTr = new Date(validUntil).toLocaleDateString('tr-TR')
    const siteUrl = getSiteUrl()

    const whatsappText = [
      memberName ? `Merhaba ${memberName},` : 'Merhaba,',
      `Sescim.com'dan size özel *${discountLabel}* kuponu tanımladık!`,
      `🎟️ *Kupon Kodu:* ${code}`,
      `📝 ${aciklama}${minText}`,
      `⏳ *Son Kullanım:* ${validDateTr}`,
      `🛒 Hemen kullan: ${siteUrl}/sepet?kupon=${encodeURIComponent(code)}`,
    ].join('\n')

    let emailSent = false
    if (sendEmailFlag && memberEmail && memberEmail.includes('@')) {
      try {
        const html = ozelKuponHTML({
          ad_soyad: memberName || undefined,
          kod: code,
          indirim_etiketi: discountLabel,
          aciklama,
          min_tutar_metni: minText,
          son_kullanim_tarihi: validDateTr,
          sepet_url: `${siteUrl}/sepet?kupon=${encodeURIComponent(code)}`,
        })
        await sendEmail(
          memberEmail,
          `Size Özel ${discountLabel} Kuponunuz: ${code} | sescim.com`,
          html
        )
        emailSent = true
      } catch (mailErr) {
        console.warn('[uyeler/[id]/kupon] e-posta gönderilemedi:', mailErr)
      }
    }

    return NextResponse.json({
      success: true,
      coupon: couponRow,
      whatsappText,
      emailSent,
    })
  } catch (err: any) {
    console.error('[admin/uyeler/[id]/kupon] POST hata:', err)
    return NextResponse.json({ error: err?.message || 'Sunucu hatası' }, { status: 500 })
  }
}
