import { getSiteUrl } from './site-url'
import { getCarrierTrackingUrl } from './shipping'

// ─── Ortak Stil, Güvenli Kaçış ve Table-Based Yardımcılar ───────────────────

const FONT_STACK = `-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif`
const BASE_BODY_STYLE = `margin:0;padding:0;background-color:#f1f5f9;font-family:${FONT_STACK};color:#0f172a;-webkit-font-smoothing:antialiased;`

function esc(value: unknown): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

type EmailVariant = 'customer' | 'admin'
type StatusTone = 'green' | 'blue' | 'amber' | 'purple' | 'red'

const TONE_MAP: Record<StatusTone, { bg: string; border: string; text: string }> = {
  green: { bg: '#ecfdf5', border: '#a7f3d0', text: '#065f46' },
  blue: { bg: '#eff6ff', border: '#bfdbfe', text: '#1e40af' },
  amber: { bg: '#fffbeb', border: '#fde68a', text: '#92400e' },
  purple: { bg: '#f5f3ff', border: '#ddd6fe', text: '#5b21b6' },
  red: { bg: '#fef2f2', border: '#fecaca', text: '#991b1b' },
}

function emailShell(
  content: string,
  options?: { preheader?: string; variant?: EmailVariant }
): string {
  const siteUrl = getSiteUrl().replace(/\/+$/, '')
  const variant = options?.variant ?? 'customer'
  const preheader = options?.preheader ? esc(options.preheader) : 'Sescim.com bilgilendirme e-postası'
  const year = new Date().getFullYear()

  return `<!DOCTYPE html>
<html lang="tr">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width,initial-scale=1">
  <meta http-equiv="X-UA-Compatible" content="IE=edge">
  <meta name="x-apple-disable-message-reformatting">
  <title>sescim.com</title>
</head>
<body style="${BASE_BODY_STYLE}">
  <div style="display:none;max-height:0;overflow:hidden;mso-hide:all;font-size:1px;line-height:1px;color:#f1f5f9;">
    ${preheader}&nbsp;&zwnj;&nbsp;&zwnj;&nbsp;&zwnj;&nbsp;&zwnj;&nbsp;&zwnj;&nbsp;&zwnj;&nbsp;&zwnj;
  </div>
  <table role="presentation" width="100%" border="0" cellpadding="0" cellspacing="0" style="background-color:#f1f5f9;margin:0;padding:28px 12px;">
    <tr>
      <td align="center" valign="top">
        <table role="presentation" width="600" border="0" cellpadding="0" cellspacing="0" style="width:100%;max-width:600px;background-color:#ffffff;border:1px solid #e2e8f0;border-radius:14px;overflow:hidden;border-collapse:separate;">
          <!-- TOP BRAND ACCENT -->
          <tr>
            <td style="background-color:#DA291C;height:4px;line-height:4px;font-size:0;">&nbsp;</td>
          </tr>

          <!-- CORPORATE LOGO HEADER -->
          <tr>
            <td style="background-color:#ffffff;padding:22px 28px;border-bottom:1px solid #e2e8f0;">
              <table role="presentation" width="100%" border="0" cellpadding="0" cellspacing="0">
                <tr>
                  <td align="left" valign="middle" style="padding-right:12px;">
                    <a href="${siteUrl}" target="_blank" style="text-decoration:none;display:inline-block;">
                      <img src="${siteUrl}/logo.png" alt="Sescim" width="144" style="display:block;border:0;outline:none;text-decoration:none;width:144px;max-width:144px;height:auto;" />
                    </a>
                    <div style="font-family:${FONT_STACK};font-size:10px;line-height:14px;letter-spacing:0.14em;text-transform:uppercase;color:#64748b;margin-top:6px;font-weight:600;">
                      Yeni Nesil Müzik Market
                    </div>
                  </td>
                  ${
                    variant === 'admin'
                      ? `<td align="right" valign="middle">
                    <span style="display:inline-block;padding:5px 11px;border-radius:999px;font-family:${FONT_STACK};font-size:10px;line-height:13px;font-weight:700;letter-spacing:0.06em;text-transform:uppercase;white-space:nowrap;background-color:#f1f5f9;color:#334155;border:1px solid #cbd5e1;">
                      Yönetim Bildirimi
                    </span>
                  </td>`
                      : ''
                  }
                </tr>
              </table>
            </td>
          </tr>

          <!-- BODY CONTENT -->
          <tr>
            <td style="padding:30px 28px 26px;background-color:#ffffff;font-family:${FONT_STACK};color:#1e293b;">
              ${content}
            </td>
          </tr>

          <!-- DARK SLATE CORPORATE FOOTER -->
          <tr>
            <td style="background-color:#0f172a;padding:26px 24px;text-align:center;font-family:${FONT_STACK};">
              <table role="presentation" width="100%" border="0" cellpadding="0" cellspacing="0">
                <tr>
                  <td align="center" style="padding-bottom:14px;font-size:12px;line-height:18px;">
                    <a href="${siteUrl}" style="color:#ffffff;text-decoration:none;font-weight:700;margin:0 8px;">Ana Sayfa</a>
                    <span style="color:#475569;">•</span>
                    <a href="${siteUrl}/siparis-takip" style="color:#f87171;text-decoration:none;font-weight:700;margin:0 8px;">Sipariş Takibi</a>
                    <span style="color:#475569;">•</span>
                    <a href="${siteUrl}/hesabim" style="color:#cbd5e1;text-decoration:none;font-weight:600;margin:0 8px;">Hesabım</a>
                    <span style="color:#475569;">•</span>
                    <a href="${siteUrl}/iletisim" style="color:#cbd5e1;text-decoration:none;font-weight:600;margin:0 8px;">İletişim</a>
                  </td>
                </tr>
                <tr>
                  <td align="center" style="padding-bottom:10px;font-size:13px;line-height:20px;">
                    <a href="tel:+908503053870" style="color:#ffffff;font-weight:700;text-decoration:none;">0850 305 38 70</a>
                    <span style="color:#475569;margin:0 8px;">|</span>
                    <a href="mailto:info@sescim.com" style="color:#f87171;font-weight:600;text-decoration:none;">info@sescim.com</a>
                  </td>
                </tr>
                <tr>
                  <td align="center" style="color:#94a3b8;font-size:11px;line-height:17px;padding-bottom:8px;">
                    Cumhuriyet Mah. Sur Cad. No:17/A, Melikgazi / Kayseri
                  </td>
                </tr>
                <tr>
                  <td align="center" style="color:#64748b;font-size:10px;line-height:15px;">
                    © ${year} Sescim<br>
                    Bu otomatik bir bilgilendirme e-postasıdır.
                  </td>
                </tr>
              </table>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`
}

function header(baslik: string, altHtml?: string): string {
  return `
  <table role="presentation" width="100%" border="0" cellpadding="0" cellspacing="0" style="margin-bottom:20px;">
    <tr>
      <td style="padding-bottom:16px;border-bottom:1px solid #e2e8f0;">
        <h1 style="margin:0 0 6px 0;font-family:${FONT_STACK};font-size:22px;line-height:28px;font-weight:800;color:#0f172a;letter-spacing:-0.015em;">
          ${baslik}
        </h1>
        ${altHtml ? `<div style="font-family:${FONT_STACK};font-size:13px;line-height:19px;color:#64748b;">${altHtml}</div>` : ''}
      </td>
    </tr>
  </table>`
}

function infoBox(content: string): string {
  return `
  <table role="presentation" width="100%" border="0" cellpadding="0" cellspacing="0" style="margin-bottom:16px;background-color:#f8fafc;border:1px solid #e2e8f0;border-radius:10px;border-collapse:separate;">
    <tr>
      <td style="padding:16px 18px;font-family:${FONT_STACK};font-size:14px;line-height:22px;color:#334155;">
        ${content}
      </td>
    </tr>
  </table>`
}

function label(text: string): string {
  return `<div style="font-family:${FONT_STACK};color:#64748b;font-size:10px;line-height:14px;letter-spacing:0.16em;text-transform:uppercase;font-weight:800;margin-bottom:8px;">${text}</div>`
}

