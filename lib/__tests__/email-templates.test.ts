import { describe, expect, it } from 'vitest'
import fs from 'node:fs'
import path from 'node:path'
import {
  musterionayHTML,
  siparisOnaylandiHTML,
  siparisHazirlaniyorHTML,
  siparisKargolandiHTML,
  siparisTeslimEdildiHTML,
  siparisIptalHTML,
  odemeBasarisizHTML,
  odemeOnaylandiHTML,
  odemeAdminBildirimHTML,
  dekontAlindiHTML,
  iadeTalebiAlindiHTML,
  iadeDurumGuncellendiHTML,
  adminBildirimHTML,
  dekontAdminHTML,
  iletisimAdminHTML,
  bayiOnaylandiHTML,
  bayiAskiyaAlindiHTML,
  kampanyaHTML,
  terkedilmisSepetHTML,
  stokBildirimHTML,
  sifreSifirlamaKodHTML,
  ozelKuponHTML,
} from '@/lib/email'

const ROOT = process.cwd()

const sampleOrder = {
  siparis_no: 'SC-2026-001',
  ad_soyad: 'Ahmet <Test>',
  email: 'test@example.com',
  telefon: '0555 000 00 00',
  urunler: [{ ad: 'Behringer DI100', fiyat: 1500, adet: 2, fotograf: 'https://www.sescim.com/logo.png' }],
  toplam_tutar: 3000,
  odeme_tipi: 'havale',
  notlar: 'Hızlı <script>alert(1)</script> kargo lütfen',
}

