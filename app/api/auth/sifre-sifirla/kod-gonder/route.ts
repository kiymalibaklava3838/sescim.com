import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@supabase/supabase-js'
import crypto from 'crypto'
import { rateLimit } from '@/lib/rate-limit'
import { getClientIp } from '@/lib/request-ip'
import { sifreSifirlamaKodHTML } from '@/lib/email'

export const dynamic = 'force-dynamic'

const getSupabaseAdmin = () =>
  createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
    { auth: { autoRefreshToken: false, persistSession: false } }
  )

function hashOtp(userId: string, code: string): string {
  return crypto.createHash('sha256').update(`${userId}:${code}`).digest('hex')
}

async function findUserByEmail(supabaseAdmin: any, email: string) {
  const targetEmail = email.toLowerCase().trim()
  let page = 1
  const perPage = 1000

  while (true) {
    const { data, error } = await supabaseAdmin.auth.admin.listUsers({ page, perPage })
    if (error || !data || !data.users || data.users.length === 0) break
    const match = data.users.find((u: any) => u.email?.toLowerCase().trim() === targetEmail)
    if (match) return match
    if (data.users.length < perPage) break
    page++
  }
  return null
}

export async function POST(req: NextRequest) {
  try {
    const ip = getClientIp(req)
    // IP başına dakikada en fazla 5 kod talebi
    if (!(await rateLimit(`pwd-reset-req:${ip}`, 5, 60_000))) {
      return NextResponse.json(
        { error: 'Çok sık kod talebinde bulunuldu. Lütfen biraz bekleyip tekrar deneyin.' },
        { status: 429 }
      )
    }

    const { email } = await req.json()
    const cleanEmail = (email || '').trim().toLowerCase()

    if (!cleanEmail) {
      return NextResponse.json({ error: 'Lütfen geçerli bir e-posta adresi girin.' }, { status: 400 })
    }

    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
    if (!emailRegex.test(cleanEmail)) {
      return NextResponse.json({ error: 'Lütfen geçerli bir e-posta adresi girin.' }, { status: 400 })
    }

    // E-posta başına 15 dakikada en fazla 5 kod talebi
    if (!(await rateLimit(`pwd-reset-email:${cleanEmail}`, 5, 15 * 60_000))) {
      return NextResponse.json(
        { error: 'Bu e-posta adresi için çok sık kod istendi. Lütfen biraz bekleyin.' },
        { status: 429 }
      )
    }

    const supabaseAdmin = getSupabaseAdmin()
    const user = await findUserByEmail(supabaseAdmin, cleanEmail)

    if (!user) {
      // Güvenlik: Kullanıcı olmasa da başarı döner gibi davran (kullanıcı ifşa koruması)
      return NextResponse.json({
        success: true,
        message: 'Doğrulama kodu e-posta adresinize gönderildi.',
      })
    }

    // Kriptografik olarak güvenli 6 haneli kod üret ve hashle
    const code = crypto.randomInt(100000, 1000000).toString()
    const codeHash = hashOtp(user.id, code)
    const expiresAt = Date.now() + 15 * 60 * 1000 // 15 dakika geçerli

    // Yalnızca sunucunun erişebildiği app_metadata içine hash olarak kaydet
    const existingAppMeta = user.app_metadata || {}
    await supabaseAdmin.auth.admin.updateUserById(user.id, {
      app_metadata: {
        ...existingAppMeta,
        recovery_otp_hash: codeHash,
        recovery_otp_expires_at: expiresAt,
        recovery_otp_attempts: 0,
      },
    })

    // Resend ile Sescim markalı kurumsal HTML e-posta gönder
    const resendApiKey = process.env.RESEND_API_KEY
    if (resendApiKey) {
      const emailHtml = sifreSifirlamaKodHTML({ code, expiresMinutes: 15 })

      const emailRes = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${resendApiKey.trim()}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          from: 'Sescim <info@sescim.com>',
          to: [cleanEmail],
          reply_to: 'info@sescim.com',
          subject: `Sescim - Şifre Sıfırlama Kodunuz: ${code}`,
          html: emailHtml,
        }),
      })

      if (!emailRes.ok) {
        const errJson = await emailRes.json().catch(() => ({}))
        console.error('Resend e-posta gönderim hatası:', errJson)
        return NextResponse.json({ error: 'E-posta gönderilemedi. Lütfen daha sonra tekrar deneyin.' }, { status: 500 })
      }
    } else {
      console.warn('RESEND_API_KEY tanımlı değil; e-posta gönderilemedi.')
    }

    return NextResponse.json({
      success: true,
      message: 'Doğrulama kodu e-posta adresinize gönderildi.',
    })
  } catch (err: any) {
    console.error('Şifre sıfırlama kod gönderme hatası:', err)
    return NextResponse.json({ error: 'Sunucu hatası oluştu.' }, { status: 500 })
  }
}