function statusBadge(tone: StatusTone, ikon: string, metin: string): string {
  const c = TONE_MAP[tone]
  return `
  <table role="presentation" width="100%" border="0" cellpadding="0" cellspacing="0" style="margin-bottom:18px;background-color:${c.bg};border:1px solid ${c.border};border-radius:10px;border-collapse:separate;">
    <tr>
      <td width="34" valign="middle" style="padding:13px 0 13px 16px;font-size:18px;line-height:18px;">${ikon}</td>
      <td valign="middle" style="padding:13px 16px 13px 8px;font-family:${FONT_STACK};color:${c.text};font-size:13px;line-height:19px;font-weight:700;">${metin}</td>
    </tr>
  </table>`
}

function ctaButton(href: string, text: string, variant: 'primary' | 'secondary' = 'primary'): string {
  const bg = variant === 'primary' ? '#DA291C' : '#0f172a'
  return `
  <table role="presentation" width="100%" border="0" cellpadding="0" cellspacing="0" style="margin:18px 0 6px;">
    <tr>
      <td align="center">
        <a href="${esc(href)}" target="_blank" style="display:inline-block;padding:13px 28px;background-color:${bg};color:#ffffff;text-decoration:none;font-family:${FONT_STACK};font-size:14px;line-height:18px;font-weight:700;border-radius:8px;letter-spacing:0.01em;">
          ${text}
        </a>
      </td>
    </tr>
  </table>`
}

// ─── Sipariş Ürün Tablosu ─────────────────────────────────────────────────────

export interface SiparisItem {
  ad: string
  fiyat: number
  adet: number
  fotograf?: string
}

function urunTablosu(urunler: SiparisItem[], toplam_tutar: number, totalLabel = 'Toplam Tutar'): string {
  const satirlar = urunler
    .map(
      (u) => `
    <tr>
      <td style="padding:12px 14px;border-bottom:1px solid #e2e8f0;color:#0f172a;font-family:${FONT_STACK};font-size:13px;line-height:18px;font-weight:600;">
        <table role="presentation" border="0" cellpadding="0" cellspacing="0" width="100%">
          <tr>
            ${
              u.fotograf
                ? `<td width="52" valign="middle" style="padding-right:10px;">
                    <img src="${esc(u.fotograf)}" alt="${esc(u.ad)}" width="44" height="44" style="display:block;width:44px;height:44px;object-fit:contain;border-radius:6px;border:1px solid #e2e8f0;background-color:#ffffff;" />
                   </td>`
                : ''
            }
            <td valign="middle" style="font-family:${FONT_STACK};font-size:13px;line-height:18px;color:#0f172a;font-weight:600;">
              ${esc(u.ad)}
            </td>
          </tr>
        </table>
      </td>
      <td style="padding:12px 10px;border-bottom:1px solid #e2e8f0;color:#475569;font-family:${FONT_STACK};font-size:13px;text-align:center;white-space:nowrap;">×${u.adet}</td>
      <td style="padding:12px 14px;border-bottom:1px solid #e2e8f0;color:#0f172a;font-family:${FONT_STACK};font-size:13px;font-weight:700;text-align:right;white-space:nowrap;">${(u.fiyat * u.adet).toLocaleString('tr-TR')} ₺</td>
    </tr>`
    )
    .join('')

  return `
  <table role="presentation" width="100%" border="0" cellpadding="0" cellspacing="0" style="margin-bottom:18px;border:1px solid #e2e8f0;border-radius:10px;overflow:hidden;border-collapse:separate;">
    <tr>
      <td colspan="3" style="padding:10px 14px;background-color:#f8fafc;border-bottom:1px solid #e2e8f0;">
        <div style="font-family:${FONT_STACK};color:#64748b;font-size:10px;line-height:14px;letter-spacing:0.16em;text-transform:uppercase;font-weight:800;">Sipariş Kalemleri</div>
      </td>
    </tr>
    <tr style="background-color:#ffffff;">
      <th align="left" style="padding:9px 14px;border-bottom:1px solid #e2e8f0;color:#64748b;font-family:${FONT_STACK};font-size:10px;font-weight:700;text-transform:uppercase;letter-spacing:0.08em;">Ürün</th>
      <th align="center" style="padding:9px 10px;border-bottom:1px solid #e2e8f0;color:#64748b;font-family:${FONT_STACK};font-size:10px;font-weight:700;text-transform:uppercase;letter-spacing:0.08em;">Adet</th>
      <th align="right" style="padding:9px 14px;border-bottom:1px solid #e2e8f0;color:#64748b;font-family:${FONT_STACK};font-size:10px;font-weight:700;text-transform:uppercase;letter-spacing:0.08em;">Tutar</th>
    </tr>
    ${satirlar}
    <tr style="background-color:#f8fafc;">
      <td colspan="2" style="padding:14px;color:#334155;font-family:${FONT_STACK};font-size:12px;font-weight:800;text-transform:uppercase;letter-spacing:0.08em;">${esc(totalLabel)}</td>
      <td style="padding:14px;color:#DA291C;font-family:${FONT_STACK};font-size:18px;font-weight:900;text-align:right;white-space:nowrap;">${toplam_tutar.toLocaleString('tr-TR')} ₺</td>
    </tr>
  </table>`
}

// ─── Kargo Firması Tespiti ─────────────────────────────────────────────────────

function kargoTakipLinki(takipNo: string, kargoFirmasi?: string): { firma: string; url: string } | null {
  if (!takipNo) return null
  const no = takipNo.trim().replace(/\s/g, '')

  if (kargoFirmasi) {
    const url = getCarrierTrackingUrl(kargoFirmasi, no)
    if (url) {
      return { firma: kargoFirmasi, url }
    }
  }

  // Otomatik tespit (Firma belirtilmediyse)
  if (no.startsWith('HJ') || /^1\d{10}$/.test(no)) {
    const hjUrl = getCarrierTrackingUrl('HepsiJet', no)
    if (hjUrl) return { firma: 'HepsiJet', url: hjUrl }
  }
  if (/^1\d{10}$/.test(no) || no.startsWith('Y')) {
    const ykUrl = getCarrierTrackingUrl('Yurtiçi Kargo', no)
    if (ykUrl) return { firma: 'Yurtiçi Kargo', url: ykUrl }
  }
  if (/^\d{13}$/.test(no) && no.startsWith('7')) {
    const arasUrl = getCarrierTrackingUrl('Aras Kargo', no)
    if (arasUrl) return { firma: 'Aras Kargo', url: arasUrl }
  }
  if (/^MNG/i.test(no) || /^M\d{10}/.test(no)) {
    const mngUrl = getCarrierTrackingUrl('MNG Kargo', no)
    if (mngUrl) return { firma: 'MNG Kargo', url: mngUrl }
  }
  if (/^PTT/i.test(no) || no.startsWith('9')) {
    const pttUrl = getCarrierTrackingUrl('PTT Kargo', no)
    if (pttUrl) return { firma: 'PTT Kargo', url: pttUrl }
  }
  if (/^\d{10,12}$/.test(no)) {
    const suratUrl = getCarrierTrackingUrl('Sürat Kargo', no)
    if (suratUrl) return { firma: 'Sürat Kargo', url: suratUrl }
  }

  return null
}

// ═══════════════════════════════════════════════════════════════════════════════
// MÜŞTERİ E-POSTASI — Sipariş Onayı (ilk sipariş alındığında)
// ═══════════════════════════════════════════════════════════════════════════════

export interface SiparisEmailData {
  siparis_no: string
  ad_soyad: string
  email: string
  telefon: string
  urunler: SiparisItem[]
  toplam_tutar: number
  odeme_tipi: string
  notlar?: string
  is_bayi?: boolean
  bayi_adi?: string
}