describe('Corporate logo-branded email templates', () => {
  const rendered: Array<[string, string]> = [
    ['musterionayHTML', musterionayHTML(sampleOrder)],
    ['siparisOnaylandiHTML', siparisOnaylandiHTML({ siparis_no: 'SC-1', ad_soyad: 'Ali' })],
    ['siparisHazirlaniyorHTML', siparisHazirlaniyorHTML({ siparis_no: 'SC-1', ad_soyad: 'Ali' })],
    [
      'siparisKargolandiHTML',
      siparisKargolandiHTML({
        siparis_no: 'SC-1',
        ad_soyad: 'Ali',
        kargo_takip_no: 'HJ123456789',
        kargo_firmasi: 'HepsiJet',
      }),
    ],
    ['siparisTeslimEdildiHTML', siparisTeslimEdildiHTML({ siparis_no: 'SC-1', ad_soyad: 'Ali' })],
    ['siparisIptalHTML', siparisIptalHTML({ siparis_no: 'SC-1', ad_soyad: 'Ali' })],
    ['odemeBasarisizHTML', odemeBasarisizHTML({ siparis_no: 'SC-1', ad_soyad: 'Ali', hata_nedeni: 'Limit yetersiz' })],
    ['odemeOnaylandiHTML', odemeOnaylandiHTML({ siparis_no: 'SC-1', ad_soyad: 'Ali', toplam_tutar: 1999 })],
    ['odemeAdminBildirimHTML', odemeAdminBildirimHTML(sampleOrder)],
    ['dekontAlindiHTML', dekontAlindiHTML({ siparis_no: 'SC-1', ad_soyad: 'Ali' })],
    [
      'iadeTalebiAlindiHTML',
      iadeTalebiAlindiHTML({ siparis_no: 'SC-1', ad_soyad: 'Ali', iade_kodu: 'IADE-99', talep_tipi: 'iade' }),
    ],
    [
      'iadeDurumGuncellendiHTML',
      iadeDurumGuncellendiHTML({
        siparis_no: 'SC-1',
        ad_soyad: 'Ali',
        iade_kodu: 'IADE-99',
        durum: 'onaylandi',
        kargo_kodu: 'KRG-77',
      }),
    ],
    ['adminBildirimHTML', adminBildirimHTML(sampleOrder)],
    [
      'dekontAdminHTML',
      dekontAdminHTML({ siparis_no: 'SC-1', ad_soyad: 'Ali', dekont_url: 'https://www.sescim.com/d.pdf' }),
    ],
    [
      'iletisimAdminHTML',
      iletisimAdminHTML({
        ad: 'Ali',
        soyad: 'Veli',
        email: 'ali@example.com',
        konu: 'Destek',
        mesaj: '<b>Test</b> mesaj',
      }),
    ],
    [
      'bayiOnaylandiHTML',
      bayiOnaylandiHTML({
        firma_adi: 'Ses Pro Ltd.',
        yetkili_adi: 'Mehmet',
        panel_url: 'https://www.sescim.com/bayi',
      }),
    ],
    ['bayiAskiyaAlindiHTML', bayiAskiyaAlindiHTML({ firma_adi: 'Ses Pro Ltd.', yetkili_adi: 'Mehmet' })],
    ['kampanyaHTML', kampanyaHTML({ baslik: 'Yılbaşı Fırsatı', icerik: 'Satır 1\nSatır 2', link_url: 'https://www.sescim.com/kampanyalar' })],
    [
      'terkedilmisSepetHTML',
      terkedilmisSepetHTML({
        ad_soyad: 'Ali',
        urunler: sampleOrder.urunler,
        toplam_tutar: 3000,
        sepet_url: 'https://www.sescim.com/sepet',
        kupon_kodu: 'HOSGELDIN',
      }),
    ],
    [
      'stokBildirimHTML',
      stokBildirimHTML({
        ad_soyad: 'Ali',
        urun_adi: 'Yamaha MG10XU',
        urun_url: 'https://www.sescim.com/urun/yamaha-mg10xu',
        fiyat: 14500,
      }),
    ],
    ['sifreSifirlamaKodHTML', sifreSifirlamaKodHTML({ code: '482910', expiresMinutes: 15 })],
    [
      'ozelKuponHTML',
      ozelKuponHTML({
        ad_soyad: 'Ayşe',
        kod: 'OZELABC123',
        indirim_etiketi: '%10 indirim',
        aciklama: 'Size özel tek kullanımlık kupon',
        min_tutar_metni: ' (1.000 TL ve üzeri)',
        son_kullanim_tarihi: '31.12.2026',
        sepet_url: 'https://www.sescim.com/sepet?kupon=OZELABC123',
      }),
    ],
  ]

  it('includes real logo.png, footer contact info, and zero display:flex across all templates', () => {
    for (const [name, html] of rendered) {
      expect(html, `${name} logo`).toMatch(/<img[^>]+src="[^"]*\/logo\.png"/)
      expect(html, `${name} phone`).toContain('0850 305 38 70')
      expect(html, `${name} email`).toContain('info@sescim.com')
      expect(html, `${name} no flex`).not.toMatch(/display\s*:\s*flex/i)
      expect(html, `${name} no akdag`).not.toMatch(/Akdağ Elektronik/i)
      expect(html, `${name} no placeholder iban`).not.toContain('TR00 0000')
      expect(html, `${name} no iban label`).not.toContain('IBAN:')
      expect(html, `${name} sescim copyright`).toContain(`© ${new Date().getFullYear()} Sescim<br>`)
    }
  })

  it('renders key dynamic content and escapes untrusted HTML safely', () => {
    const orderHtml = musterionayHTML(sampleOrder)
    expect(orderHtml).toContain('SC-2026-001')
    expect(orderHtml).toContain('WhatsApp')
    expect(orderHtml).not.toContain('IBAN:')
    expect(orderHtml).not.toContain('<script>')
    expect(orderHtml).toContain('&lt;script&gt;')

    const kargoHtml = siparisKargolandiHTML({
      siparis_no: 'SC-1',
      ad_soyad: 'Ali',
      kargo_takip_no: 'HJ123456789',
      kargo_firmasi: 'HepsiJet',
    })
    expect(kargoHtml).toContain('hepsijet.com/gonderi-takibi/HJ123456789')

    const otpHtml = sifreSifirlamaKodHTML({ code: '482910', expiresMinutes: 15 })
    expect(otpHtml).toContain('482910')
    expect(otpHtml).toContain('15 dakika')

    const kuponHtml = ozelKuponHTML({
      kod: 'OZELABC123',
      indirim_etiketi: '%10 indirim',
      aciklama: 'Özel kupon',
      son_kullanim_tarihi: '31.12.2026',
      sepet_url: 'https://www.sescim.com/sepet?kupon=OZELABC123',
    })
    expect(kuponHtml).toContain('OZELABC123')
    expect(kuponHtml).toContain('%10 indirim')
  })

  it('routes password reset and custom coupon APIs through lib/email.ts without inline HTML documents', () => {
    const pwdRoute = fs.readFileSync(
      path.join(ROOT, 'app/api/auth/sifre-sifirla/kod-gonder/route.ts'),
      'utf8'
    )
    expect(pwdRoute).toContain('sifreSifirlamaKodHTML')
    expect(pwdRoute).not.toContain('<!DOCTYPE html>')

    const couponRoute = fs.readFileSync(
      path.join(ROOT, 'app/api/admin/uyeler/[id]/kupon/route.ts'),
      'utf8'
    )
    expect(couponRoute).toContain('ozelKuponHTML')
    expect(couponRoute).not.toContain('<!DOCTYPE html>')
  })
})
