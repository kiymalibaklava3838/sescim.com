import { NextRequest, NextResponse } from 'next/server'
import { NO_STORE_HEADERS, verifyAdminRequest } from '@/lib/admin-api-auth'
import { aggregateMemberOrderStats } from '@/lib/order-accounting'

export const dynamic = 'force-dynamic'
export const revalidate = 0
export const fetchCache = 'force-no-store'

export async function GET(req: NextRequest) {
  try {
    // 1. Yetki Kontrolü
    const auth = await verifyAdminRequest(req)
    if (!auth.ok) {
      return NextResponse.json({ error: auth.error }, { status: auth.status })
    }
    const { db } = auth

    // 2. Auth Kullanıcılarını sayfalı çek (1000+ üye kırpılmasını önler)
    const fetchAllAuthUsers = async (): Promise<any[]> => {
      const all: any[] = []
      const perPage = 1000
      for (let page = 1; page <= 10; page++) {
        try {
          const res = await db.auth.admin.listUsers({ page, perPage })
          if (res?.error) {
            console.warn(`[admin/uyeler] Auth listUsers sayfa ${page} uyarısı:`, res.error)
            break
          }
          const batch = res?.data?.users || []
          all.push(...batch)
          if (batch.length < perPage) break
        } catch (e) {
          console.warn(`[admin/uyeler] Auth listUsers sayfa ${page} hatası:`, e)
          break
        }
      }
      return all
    }

    // 3. Aktif Supabase Auth Kullanıcıları, Üye Profilleri ve Siparişleri Paralel Çek
    const [authUsers, uyeProfillerRes, legacyProfilesRes, ordersRes] = await Promise.all([
      fetchAllAuthUsers(),
      db.from('uye_profiller').select('*'),
      db.from('profiles').select('*'),
      db
        .from('siparisler')
        .select('id, user_id, email, toplam_tutar, durum, odeme_durumu, created_at')
        .neq('durum', 'odeme_bekliyor')
        .limit(5000),
    ])

    const authUserMap = new Map<string, any>()
    for (const u of authUsers) {
      if (u.id) authUserMap.set(u.id, u)
    }

    // Profil Haritası (user_id -> profil): Önce profiles, sonra asıl kaynak uye_profiller ile üzerine yaz
    const profileMap = new Map<string, any>()
    for (const p of legacyProfilesRes.data || []) {
      if (p.id) profileMap.set(p.id, p)
      if (p.user_id) profileMap.set(p.user_id, p)
    }
    for (const p of uyeProfillerRes.data || []) {
      if (p.user_id) profileMap.set(p.user_id, p)
      if (p.id) profileMap.set(p.id, p)
    }

    // O(N) tekilleştirilmiş sipariş muhasebesi (iptal/iade/ödeme hatası net satıştan ve harcamadan düşülür)
    const { getSummary } = aggregateMemberOrderStats(ordersRes.data || [])

    // 4. Tüm Kaynaklardaki Kullanıcı ID'lerini Birleştir (Auth + uye_profiller + profiles)
    const allUserIds = new Set<string>([
      ...authUsers.map((u: any) => u.id),
      ...(uyeProfillerRes.data || []).map((p: any) => p.user_id || p.id).filter(Boolean),
      ...(legacyProfilesRes.data || []).map((p: any) => p.id || p.user_id).filter(Boolean),
    ])

    const users = Array.from(allUserIds).map((id) => {
      const authUser = authUserMap.get(id)
      const profile = profileMap.get(id)
      const meta = authUser?.user_metadata || {}

      const profileName = profile ? `${profile.ad || ''} ${profile.soyad || ''}`.trim() : ''
      const fullName = (
        meta.full_name ||
        meta.name ||
        profileName ||
        meta.ad_soyad ||
        ''
      ).trim()

      const phone = (meta.phone || meta.telefon || profile?.telefon || '').trim()
      const email = (authUser?.email || profile?.email || '').trim().toLowerCase()

      const summary = getSummary(id, email)

      return {
        id,
        email: email || '—',
        created_at: authUser?.created_at || profile?.created_at || new Date().toISOString(),
        last_sign_in_at: authUser?.last_sign_in_at || null,
        ad_soyad: fullName || '—',
        telefon: phone || '—',
        user_metadata: {
          full_name: fullName || '—',
          phone: phone || '—',
        },
        siparis_sayisi: summary.completedCount,
        iptal_iade_sayisi: summary.cancelledCount,
        bekleyen_siparis_sayisi: summary.pendingCount,
        toplam_harcama: summary.netSpend,
        son_siparis_tarihi: summary.lastOrderAt,
        email_confirmed: !!(authUser?.email_confirmed_at || authUser?.email_verified || meta.email_verified),
      }
    })

    // En yeni kayıtlar en üstte olacak şekilde sırala
    users.sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime())

    return NextResponse.json(
      { users, total: users.length, timestamp: Date.now() },
      { headers: NO_STORE_HEADERS }
    )
  } catch (e: any) {
    console.error('Uyeler api hatası:', e)
    return NextResponse.json({ error: e?.message || 'Sunucu hatası oluştu' }, { status: 500 })
  }
}