export function musterionayHTML(data: SiparisEmailData): string {
  const siteUrl = getSiteUrl().replace(/\/+$/, '')
  const odemeLabel: Record<string, string> = {
    kredi_karti: 'Kredi / Banka Kartı',
    kart: 'Kredi / Banka Kartı',
    havale: 'Havale / EFT',
    whatsapp: 'WhatsApp Siparişi',
  }

  return emailShell(
    `
    ${header('Siparişiniz Alındı!', `Sipariş No: <strong style="color:#DA291C">#${esc(data.siparis_no)}</strong>`)}
    ${statusBadge('green', '✅', 'Siparişiniz başarıyla alındı. En kısa sürede işleme alınacaktır.')}

    ${infoBox(`
      ${label('Müşteri ve Teslimat Bilgisi')}
      <div style="color:#334155;font-size:14px;line-height:23px;">
        <strong style="color:#0f172a;font-size:15px;">${esc(data.ad_soyad)}</strong><br>
        ${esc(data.email)}<br>
        ${esc(data.telefon)}
        ${data.is_bayi && data.bayi_adi ? `<br>Bayi: <strong style="color:#DA291C;">${esc(data.bayi_adi)}</strong>` : ''}
      </div>
    `)}

    ${urunTablosu(data.urunler, data.toplam_tutar)}

    ${infoBox(`
      ${label('Ödeme Detayı')}
      <div style="color:#334155;font-size:14px;">
        Yöntem: <strong style="color:#0f172a;">${esc(odemeLabel[data.odeme_tipi] || data.odeme_tipi)}</strong>
      </div>
      ${
        data.odeme_tipi === 'havale'
          ? `
      <table role="presentation" width="100%" border="0" cellpadding="0" cellspacing="0" style="margin-top:12px;background-color:#fef2f2;border:1px dashed #DA291C;border-radius:6px;border-collapse:separate;">
        <tr>
          <td style="padding:10px 14px;font-family:${FONT_STACK};font-size:12px;line-height:18px;color:#991b1b;">
            Havale / EFT ödeme bilgilerimiz WhatsApp destek hattımız (<strong>0850 305 38 70</strong>) üzerinden sizinle paylaşılacaktır.
          </td>
        </tr>
      </table>`
          : ''
      }
    `)}

    ${
      data.notlar
        ? infoBox(`
      ${label('Sipariş Notunuz')}
      <div style="color:#475569;font-size:13px;font-style:italic;">&ldquo;${esc(data.notlar)}&rdquo;</div>
    `)
        : ''
    }

    ${ctaButton(`${siteUrl}/siparis-takip?kod=${encodeURIComponent(data.siparis_no)}`, 'Sipariş Durumunu Takip Et &rarr;')}
  `,
    { preheader: `#${data.siparis_no} numaralı siparişiniz başarıyla alındı.` }
  )
}

// ═══════════════════════════════════════════════════════════════════════════════
// MÜŞTERİ E-POSTASI — Sipariş Onaylandı (admin tarafından)
// ═══════════════════════════════════════════════════════════════════════════════

export function siparisOnaylandiHTML(data: { siparis_no: string; ad_soyad: string }): string {
  const siteUrl = getSiteUrl().replace(/\/+$/, '')
  return emailShell(
    `
    ${header('Siparişiniz Onaylandı', `Sipariş No: <strong style="color:#DA291C">#${esc(data.siparis_no)}</strong>`)}
    ${statusBadge('blue', '🔵', 'Siparişiniz operasyon ekibimiz tarafından onaylandı.')}
    ${infoBox(`
      Sayın <strong style="color:#0f172a;">${esc(data.ad_soyad)}</strong>,<br><br>
      <strong>#${esc(data.siparis_no)}</strong> numaralı siparişiniz onaylanmış olup depo hazırlık sürecine alınmıştır.
      Ürününüz yüksek korumayla özenle ambalajlanacak ve kargoya teslim edilecektir.<br><br>
      Kargoya verildiğinde takip numaranız e-posta ve SMS yoluyla paylaşılacaktır.
    `)}
    ${ctaButton(`${siteUrl}/siparis-takip?kod=${encodeURIComponent(data.siparis_no)}`, 'Siparişimi Takip Et', 'secondary')}
  `,
    { preheader: `#${data.siparis_no} numaralı siparişiniz onaylandı.` }
  )
}

// ═══════════════════════════════════════════════════════════════════════════════
// MÜŞTERİ E-POSTASI — Sipariş Hazırlanıyor
// ═══════════════════════════════════════════════════════════════════════════════

export function siparisHazirlaniyorHTML(data: { siparis_no: string; ad_soyad: string }): string {
  const siteUrl = getSiteUrl().replace(/\/+$/, '')
  return emailShell(
    `
    ${header('Siparişiniz Paketleniyor', `Sipariş No: <strong style="color:#DA291C">#${esc(data.siparis_no)}</strong>`)}
    ${statusBadge('amber', '📦', 'Siparişiniz teknik ekibimizce kontrol edilip paketleniyor.')}
    ${infoBox(`
      Sayın <strong style="color:#0f172a;">${esc(data.ad_soyad)}</strong>,<br><br>
      <strong>#${esc(data.siparis_no)}</strong> numaralı siparişinizdeki müzik ekipmanlarınız son kalite kontrolleri yapılarak darbeye dayanıklı şekilde paketlenmektedir.
      Günün kargo sevkiyat saatinde anlaşmalı kargo firmamıza teslim edilecektir.
    `)}
    ${ctaButton(`${siteUrl}/siparis-takip?kod=${encodeURIComponent(data.siparis_no)}`, 'Sipariş Detayı', 'secondary')}
  `,
    { preheader: `#${data.siparis_no} numaralı siparişiniz paketleniyor.` }
  )
}

// ═══════════════════════════════════════════════════════════════════════════════
// MÜŞTERİ E-POSTASI — Kargoya Verildi
// ═══════════════════════════════════════════════════════════════════════════════

export function siparisKargolandiHTML(data: {
  siparis_no: string
  ad_soyad: string
  kargo_takip_no?: string
  kargo_firmasi?: string
}): string {
  const siteUrl = getSiteUrl().replace(/\/+$/, '')
  const takip = data.kargo_takip_no ? kargoTakipLinki(data.kargo_takip_no, data.kargo_firmasi) : null

  const takipSection = data.kargo_takip_no
    ? infoBox(`
      ${label('Kargo Takip Bilgileri')}
      <div style="color:#334155;font-size:14px;line-height:22px;">
        Kargo Takip Kodu: <strong style="color:#DA291C;font-size:16px;font-family:'Courier New',Courier,monospace;letter-spacing:1px;">${esc(data.kargo_takip_no)}</strong>
        ${takip ? `<br><span style="color:#64748b;font-size:13px;">Kargo Firması: <strong style="color:#0f172a;">${esc(takip.firma)}</strong></span>` : ''}
      </div>
      ${takip ? ctaButton(takip.url, 'Kargonuzu Canlı Takip Edin &rarr;') : ''}
    `)
    : ''

  return emailShell(
    `
    ${header('Siparişiniz Yola Çıktı!', `Sipariş No: <strong style="color:#DA291C">#${esc(data.siparis_no)}</strong>`)}
    ${statusBadge('purple', '🚚', 'Siparişiniz kargo şubesine teslim edildi ve yola çıktı.')}
    ${infoBox(`
      Sayın <strong style="color:#0f172a;">${esc(data.ad_soyad)}</strong>,<br><br>
      <strong>#${esc(data.siparis_no)}</strong> numaralı siparişiniz başarıyla kargoya verilmiştir.
      Kargonuz teslimat adresinize ulaştırılmak üzere hareket halindedir.
    `)}
    ${takipSection}
    <div style="text-align:center;padding-top:8px;">
      <a href="${siteUrl}/siparis-takip?kod=${encodeURIComponent(data.siparis_no)}" style="color:#64748b;font-size:12px;text-decoration:underline;">
        Sescim Sipariş Takip Sayfasına Git
      </a>
    </div>
  `,
    {
      preheader: data.kargo_takip_no
        ? `#${data.siparis_no} kargoya verildi. Takip no: ${data.kargo_takip_no}`
        : `#${data.siparis_no} numaralı siparişiniz kargoya verildi.`,
    }
  )
}

// ═══════════════════════════════════════════════════════════════════════════════
// MÜŞTERİ E-POSTASI — Teslim Edildi
// ═══════════════════════════════════════════════════════════════════════════════

export function siparisTeslimEdildiHTML(data: { siparis_no: string; ad_soyad: string }): string {
  const siteUrl = getSiteUrl().replace(/\/+$/, '')

  return emailShell(
    `
    ${header('Siparişiniz Teslim Edildi', `Sipariş No: <strong style="color:#DA291C">#${esc(data.siparis_no)}</strong>`)}
    ${statusBadge('green', '✨', 'Siparişiniz adresinize başarıyla ulaştı.')}
    ${infoBox(`
      Sayın <strong style="color:#0f172a;">${esc(data.ad_soyad)}</strong>,<br><br>
      <strong>#${esc(data.siparis_no)}</strong> numaralı siparişiniz kargo görevlisi tarafından teslim edilmiştir.
      Bizi tercih ettiğiniz için teşekkür eder, müzik dolu güzel günlerde keyifle kullanmanızı dileriz!<br><br>
      Herhangi bir soru veya destek talebiniz olursa her zaman buradayız.
    `)}
    <table role="presentation" width="100%" border="0" cellpadding="0" cellspacing="0" style="background-color:#f8fafc;border:1px solid #e2e8f0;border-radius:10px;border-collapse:separate;">
      <tr>
        <td align="center" style="padding:22px 20px;">
          <div style="color:#0f172a;font-size:15px;font-weight:800;margin-bottom:6px;">Yeni Ekipmanlar ve Fırsatlar Sizi Bekliyor</div>
          <div style="color:#64748b;font-size:13px;margin-bottom:14px;">Stüdyo ve sahne ekipmanlarında haftanın öne çıkan fırsatlarını keşfedin.</div>
          ${ctaButton(`${siteUrl}/urunler`, 'Alışverişe Devam Et &rarr;')}
        </td>
      </tr>
    </table>
  `,
    { preheader: `#${data.siparis_no} numaralı siparişiniz teslim edildi. Keyifle kullanın!` }
  )
}

// ═══════════════════════════════════════════════════════════════════════════════
// MÜŞTERİ E-POSTASI — İptal
// ═══════════════════════════════════════════════════════════════════════════════

export function siparisIptalHTML(data: { siparis_no: string; ad_soyad: string }): string {
  return emailShell(
    `
    ${header('Siparişiniz İptal Edildi', `Sipariş No: <strong style="color:#DA291C">#${esc(data.siparis_no)}</strong>`)}
    ${statusBadge('red', '❌', 'Siparişiniz iptal edilmiştir.')}
    ${infoBox(`
      Sayın <strong style="color:#0f172a;">${esc(data.ad_soyad)}</strong>,<br><br>
      <strong>#${esc(data.siparis_no)}</strong> numaralı siparişiniz talebiniz veya ödeme zaman aşımı nedeniyle iptal edilmiştir.<br><br>
      Eğer kartınızdan veya hesabınızdan herhangi bir çekim gerçekleştiyse, tutar bankanızın işlem süresine bağlı olarak 1-3 iş günü içinde iade edilecektir.
    `)}
    ${infoBox(`
      ${label('Destek & İletişim')}
      <div style="color:#334155;font-size:13px;line-height:22px;">
        Bu işlemde bir yanlışlık olduğunu düşünüyorsanız müşteri hizmetlerimizle iletişime geçebilirsiniz:<br>
        <a href="tel:+908503053870" style="color:#DA291C;text-decoration:none;font-weight:700;">0850 305 38 70</a> &nbsp;|&nbsp;
        <a href="mailto:info@sescim.com" style="color:#DA291C;text-decoration:none;font-weight:700;">info@sescim.com</a>
      </div>
    `)}
  `,
    { preheader: `#${data.siparis_no} numaralı siparişiniz iptal edildi.` }
  )
}

// ═══════════════════════════════════════════════════════════════════════════════
// MÜŞTERİ E-POSTASI — Ödeme Alınamadı / Başarısız (Tekrar Dene)
// ═══════════════════════════════════════════════════════════════════════════════

export function odemeBasarisizHTML(data: {
  siparis_no: string
  ad_soyad: string
  hata_nedeni?: string
}): string {
  const siteUrl = getSiteUrl().replace(/\/+$/, '')
  return emailShell(
    `
    ${header('Ödemeniz Alınamadı', `Sipariş No: <strong style="color:#DA291C">#${esc(data.siparis_no)}</strong>`)}
    ${statusBadge('amber', '⚠️', 'Kart ödemesi bankanız tarafından onaylanmadı.')}
    ${infoBox(`
      Sayın <strong style="color:#0f172a;">${esc(data.ad_soyad)}</strong>,<br><br>
      <strong>#${esc(data.siparis_no)}</strong> numaralı siparişiniz için gerçekleştirdiğiniz kart ödemesi bankanız tarafından onaylanmadı.
      ${
        data.hata_nedeni
          ? `<table role="presentation" width="100%" border="0" cellpadding="0" cellspacing="0" style="margin:12px 0;background-color:#fffbeb;border:1px solid #fde68a;border-left:3px solid #d97706;border-radius:6px;border-collapse:separate;">
              <tr><td style="padding:10px 14px;font-family:${FONT_STACK};font-size:13px;color:#92400e;">Banka Mesajı: <strong>${esc(data.hata_nedeni)}</strong></td></tr>
             </table>`
          : '<br><br>'
      }
      Siparişiniz iptal edilmemiş olup, farklı bir kredi kartı ile veya Havale / EFT yöntemiyle ödemenizi kolayca tamamlayabilirsiniz.
    `)}
    ${ctaButton(`${siteUrl}/odeme`, 'Ödemeyi Tekrar Dene &rarr;')}
    ${infoBox(`
      ${label('Destek & İletişim')}
      <div style="color:#334155;font-size:13px;line-height:22px;">
        Herhangi bir soru veya destek talebiniz olursa müşteri hizmetlerimizle iletişime geçebilirsiniz:<br>
        <a href="tel:+908503053870" style="color:#DA291C;text-decoration:none;font-weight:700;">0850 305 38 70</a> &nbsp;|&nbsp;
        <a href="mailto:info@sescim.com" style="color:#DA291C;text-decoration:none;font-weight:700;">info@sescim.com</a>
      </div>
    `)}
  `,
    { preheader: `#${data.siparis_no} ödemesi alınamadı. Farklı bir yöntemle tekrar deneyebilirsiniz.` }
  )
}

// ═══════════════════════════════════════════════════════════════════════════════
// MÜŞTERİ E-POSTASI — Ödeme Onaylandı (PayTR)
// ═══════════════════════════════════════════════════════════════════════════════

export function odemeOnaylandiHTML(data: {
  siparis_no: string
  ad_soyad: string
  toplam_tutar: number
}): string {
  const siteUrl = getSiteUrl().replace(/\/+$/, '')
  return emailShell(
    `
    ${header('Ödemeniz Başarıyla Alındı', `Sipariş No: <strong style="color:#DA291C">#${esc(data.siparis_no)}</strong>`)}
    ${statusBadge('green', '💳', 'Kart ödemeniz güvenli altyapımız (PayTR) üzerinden tahsil edildi.')}
    ${infoBox(`
      Sayın <strong style="color:#0f172a;">${esc(data.ad_soyad)}</strong>,<br><br>
      <strong>#${esc(data.siparis_no)}</strong> numaralı siparişinize ait <strong style="color:#DA291C;font-size:16px;">${data.toplam_tutar.toLocaleString('tr-TR')} ₺</strong> tutarındaki kart ödemeniz başarıyla tamamlandı.<br><br>
      Siparişiniz depomuzda hazırlanarak en kısa sürede kargoya teslim edilecektir.
    `)}
    ${ctaButton(`${siteUrl}/siparis-takip?kod=${encodeURIComponent(data.siparis_no)}`, 'Siparişimi Takip Et &rarr;')}
  `,
    { preheader: `#${data.siparis_no} için ${data.toplam_tutar.toLocaleString('tr-TR')} ₺ ödemeniz onaylandı.` }
  )
}

// ═══════════════════════════════════════════════════════════════════════════════
// ADMİN E-POSTASI — PayTR Ödemesi Alındı
// ═══════════════════════════════════════════════════════════════════════════════

export function odemeAdminBildirimHTML(data: {
  siparis_no: string
  ad_soyad: string
  email?: string
  telefon?: string
  toplam_tutar: number
  urunler?: Array<{ ad: string; adet: number; fiyat: number }>
}): string {
  const siteUrl = getSiteUrl().replace(/\/+$/, '')
  return emailShell(
    `
    ${header('PayTR Ödemesi Alındı', `Sipariş No: <strong style="color:#DA291C">#${esc(data.siparis_no)}</strong>`)}
    ${statusBadge('green', '💳', `PayTR üzerinden ${data.toplam_tutar.toLocaleString('tr-TR')} ₺ tahsilat başarıyla yapıldı.`)}
    ${infoBox(`
      ${label('Müşteri Bilgisi')}
      <div style="color:#0f172a;font-size:15px;font-weight:700;">${esc(data.ad_soyad)}</div>
      ${
        data.email || data.telefon
          ? `<div style="color:#475569;font-size:13px;margin-top:4px;">${esc(data.email || '')}${data.email && data.telefon ? ' &nbsp;|&nbsp; ' : ''}${esc(data.telefon || '')}</div>`
          : ''
      }
    `)}
    ${
      data.urunler && data.urunler.length > 0
        ? urunTablosu(data.urunler, data.toplam_tutar, 'Tahsil Edilen Tutar')
        : infoBox(`
            ${label('Tahsil Edilen Tutar')}
            <div style="color:#059669;font-size:20px;font-weight:900;">${data.toplam_tutar.toLocaleString('tr-TR')} ₺</div>
          `)
    }
    ${ctaButton(`${siteUrl}/admin`, 'Siparişi Admin Panelinde İncele &rarr;')}
  `,
    {
      variant: 'admin',
      preheader: `PayTR tahsilatı: #${data.siparis_no} — ${data.toplam_tutar.toLocaleString('tr-TR')} ₺`,
    }
  )
}

// ═══════════════════════════════════════════════════════════════════════════════
// MÜŞTERİ E-POSTASI — Dekont Alındı
// ═══════════════════════════════════════════════════════════════════════════════

export function dekontAlindiHTML(data: { siparis_no: string; ad_soyad: string }): string {
  return emailShell(
    `
    ${header('Dekontunuz Alındı', `Sipariş No: <strong style="color:#DA291C">#${esc(data.siparis_no)}</strong>`)}
    ${statusBadge('amber', '📄', 'Ödeme dekontunuz finans departmanımıza ulaştı.')}
    ${infoBox(`
      Sayın <strong style="color:#0f172a;">${esc(data.ad_soyad)}</strong>,<br><br>
      <strong>#${esc(data.siparis_no)}</strong> numaralı siparişinize ait yüklediğiniz ödeme dekontu sistemimize ulaşmıştır.<br><br>
      Finans yetkilimiz havale/EFT mutabakatını yaptıktan hemen sonra siparişiniz onaylanacak ve hazırlık süreci başlayacaktır.
    `)}
  `,
    { preheader: `#${data.siparis_no} siparişinize ait dekontunuz alındı.` }
  )
}

// ═══════════════════════════════════════════════════════════════════════════════
// MÜŞTERİ E-POSTASI — İade / Değişim Talebi Alındı
// ═══════════════════════════════════════════════════════════════════════════════

export function iadeTalebiAlindiHTML(data: {
  siparis_no: string
  ad_soyad: string
  iade_kodu: string
  kargo_kodu?: string | null
  kargo_firmasi?: string | null
  talep_tipi?: string
}): string {
  const tip = data.talep_tipi === 'degisim' ? 'Değişim' : 'İade'
  const hasShippingCode = Boolean(data.kargo_kodu && data.kargo_kodu.trim())
  const carrierLabel = data.kargo_firmasi || 'Anlaşmalı Kargo (Basit Kargo)'

  return emailShell(
    `
    ${header(`${tip} Talebiniz Alındı`, `Sipariş No: <strong style="color:#DA291C">#${esc(data.siparis_no)}</strong>`)}
    ${statusBadge('blue', '📦', `${tip} talebiniz kayıt altına alınmış ve inceleme sürecine alınmıştır.`)}

    ${infoBox(`
      Sayın <strong style="color:#0f172a;">${esc(data.ad_soyad)}</strong>,<br><br>
      <strong>#${esc(data.siparis_no)}</strong> numaralı siparişiniz için oluşturduğunuz ${tip.toLowerCase()} talebi ekibimize iletilmiştir.
    `)}

    <table role="presentation" width="100%" border="0" cellpadding="0" cellspacing="0" style="margin-bottom:18px;background-color:#fef2f2;border:2px dashed #DA291C;border-radius:10px;border-collapse:separate;">
      <tr>
        <td align="center" style="padding:20px;">
          <div style="font-family:${FONT_STACK};color:#991b1b;font-size:10px;text-transform:uppercase;font-weight:800;letter-spacing:0.12em;margin-bottom:6px;">
            ${hasShippingCode ? `${esc(carrierLabel)} İade Gönderim Kodunuz` : 'Sescim İade / Değişim Takip Kodunuz'}
          </div>
          <div style="font-family:'Courier New',Courier,monospace;color:#0f172a;font-size:24px;font-weight:900;letter-spacing:2px;margin:6px 0;">
            ${esc(hasShippingCode ? data.kargo_kodu : data.iade_kodu)}
          </div>
          <div style="font-family:${FONT_STACK};color:#64748b;font-size:12px;">
            ${
              hasShippingCode
                ? `Talep Takip No: <strong style="color:#DA291C;">${esc(data.iade_kodu)}</strong>`
                : `Durum: <strong style="color:#b45309;">İnceleniyor</strong> — Onay sonrası anlaşmalı kargo gönderim kodunuz Hesabım sayfanızda paylaşılacaktır.`
            }
          </div>
        </td>
      </tr>
    </table>

    ${infoBox(`
      ${label('Süreç Nasıl İşler?')}
      <ol style="margin:0;padding-left:18px;color:#334155;font-size:13px;line-height:22px;">
        <li>Talebiniz destek ekibimiz tarafından en kısa sürede incelenerek onaylanır.</li>
        <li>Onay sonrası anlaşmalı kargo gönderim kodunuz <strong style="color:#0f172a;">Hesabım &rarr; Siparişlerim</strong> ekranında ve e-posta/WhatsApp üzerinden paylaşılır.</li>
        <li>Ürünü orijinal ambalajı, kutusu, aksesuarları ve faturasıyla birlikte güvenli şekilde paketleyip kodla birlikte teslim edebilirsiniz.</li>
        <li>Ürün depomuza ulaştığında kontrolü tamamlanır ve ücret iadesi / ürün değişimi gerçekleştirilir.</li>
      </ol>
    `)}

    <div style="color:#64748b;font-size:12px;line-height:18px;text-align:center;">
      Hızlı destek için <strong style="color:#0f172a;">0850 305 38 70</strong> numaralı destek hattımızdan bize ulaşabilirsiniz.
    </div>
  `,
    { preheader: `${tip} talebiniz alındı. Takip kodu: ${data.iade_kodu}` }
  )
}

export function iadeDurumGuncellendiHTML(data: {
  siparis_no: string
  ad_soyad: string
  iade_kodu: string
  durum: 'inceleniyor' | 'onaylandi' | 'reddedildi' | 'tamamlandi'
  talep_tipi?: string
  kargo_kodu?: string | null
  kargo_firmasi?: string | null
  admin_notu?: string | null
}): string {
  const tip = data.talep_tipi === 'degisim' ? 'Değişim' : 'İade'
  const statusMap: Record<string, { title: string; tone: StatusTone; icon: string; desc: string }> = {
    onaylandi: {
      title: `${tip} Talebiniz Onaylandı`,
      tone: 'blue',
      icon: '✅',
      desc: `${tip} talebiniz onaylanmıştır. Aşağıdaki bilgiler doğrultusunda gönderinizi gerçekleştirebilirsiniz.`,
    },
    tamamlandi: {
      title: `${tip} Süreciniz Tamamlandı`,
      tone: 'green',
      icon: '🎉',
      desc: `${tip} işleminiz başarıyla tamamlanmıştır.`,
    },
    reddedildi: {
      title: `${tip} Talebiniz Hakkında Bilgilendirme`,
      tone: 'red',
      icon: 'ℹ️',
      desc: `${tip} talebiniz incelenmiş olup aşağıdaki gerekçe ile onaylanamamıştır.`,
    },
    inceleniyor: {
      title: `${tip} Talebiniz İnceleniyor`,
      tone: 'amber',
      icon: '⏳',
      desc: `${tip} talebiniz inceleme aşamasındadır.`,
    },
  }
  const st = statusMap[data.durum] || statusMap.inceleniyor
  const hasCode = Boolean(data.kargo_kodu && data.kargo_kodu.trim())

  return emailShell(
    `
    ${header(st.title, `Sipariş No: <strong style="color:#DA291C">#${esc(data.siparis_no)}</strong> &nbsp;|&nbsp; Talep: ${esc(data.iade_kodu)}`)}
    ${statusBadge(st.tone, st.icon, st.desc)}

    ${infoBox(`
      Sayın <strong style="color:#0f172a;">${esc(data.ad_soyad)}</strong>,<br><br>
      <strong>#${esc(data.siparis_no)}</strong> numaralı siparişinize ait <strong>${esc(data.iade_kodu)}</strong> kodlu ${tip.toLowerCase()} talebinizin durumu güncellenmiştir.
    `)}

    ${
      hasCode && data.durum === 'onaylandi'
        ? `
      <table role="presentation" width="100%" border="0" cellpadding="0" cellspacing="0" style="margin-bottom:18px;background-color:#eff6ff;border:2px dashed #2563eb;border-radius:10px;border-collapse:separate;">
        <tr>
          <td align="center" style="padding:20px;">
            <div style="font-family:${FONT_STACK};color:#1e40af;font-size:10px;text-transform:uppercase;font-weight:800;letter-spacing:0.12em;margin-bottom:6px;">
              ${esc(data.kargo_firmasi || 'Anlaşmalı Kargo')} Gönderim Kodunuz
            </div>
            <div style="font-family:'Courier New',Courier,monospace;color:#0f172a;font-size:26px;font-weight:900;letter-spacing:2px;margin:6px 0;">
              ${esc(data.kargo_kodu)}
            </div>
            <div style="font-family:${FONT_STACK};color:#475569;font-size:12px;">
              Paketinizi bu gönderim koduyla anlaşmalı kargo şubesine ücretsiz teslim edebilirsiniz.
            </div>
          </td>
        </tr>
      </table>`
        : ''
    }

    ${
      data.admin_notu
        ? infoBox(`
      ${label('Ekibimizin Notu')}
      <div style="color:#0f172a;font-size:13px;line-height:21px;">${esc(data.admin_notu)}</div>
    `)
        : ''
    }

    <div style="color:#64748b;font-size:12px;line-height:18px;text-align:center;">
      Güncel durumunuzu dilediğiniz zaman <strong style="color:#0f172a;">sescim.com/hesabim</strong> sayfasından takip edebilirsiniz.
    </div>
  `,
    { preheader: `${st.title} — Talep Kodu: ${data.iade_kodu}` }
  )
}

// ═══════════════════════════════════════════════════════════════════════════════
// ADMİN E-POSTASI — Yeni Sipariş Bildirimi
// ═══════════════════════════════════════════════════════════════════════════════

export function adminBildirimHTML(data: SiparisEmailData): string {
  const siteUrl = getSiteUrl().replace(/\/+$/, '')

  return emailShell(
    `
    ${header('Yeni Sescim Siparişi!', `Sipariş No: <strong style="color:#DA291C">#${esc(data.siparis_no)}</strong>`)}
    ${statusBadge('red', '🔔', `${data.toplam_tutar.toLocaleString('tr-TR')} ₺ tutarında yeni bir sipariş oluşturuldu.`)}
    ${infoBox(`
      ${label('Müşteri Bilgisi')}
      <div style="color:#0f172a;font-size:15px;font-weight:700;">${esc(data.ad_soyad)}</div>
      <div style="color:#475569;font-size:13px;margin-top:4px;">${esc(data.email)} &nbsp;|&nbsp; ${esc(data.telefon)}</div>
      <div style="color:#334155;font-size:13px;margin-top:6px;">Ödeme Yöntemi: <strong style="color:#DA291C;">${esc(data.odeme_tipi)}</strong></div>
      ${data.is_bayi && data.bayi_adi ? `<div style="color:#DA291C;font-size:12px;font-weight:700;margin-top:4px;">Bayi: ${esc(data.bayi_adi)}</div>` : ''}
    `)}
    ${urunTablosu(data.urunler, data.toplam_tutar)}
    ${
      data.notlar
        ? infoBox(`
      ${label('Müşteri Notu')}
      <div style="color:#334155;font-size:13px;font-style:italic;">&ldquo;${esc(data.notlar)}&rdquo;</div>
    `)
        : ''
    }
    ${ctaButton(`${siteUrl}/admin`, 'Siparişi Admin Panelinde İncele &rarr;')}
  `,
    {
      variant: 'admin',
      preheader: `Yeni sipariş: #${data.siparis_no} — ${data.ad_soyad} (${data.toplam_tutar.toLocaleString('tr-TR')} ₺)`,
    }
  )
}

// ═══════════════════════════════════════════════════════════════════════════════
// ADMİN E-POSTASI — Dekont Bildirimi
// ═══════════════════════════════════════════════════════════════════════════════

export function dekontAdminHTML(data: {
  siparis_no: string
  ad_soyad: string
  dekont_url: string
}): string {
  const siteUrl = getSiteUrl().replace(/\/+$/, '')

  return emailShell(
    `
    ${header('Havale Dekontu Yüklendi', `Sipariş No: <strong style="color:#DA291C">#${esc(data.siparis_no)}</strong>`)}
    ${statusBadge('amber', '📄', 'Bir müşteri siparişine havale/EFT dekontu yükledi.')}
    ${infoBox(`
      ${label('Müşteri')}
      <div style="color:#0f172a;font-size:15px;font-weight:700;">${esc(data.ad_soyad)}</div>
    `)}
    <table role="presentation" width="100%" border="0" cellpadding="0" cellspacing="0" style="margin-top:16px;">
      <tr>
        <td align="center">
          <a href="${esc(data.dekont_url)}" target="_blank" style="display:inline-block;padding:12px 22px;background-color:#ffffff;border:1px solid #DA291C;color:#DA291C;text-decoration:none;font-family:${FONT_STACK};font-weight:700;font-size:13px;border-radius:8px;margin:4px 6px;">
            Dekont Belgesini Aç
          </a>
          <a href="${siteUrl}/admin" target="_blank" style="display:inline-block;padding:12px 22px;background-color:#DA291C;color:#ffffff;text-decoration:none;font-family:${FONT_STACK};font-weight:700;font-size:13px;border-radius:8px;margin:4px 6px;">
            Admin Paneli &rarr;
          </a>
        </td>
      </tr>
    </table>
  `,
    {
      variant: 'admin',
      preheader: `Dekont yüklendi: #${data.siparis_no} (${data.ad_soyad})`,
    }
  )
}

// ═══════════════════════════════════════════════════════════════════════════════
// ADMİN E-POSTASI — İletişim Formu
// ═══════════════════════════════════════════════════════════════════════════════

export function iletisimAdminHTML(data: {
  ad: string
  soyad?: string | null
  telefon?: string | null
  email: string
  konu?: string | null
  mesaj: string
}): string {
  const adSoyad = [data.ad, data.soyad].filter(Boolean).join(' ')
  return emailShell(
    `
    ${header('Yeni İletişim Formu Mesajı', data.konu ? `Konu: <strong style="color:#0f172a;">${esc(data.konu)}</strong>` : 'Sescim.com İletişim Formu')}
    ${infoBox(`
      ${label('Gönderen Bilgileri')}
      <div style="color:#334155;font-size:14px;line-height:23px;">
        <strong style="color:#0f172a;">Ad Soyad:</strong> ${esc(adSoyad)}<br>
        <strong style="color:#0f172a;">E-posta:</strong> <a href="mailto:${esc(data.email)}" style="color:#DA291C;text-decoration:none;font-weight:600;">${esc(data.email)}</a>
        ${data.telefon ? `<br><strong style="color:#0f172a;">Telefon:</strong> ${esc(data.telefon)}` : ''}
      </div>
    `)}
    ${infoBox(`
      ${label('Mesaj İçeriği')}
      <div style="color:#0f172a;font-size:14px;line-height:22px;white-space:pre-wrap;">${esc(data.mesaj)}</div>
    `)}
    ${ctaButton(`mailto:${data.email}`, 'E-posta ile Yanıtla &rarr;', 'secondary')}
  `,
    {
      variant: 'admin',
      preheader: `İletişim mesajı: ${adSoyad}${data.konu ? ` — ${data.konu}` : ''}`,
    }
  )
}

// ═══════════════════════════════════════════════════════════════════════════════
// BAYİ E-POSTALARI — Onaylandı & Askıya Alındı
// ═══════════════════════════════════════════════════════════════════════════════

export function bayiOnaylandiHTML(data: {
  firma_adi: string
  yetkili_adi: string
  panel_url: string
  otp_url?: string
  is_yeni_kullanici?: boolean
}): string {
  const sifreSection =
    data.is_yeni_kullanici && data.otp_url
      ? `
    ${infoBox(`
      ${label('Şifrenizi Belirleyin')}
      Bayi panelinize erişim için <strong style="color:#0f172a;">şifrenizi belirlemeniz</strong> gerekmektedir.<br><br>
      Aşağıdaki butona tıklayarak tek kullanımlık doğrulama bağlantısı ile şifrenizi tanımlayabilirsiniz.
    `)}
    ${ctaButton(data.otp_url, 'Şifremi Belirle &rarr;')}
  `
      : ctaButton(data.panel_url, 'Bayi Paneline Giriş Yap &rarr;')

  return emailShell(
    `
    ${header('Bayi Hesabınız Onaylandı', 'sescim.com B2B Bayi Ağı')}
    ${statusBadge('green', '✅', 'Bayi başvurunuz onaylandı. Sescim B2B ağına hoş geldiniz!')}
    ${infoBox(`
      ${label('Bayi Yetkili Bilgileri')}
      <div style="color:#334155;font-size:14px;line-height:23px;">
        Firma: <strong style="color:#0f172a;">${esc(data.firma_adi)}</strong><br>
        Yetkili: <strong style="color:#0f172a;">${esc(data.yetkili_adi)}</strong>
      </div>
    `)}
    ${infoBox(`
      Sayın <strong style="color:#0f172a;">${esc(data.yetkili_adi)}</strong>,<br><br>
      <strong>${esc(data.firma_adi)}</strong> adına oluşturduğunuz bayi kaydı onaylanmıştır.
      Artık toptan ve bayi fiyatlarımıza erişebilir, özel sipariş listesi oluşturabilir ve anlık stok durumlarını görebilirsiniz.
    `)}
    ${sifreSection}
  `,
    { preheader: `${data.firma_adi} bayi başvurunuz onaylandı!` }
  )
}

export function bayiAskiyaAlindiHTML(data: {
  firma_adi: string
  yetkili_adi: string
}): string {
  return emailShell(
    `
    ${header('Bayi Hesabınız Askıya Alındı', 'sescim.com B2B Bayi Ağı')}
    ${statusBadge('amber', '⚠️', 'Bayi hesabınız inceleme amacıyla geçici olarak askıya alınmıştır.')}
    ${infoBox(`
      Sayın <strong style="color:#0f172a;">${esc(data.yetkili_adi)}</strong>,<br><br>
      <strong>${esc(data.firma_adi)}</strong> firmasına ait bayi hesabınız askıya alınmıştır.<br><br>
      Ayrıntılı bilgi almak veya hesabınızı yeniden aktif etmek için müşteri temsilcimizle iletişime geçebilirsiniz.
    `)}
    ${infoBox(`
      ${label('İletişim')}
      <div style="color:#334155;font-size:13px;line-height:22px;">
        <a href="tel:+908503053870" style="color:#DA291C;text-decoration:none;font-weight:700;">0850 305 38 70</a> &nbsp;|&nbsp;
        <a href="mailto:info@sescim.com" style="color:#DA291C;text-decoration:none;font-weight:700;">info@sescim.com</a>
      </div>
    `)}
  `,
    { preheader: `${data.firma_adi} bayi hesabınız geçici olarak askıya alındı.` }
  )
}

// ═══════════════════════════════════════════════════════════════════════════════
// KAMPANYA & DUYURU E-POSTASI
// ═══════════════════════════════════════════════════════════════════════════════

export function kampanyaHTML(data: {
  baslik: string
  icerik: string
  resim_url?: string
  link_url?: string
}): string {
  const resimSection = data.resim_url
    ? `<div style="margin-bottom:18px;text-align:center;">
         <img src="${esc(data.resim_url)}" alt="${esc(data.baslik)}" width="544" style="display:block;width:100%;max-width:544px;height:auto;border-radius:10px;border:1px solid #e2e8f0;" />
       </div>`
    : ''

  const formatliIcerik = esc(data.icerik).replace(/\\n|\n/g, '<br>')

  return emailShell(
    `
    ${header(esc(data.baslik), 'Özel Kampanya ve Duyuru')}
    ${resimSection}
    ${infoBox(`
      <div style="color:#334155;font-size:15px;line-height:24px;">${formatliIcerik}</div>
    `)}
    ${data.link_url ? ctaButton(data.link_url, 'Fırsatları İncele &rarr;') : ''}
  `,
    { preheader: data.baslik }
  )
}

// ═══════════════════════════════════════════════════════════════════════════════
// TERK EDİLMİŞ SEPET HATIRLATMA E-POSTASI
// ═══════════════════════════════════════════════════════════════════════════════

export function terkedilmisSepetHTML(data: {
  ad_soyad?: string
  urunler: Array<{ ad: string; fiyat: number; adet: number; fotograf?: string }>
  toplam_tutar: number
  sepet_url: string
  kupon_kodu?: string
}): string {
  const urunListesiHtml = data.urunler
    .map(
      (u) => `
    <tr>
      <td style="padding:12px 14px;border-bottom:1px solid #e2e8f0;">
        <table role="presentation" width="100%" border="0" cellpadding="0" cellspacing="0">
          <tr>
            ${
              u.fotograf
                ? `<td width="62" valign="middle" style="padding-right:12px;">
                    <img src="${esc(u.fotograf)}" alt="${esc(u.ad)}" width="52" height="52" style="display:block;width:52px;height:52px;object-fit:contain;border-radius:6px;border:1px solid #e2e8f0;background-color:#ffffff;" />
                   </td>`
                : ''
            }
            <td valign="middle" style="font-family:${FONT_STACK};">
              <div style="color:#0f172a;font-size:14px;font-weight:700;line-height:19px;">${esc(u.ad)}</div>
              <div style="color:#64748b;font-size:12px;margin-top:3px;">Adet: ${u.adet} × ${u.fiyat.toLocaleString('tr-TR')} ₺</div>
            </td>
            <td align="right" valign="middle" style="font-family:${FONT_STACK};color:#DA291C;font-weight:800;font-size:14px;white-space:nowrap;padding-left:10px;">
              ${(u.fiyat * u.adet).toLocaleString('tr-TR')} ₺
            </td>
          </tr>
        </table>
      </td>
    </tr>`
    )
    .join('')

  return emailShell(
    `
    ${header('Sepetinizde Ürünler Sizi Bekliyor', 'Sizin için seçtiğiniz ekipmanları ayırdık')}

    <div style="font-family:${FONT_STACK};color:#334155;font-size:14px;line-height:22px;margin-bottom:18px;">
      Merhaba <strong style="color:#0f172a;">${esc(data.ad_soyad || 'Değerli Müziksever')}</strong>,<br>
      Sescim&rsquo;de sepetinize eklediğiniz profesyonel ses ve müzik ekipmanlarını tamamlamadığınızı fark ettik. Stoklarımız sınırlı olduğundan ürünlerinizi kaçırmamanız için hatırlatmak istedik.
    </div>

    <table role="presentation" width="100%" border="0" cellpadding="0" cellspacing="0" style="margin-bottom:18px;border:1px solid #e2e8f0;border-radius:10px;overflow:hidden;border-collapse:separate;">
      ${urunListesiHtml}
      <tr style="background-color:#f8fafc;">
        <td style="padding:14px;">
          <table role="presentation" width="100%" border="0" cellpadding="0" cellspacing="0">
            <tr>
              <td align="left" style="font-family:${FONT_STACK};color:#334155;font-size:12px;font-weight:800;text-transform:uppercase;letter-spacing:0.08em;">Sepet Toplamı</td>
              <td align="right" style="font-family:${FONT_STACK};color:#0f172a;font-size:18px;font-weight:900;">${data.toplam_tutar.toLocaleString('tr-TR')} ₺</td>
            </tr>
          </table>
        </td>
      </tr>
    </table>

    ${
      data.kupon_kodu
        ? `
      <table role="presentation" width="100%" border="0" cellpadding="0" cellspacing="0" style="margin-bottom:18px;background-color:#fef2f2;border:2px dashed #DA291C;border-radius:10px;border-collapse:separate;">
        <tr>
          <td align="center" style="padding:16px;">
            <div style="font-family:${FONT_STACK};color:#991b1b;font-size:11px;font-weight:700;margin-bottom:4px;">Alışverişinizi Tamamlamanız İçin Özel İndirim Kodunuz:</div>
            <div style="font-family:'Courier New',Courier,monospace;color:#0f172a;font-size:24px;font-weight:900;letter-spacing:0.12em;">${esc(data.kupon_kodu)}</div>
            <div style="font-family:${FONT_STACK};color:#64748b;font-size:11px;margin-top:4px;">Ödeme adımında kupon kodunuzu girerek ekstra indirimden faydalanabilirsiniz.</div>
          </td>
        </tr>
      </table>`
        : ''
    }

    ${ctaButton(data.sepet_url, 'Sepetime Dön ve Siparişi Tamamla &rarr;')}

    <div style="text-align:center;margin-top:16px;color:#64748b;font-size:11px;">
      1.999 ₺ Üzeri Ücretsiz Kargo &nbsp;•&nbsp; 2 Yıl Distribütör Garantisi &nbsp;•&nbsp; Hızlı Sevkiyat
    </div>
  `,
    { preheader: `Sepetinizdeki ürünler sizi bekliyor (${data.toplam_tutar.toLocaleString('tr-TR')} ₺).` }
  )
}

// ═══════════════════════════════════════════════════════════════════════════════
// STOK BİLDİRİM E-POSTASI
// ═══════════════════════════════════════════════════════════════════════════════

export function stokBildirimHTML(data: {
  ad_soyad?: string
  urun_adi: string
  urun_url: string
  fiyat?: number
}): string {
  return emailShell(
    `
    ${header('Beklediğiniz Ürün Stokta!', 'Stok bildirim talebiniz güncellendi')}
    ${statusBadge('green', '🔔', 'Takip ettiğiniz ürün yeniden satışa sunuldu.')}

    <div style="font-family:${FONT_STACK};color:#334155;font-size:14px;line-height:22px;margin-bottom:16px;">
      Merhaba <strong style="color:#0f172a;">${esc(data.ad_soyad || 'Değerli Müşterimiz')}</strong>,<br>
      Daha önce stok takibine aldığınız <strong style="color:#0f172a;">&ldquo;${esc(data.urun_adi)}&rdquo;</strong> ürünü yeniden sescim.com stoklarında satışa sunulmuştur.
    </div>

    <table role="presentation" width="100%" border="0" cellpadding="0" cellspacing="0" style="margin-bottom:18px;background-color:#f8fafc;border:1px solid #e2e8f0;border-radius:10px;border-collapse:separate;">
      <tr>
        <td align="center" style="padding:18px;">
          <div style="font-family:${FONT_STACK};color:#0f172a;font-size:17px;font-weight:800;margin-bottom:6px;">${esc(data.urun_adi)}</div>
          ${data.fiyat ? `<div style="font-family:${FONT_STACK};color:#DA291C;font-size:20px;font-weight:900;">${data.fiyat.toLocaleString('tr-TR')} ₺</div>` : ''}
        </td>
      </tr>
    </table>

    ${ctaButton(data.urun_url, 'Ürünü İncele ve Satın Al &rarr;')}

    <div style="text-align:center;margin-top:14px;color:#64748b;font-size:11px;">
      Stoklar hızla tükenebilir. Kaçırmamak için siparişinizi hemen oluşturabilirsiniz.
    </div>
  `,
    { preheader: `Müjde! "${data.urun_adi}" yeniden Sescim stoklarında.` }
  )
}

// ═══════════════════════════════════════════════════════════════════════════════
// ŞİFRE SIFIRLAMA DOĞRULAMA KODU E-POSTASI (OTP)
// ═══════════════════════════════════════════════════════════════════════════════

export function sifreSifirlamaKodHTML(data: { code: string; expiresMinutes?: number }): string {
  const minutes = data.expiresMinutes ?? 15
  return emailShell(
    `
    ${header('Şifre Sıfırlama Kodunuz', 'Sescim hesap güvenliği doğrulaması')}
    <div style="font-family:${FONT_STACK};color:#334155;font-size:14px;line-height:22px;margin-bottom:20px;">
      Sescim.com hesabınız için şifre sıfırlama talebinde bulundunuz. Yeni şifrenizi belirlemek için aşağıdaki 6 haneli doğrulama kodunu kullanabilirsiniz:
    </div>

    <table role="presentation" width="100%" border="0" cellpadding="0" cellspacing="0" style="margin-bottom:20px;background-color:#fef2f2;border:2px dashed #DA291C;border-radius:12px;border-collapse:separate;">
      <tr>
        <td align="center" style="padding:22px 16px;">
          <div style="font-family:'Courier New',Courier,monospace;font-size:38px;line-height:42px;font-weight:900;letter-spacing:10px;color:#DA291C;padding-left:10px;">
            ${esc(data.code)}
          </div>
        </td>
      </tr>
    </table>

    ${statusBadge('amber', '⏱️', `Bu kod güvenlik nedeniyle ${minutes} dakika boyunca geçerlidir.`)}

    <div style="font-family:${FONT_STACK};color:#64748b;font-size:12px;line-height:19px;">
      Eğer bu talebi siz yapmadıysanız lütfen bu e-postayı dikkate almayınız. Hesabınız tamamen güvendedir.
    </div>
  `,
    { preheader: `Sescim şifre sıfırlama kodunuz: ${data.code} (${minutes} dk geçerli).` }
  )
}

// ═══════════════════════════════════════════════════════════════════════════════
// ÜYEYE ÖZEL İNDİRİM KUPONU E-POSTASI
// ═══════════════════════════════════════════════════════════════════════════════

export function ozelKuponHTML(data: {
  ad_soyad?: string
  kod: string
  indirim_etiketi: string
  aciklama: string
  min_tutar_metni?: string
  son_kullanim_tarihi: string
  sepet_url: string
}): string {
  return emailShell(
    `
    ${header('Size Özel İndirim Kuponunuz Hazır!', 'Hesabınıza tanımlanan tek kullanımlık ayrıcalık')}
    <div style="font-family:${FONT_STACK};color:#334155;font-size:14px;line-height:22px;margin-bottom:18px;">
      ${data.ad_soyad ? `Merhaba <strong style="color:#0f172a;">${esc(data.ad_soyad)}</strong>,<br>` : 'Merhaba,<br>'}
      Sescim.com hesabınıza size özel tek kullanımlık <strong style="color:#DA291C;">${esc(data.indirim_etiketi)}</strong> kuponu tanımlandı.
    </div>

    <table role="presentation" width="100%" border="0" cellpadding="0" cellspacing="0" style="margin-bottom:18px;background-color:#fef2f2;border:2px dashed #DA291C;border-radius:12px;border-collapse:separate;">
      <tr>
        <td align="center" style="padding:20px 18px;">
          <div style="font-family:${FONT_STACK};color:#991b1b;font-size:11px;text-transform:uppercase;letter-spacing:0.14em;font-weight:800;">Kupon Kodunuz</div>
          <div style="font-family:'Courier New',Courier,monospace;color:#0f172a;font-size:28px;line-height:34px;font-weight:900;letter-spacing:3px;margin:8px 0;">
            ${esc(data.kod)}
          </div>
          <div style="font-family:${FONT_STACK};color:#475569;font-size:12px;line-height:18px;">
            ${esc(data.aciklama)}${data.min_tutar_metni ? esc(data.min_tutar_metni) : ''}<br>
            Son kullanım tarihi: <strong style="color:#0f172a;">${esc(data.son_kullanim_tarihi)}</strong>
          </div>
        </td>
      </tr>
    </table>

    ${ctaButton(data.sepet_url, 'Sepette Hemen Kullan &rarr;')}
  `,
    { preheader: `Size özel ${data.indirim_etiketi} kuponunuz: ${data.kod}` }
  )
}
