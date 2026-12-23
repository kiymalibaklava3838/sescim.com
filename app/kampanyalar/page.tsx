import Image from 'next/image';
import Link from 'next/link';
import { Tag, Sparkles, ArrowRight, ShieldCheck, Truck, CreditCard, Gift, Snowflake, Clock } from 'lucide-react';
import { createClient } from '@supabase/supabase-js';
import { unstable_cache } from 'next/cache';
import KampanyalarCoupons from '@/components/KampanyalarCoupons';
import CampaignBadge from '@/components/CampaignBadge';
import SpecialSectionExplorer from '@/components/SpecialSectionExplorer';
import DailyDealsTimer from '@/components/DailyDealsTimer';
import NewYearKampanyalarHero from '@/components/NewYearKampanyalarHero';
import {
  BADGE_COLOR_THEMES,
  getFlashCampaignMetaMap,
  normalizeFlashMeta,
  type FlashCampaignMeta,
} from '@/lib/flash-campaign';
import { createAkdagServerClient } from '@/lib/supabase-akdag';
import { createServerSupabaseClient } from '@/lib/supabase-server';
import { LIGHT_PRODUCT_FIELDS } from '@/lib/product-queries';
import { getSescimPricingMap } from '@/lib/sescim-pricing';
import { isNewYearCampaignMeta } from '@/lib/seasonal-theme';
import { getSeasonalThemeConfig } from '@/lib/seasonal-theme-server';
import { getSiteUrl } from '@/lib/site-url';

export const revalidate = 300; // 5 dakika Vercel Edge CDN önbelleği + admin kaydında anında revalidate

export async function generateMetadata() {
  const { newYearEnabled: newYearActive } = await getSeasonalThemeConfig();
  const baseUrl = getSiteUrl();
  const rawTitle = newYearActive
    ? 'Yılbaşı Kampanyaları & İndirim Kuponları'
    : 'Kampanyalar & İndirim Kuponları';
  const description = newYearActive
    ? 'Sescim Yılbaşı Büyük Müzik & Sahne Kampanyası! Seçili ses, ışık, stüdyo ve DJ ekipmanlarında yılbaşına özel indirimler ve güncel kupon kodları.'
    : 'Sescim güncel indirim kuponları, hoşgeldin fırsatları ve profesyonel ses-ışık ekipmanı kampanyaları.';
  return {
    title: rawTitle,
    description,
    alternates: {
      canonical: `${baseUrl}/kampanyalar`,
    },
    openGraph: {
      title: `${rawTitle} | Sescim`,
      description,
      url: `${baseUrl}/kampanyalar`,
      images: [{ url: `${baseUrl}/og-default.png`, width: 1200, height: 630, alt: rawTitle }],
    },
  };
}

const getInitialCoupons = unstable_cache(
  async () => {
    try {
      const supabase = createClient(
        process.env.NEXT_PUBLIC_SUPABASE_URL!,
        process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
        { auth: { autoRefreshToken: false, persistSession: false } }
      );
      const { data } = await supabase
        .from('kuponlar')
        .select('*')
        .eq('aktif', true)
        .order('created_at', { ascending: false });

      if (!data) return [];

      const now = Date.now();
      return data.filter((k: any) => {
        if (k.ozel_mi === true) return false;
        if (k.gecerlilik_tarihi && new Date(k.gecerlilik_tarihi).getTime() < now) return false;
        if (k.max_kullanim && (k.kullanim_sayisi || 0) >= k.max_kullanim) return false;
        return true;
      });
    } catch {
      return [];
    }
  },
  ['kampanyalar-initial-coupons'],
  { revalidate: 1800, tags: ['coupons'] }
);

async function getActiveCustomDealsData(includeNewYearProducts: boolean) {
  try {
    const supabase = createClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
      { auth: { autoRefreshToken: false, persistSession: false } }
    );
    const nowIso = new Date().toISOString();
    const [{ data: deals }, metaMap] = await Promise.all([
      supabase
        .from('flas_indirimler')
        .select('*')
        .eq('aktif', true)
        .lte('baslangic_tarihi', nowIso)
        .gt('bitis_tarihi', nowIso)
        .order('bitis_tarihi', { ascending: true }),
      getFlashCampaignMetaMap(),
    ]);

    const grouped = new Map<string, { meta: FlashCampaignMeta; count: number; nearestEnd: string }>();
    const newYearDeals: Array<{ row: any; meta: FlashCampaignMeta }> = [];

    for (const d of deals || []) {
      const meta = normalizeFlashMeta(metaMap[d.id]);
      if (meta.kampanya_tipi !== 'ozel') continue;

      if (includeNewYearProducts && isNewYearCampaignMeta(meta)) {
        newYearDeals.push({ row: d, meta });
      }

      const existing = grouped.get(meta.kampanya_slug);
      if (existing) {
        existing.count += 1;
        if (new Date(d.bitis_tarihi).getTime() < new Date(existing.nearestEnd).getTime()) {
          existing.nearestEnd = d.bitis_tarihi;
        }
      } else {
        grouped.set(meta.kampanya_slug, { meta, count: 1, nearestEnd: d.bitis_tarihi });
      }
    }

    let newYearProducts: any[] = [];
    const newYearNearestEnd = newYearDeals[0]?.row?.bitis_tarihi || null;

    if (includeNewYearProducts && newYearDeals.length > 0) {
      const urunIds = Array.from(new Set(newYearDeals.map((d) => d.row.urun_id)));
      const dealByUrunId = new Map(newYearDeals.map((d) => [d.row.urun_id, d]));

      const [akdagSupabase, sescimSupabase] = await Promise.all([
        createAkdagServerClient(),
        createServerSupabaseClient(),
      ]);

      const [akdagRes, sescimRes, pricingMap] = await Promise.all([
        akdagSupabase.from('urunler').select(LIGHT_PRODUCT_FIELDS).in('id', urunIds),
        sescimSupabase
          ? sescimSupabase.from('urunler').select(LIGHT_PRODUCT_FIELDS).in('id', urunIds)
          : Promise.resolve({ data: [] as any[] }),
        getSescimPricingMap(urunIds),
      ]);

      const combinedMap = new Map<string, any>();
      (akdagRes.data || []).forEach((p: any) => combinedMap.set(p.id, p));
      (sescimRes.data || []).forEach((p: any) => {
        if (!combinedMap.has(p.id)) combinedMap.set(p.id, p);
      });

      newYearProducts = urunIds
        .map((id) => combinedMap.get(id))
        .filter(Boolean)
        .map((p: any) => {
          const pricing = pricingMap.get(p.id);
          const deal = dealByUrunId.get(p.id);
          const indirimliFiyat = deal ? Number(deal.row.indirimli_fiyat) : (pricing?.sescim_indirimli_fiyat ?? null);
          const indirimliPB = deal?.row?.fiyat_para_birimi || pricing?.sescim_indirimli_fiyat_pb || null;
          return {
            ...p,
            sescim_fiyat: pricing?.sescim_fiyat ?? null,
            sescim_indirimli_fiyat: indirimliFiyat,
            sescim_indirimli_fiyat_pb: indirimliPB,
            flas_kampanya: deal?.meta ?? pricing?.flas_kampanya ?? null,
            flas_bitis_tarihi: deal?.row?.bitis_tarihi ?? pricing?.flas_bitis_tarihi ?? null,
            sescim_aktif: pricing?.sescim_aktif ?? true,
            sescim_stok: pricing?.sescim_stok ?? null,
            sescim_stok_durumu: pricing?.sescim_stok_durumu ?? null,
            fiyat_sorunuz: pricing?.fiyat_sorunuz ?? false,
            fiyat_acik: pricing?.fiyat_acik ?? false,
            has_variants: pricing?.has_variants ?? false,
          };
        })
        .filter((p) => p.sescim_aktif !== false);
    }

    return {
      customCampaigns: Array.from(grouped.values()),
      newYearProducts,
      newYearNearestEnd,
    };
  } catch (e) {
    console.error('[kampanyalar] deals fetch error:', e);
    return {
      customCampaigns: [],
      newYearProducts: [],
      newYearNearestEnd: null,
    };
  }
}

const defaultKampanyalar = [
  {
    id: 1,
    title: 'Profesyonel Stüdyo & Kayıt Sistemleri',
    description: 'Rode, Shure, PreSonus ve Behringer stüdyo kayıt ekipmanlarında Akdağ Elektronik distribütör güvencesiyle özel fiyatlar.',
    image: 'https://images.unsplash.com/photo-1598488035139-bdbb2231ce04?q=80&w=2070&auto=format&fit=crop',
    link: '/urunler/studyo-ve-kayit',
    badge: 'Stüdyo Fırsatı',
    color: 'from-orange-600 to-red-600',
  },
  {
    id: 2,
    title: 'Canlı Performans & Sahne Seslendirme',
    description: 'Aktif kabin hoparlörler, dijital mikserler ve kablosuz telsiz mikrofon sistemlerinde sahneye hazır çözümler.',
    image: 'https://images.unsplash.com/photo-1516450360452-9312f5e86fc7?q=80&w=2070&auto=format&fit=crop',
    link: '/urunler/ses-sistemleri',
    badge: 'Sahne & Konser',
    color: 'from-blue-600 to-indigo-700',
  },
  {
    id: 3,
    title: 'Sescim Haftası & Outlet Fırsatları',
    description: "Her Cuma 20.00'da yenilenen Sescim Haftası indirimleri ve sınırlı stoklu garantili outlet ürünlerini kaçırmayın.",
    image: 'https://images.unsplash.com/photo-1598653222000-6b7b7a552625?q=80&w=2070&auto=format&fit=crop',
    link: '/firsatlar',
    badge: 'Sescim Haftası',
    color: 'from-red-600 to-purple-800',
  },
];

const newYearKampanyalar = [
  {
    id: 1,
    title: 'Yeni Yılda Stüdyonu Yenile',
    description: 'Rode, Shure, PreSonus ve Behringer stüdyo kayıt ekipmanlarında yılbaşına özel hediye fikirleri ve distribütör güvencesi.',
    image: 'https://images.unsplash.com/photo-1598488035139-bdbb2231ce04?q=80&w=2070&auto=format&fit=crop',
    link: '/urunler/studyo-ve-kayit',
    badge: 'Yılbaşı Stüdyo Seçkisi',
    color: 'from-[#1a0d14] via-[#7f1d1d] to-[#121e33]',
  },
  {
    id: 2,
    title: 'Yılbaşı Sahnesine Hazır Ol',
    description: 'Aktif kabin hoparlörler, dijital mikserler, sahne ışıkları ve telsiz mikrofon sistemlerinde yeni yıl organizasyonlarına hazır çözümler.',
    image: 'https://images.unsplash.com/photo-1516450360452-9312f5e86fc7?q=80&w=2070&auto=format&fit=crop',
    link: '/urunler/ses-sistemleri',
    badge: 'Sahne & Organizasyon',
    color: 'from-[#0b1324] via-[#132a3e] to-[#0f3d2e]',
  },
  {
    id: 3,
    title: 'Sescim Haftası & Outlet Yılbaşı Fırsatları',
    description: "Her Cuma 20.00'da yenilenen Sescim Haftası indirimlerini ve sınırlı stoklu garantili outlet ürünlerini yılbaşı bitmeden yakalayın.",
    image: 'https://images.unsplash.com/photo-1598653222000-6b7b7a552625?q=80&w=2070&auto=format&fit=crop',
    link: '/firsatlar',
    badge: 'Sınırlı Stok Fırsatı',
    color: 'from-[#240f17] via-[#991b1b] to-[#78350f]',
  },
];

export default async function KampanyalarPage() {
  const { newYearEnabled: newYearActive } = await getSeasonalThemeConfig();
  const [coupons, dealsData] = await Promise.all([
    getInitialCoupons(),
    getActiveCustomDealsData(newYearActive),
  ]);
  const { customCampaigns, newYearProducts, newYearNearestEnd } = dealsData;
  const baseUrl = getSiteUrl();

  // Yılbaşı teması aktifken, zaten üstte vitrin olarak gösterilen yılbaşı kampanyasını alttaki kartlarda tekrarlama
  const otherCustomCampaigns = newYearActive
    ? customCampaigns.filter(({ meta }) => !isNewYearCampaignMeta(meta))
    : customCampaigns;

  const kampanyalar = newYearActive ? newYearKampanyalar : defaultKampanyalar;

  const breadcrumbJsonLd = {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: [
      {
        '@type': 'ListItem',
        position: 1,
        name: 'Ana Sayfa',
        item: baseUrl,
      },
      {
        '@type': 'ListItem',
        position: 2,
        name: newYearActive ? 'Yılbaşı Kampanyaları' : 'Kampanyalar',
        item: `${baseUrl}/kampanyalar`,
      },
    ],
  };

  return (
    <div className="min-h-screen bg-slate-50 py-8 sm:py-12 px-4 sm:px-6 lg:px-8 font-body text-slate-800">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbJsonLd) }}
      />
      <div className="max-w-7xl mx-auto">
        {/* Header / Hero */}
        {newYearActive ? (
          <NewYearKampanyalarHero
            dealCount={newYearProducts.length}
            couponCount={coupons.length}
          />
        ) : (
          <div className="text-center mb-12">
            <div className="inline-flex items-center gap-2 bg-brand-red/10 text-brand-red px-3.5 py-1.5 rounded-full text-xs font-display font-bold uppercase tracking-wider mb-3">
              <Sparkles size={14} /> Fırsatlar &amp; Kuponlar
            </div>
            <h1 className="text-3xl sm:text-4xl lg:text-5xl font-display font-black text-slate-900 tracking-tight mb-4">
              Kampanyalar ve İndirim Kodları
            </h1>
            <p className="text-slate-500 max-w-2xl mx-auto text-sm sm:text-base font-body">
              Sescim.com&apos;a özel güncel kupon kodlarını kopyalayarak sepette hemen kullanabilir, güncel kampanya dönemlerindeki avantajlardan faydalanabilirsiniz.
            </p>
          </div>
        )}

        {/* YILBAŞINA ÖZEL İNDİRİMLİ ÜRÜNLER VİTRİNİ (Admin → Fırsatlar'dan "Yılbaşı" seçilenler) */}
        {newYearActive && (
          <section
            id="yilbasi-urunleri"
            className="scroll-mt-24 mb-14 bg-white border border-amber-200/80 rounded-3xl overflow-hidden shadow-sm"
          >
            {/* İnce yılbaşı renk şeridi */}
            <div className="h-1.5 w-full bg-gradient-to-r from-brand-red via-amber-400 to-emerald-600" />

            <div className="p-5 sm:p-8">
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-6 mb-6 border-b border-amber-100">
                <div className="space-y-1.5">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-gradient-to-r from-brand-red to-red-600 text-white text-[10px] font-display font-black uppercase tracking-wider shadow-xs">
                      <Gift size={12} /> Yılbaşı Özel Seçkisi
                    </span>
                    {newYearProducts.length > 0 && (
                      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-amber-50 border border-amber-200 text-amber-800 text-[10px] font-display font-bold uppercase tracking-wider">
                        <Snowflake size={11} className="text-brand-red" />
                        {newYearProducts.length} İndirimli Ürün
                      </span>
                    )}
                  </div>
                  <h2 className="text-2xl sm:text-3xl font-display font-black text-slate-900 uppercase tracking-tight">
                    Yılbaşı Fırsat Ürünleri
                  </h2>
                  <p className="text-xs sm:text-sm text-slate-500 font-body">
                    Yılbaşı kampanyasına özel indirimli fiyatlarla satışa sunulan seçili ekipmanları filtreleyip hemen sepetinize ekleyin.
                  </p>
                </div>

                {newYearNearestEnd ? (
                  <div className="shrink-0 bg-gradient-to-br from-slate-950 via-[#121e33] to-[#1f1018] text-white border border-amber-300/30 rounded-2xl px-4 py-3 flex flex-col items-start md:items-end gap-1 shadow-sm">
                    <div className="flex items-center gap-1.5 text-[10px] font-display font-bold uppercase tracking-widest text-amber-300">
                      <Clock size={12} />
                      <span>Fırsat Bitişine Kalan</span>
                    </div>
                    <DailyDealsTimer targetDate={newYearNearestEnd} />
                  </div>
                ) : (
                  <Link
                    href="/urunler"
                    className="shrink-0 inline-flex items-center gap-1.5 text-xs font-display font-bold uppercase tracking-wider text-brand-red hover:underline"
                  >
                    Tüm Kataloğu Gör <ArrowRight size={14} />
                  </Link>
                )}
              </div>

              {newYearProducts.length > 0 ? (
                <SpecialSectionExplorer
                  products={newYearProducts}
                  sectionType="kampanya"
                  sectionTitle="Yılbaşı İndirimi"
                />
              ) : (
                <div className="py-12 px-4 text-center rounded-2xl bg-gradient-to-br from-slate-50 via-amber-50/40 to-red-50/30 border border-dashed border-amber-300/70">
                  <div className="w-14 h-14 rounded-2xl bg-gradient-to-br from-brand-red/10 to-amber-100 border border-amber-200 text-brand-red flex items-center justify-center mx-auto mb-4">
                    <Gift size={26} />
                  </div>
                  <h3 className="font-display font-black text-lg sm:text-xl text-slate-900 uppercase tracking-tight mb-1.5">
                    Yılbaşı Fırsat Ürünleri Hazırlanıyor
                  </h3>
                  <p className="text-xs sm:text-sm text-slate-500 max-w-md mx-auto mb-5 leading-relaxed">
                    Yılbaşına özel indirimli ürünler çok yakında burada listelenecek. Bu arada Sescim Haftası fırsatlarını ve aktif indirim kuponlarını inceleyebilirsiniz.
                  </p>
                  <div className="flex flex-wrap items-center justify-center gap-3">
                    <Link
                      href="/firsatlar"
                      className="btn-primary text-xs py-2.5 px-5 rounded-xl font-display font-bold uppercase tracking-wider"
                    >
                      Sescim Haftası Fırsatları
                    </Link>
                    <Link
                      href="/urunler"
                      className="btn-outline text-xs py-2.5 px-5 rounded-xl font-display font-bold uppercase tracking-wider"
                    >
                      Tüm Ürünleri Keşfet
                    </Link>
                  </div>
                </div>
              )}
            </div>
          </section>
        )}

        {/* Dynamic Coupon Grid */}
        <div id="kuponlar" className="scroll-mt-24 mb-16">
          <div className="flex items-center justify-between gap-4 mb-6">
            <div className="flex items-center gap-2.5">
              <div className={newYearActive ? 'w-9 h-9 rounded-xl bg-gradient-to-br from-brand-red/10 to-amber-100 border border-amber-200 flex items-center justify-center text-brand-red' : ''}>
                <Tag className="text-brand-red" size={20} />
              </div>
              <div>
                <h2 className="text-xl font-display font-black text-slate-900 uppercase tracking-wide">
                  {newYearActive ? 'Yılbaşına Özel Aktif İndirim Kuponları' : 'Aktif İndirim Kuponları'}
                </h2>
                {newYearActive && (
                  <p className="text-xs text-slate-500">Kodu tek tıkla kopyalayıp sepet aşamasında anında kullanabilirsiniz.</p>
                )}
              </div>
            </div>
            <Link
              href="/hesabim"
              className="text-xs text-brand-red hover:text-red-700 font-display font-bold uppercase tracking-wider transition-colors hidden sm:inline"
            >
              Özel Kupon Tanımla &gt;
            </Link>
          </div>

          <KampanyalarCoupons initialCoupons={coupons} />
        </div>

        {/* Guarantees Strip */}
        <div
          className={`grid grid-cols-1 md:grid-cols-3 gap-4 mb-16 p-6 rounded-2xl border shadow-sm ${
            newYearActive
              ? 'bg-gradient-to-r from-white via-[#fffdf8] to-white border-amber-200/80'
              : 'bg-white border-slate-200'
          }`}
        >
          <div className="flex items-center gap-4">
            <div className="w-12 h-12 rounded-xl bg-red-50 text-brand-red flex items-center justify-center shrink-0">
              <ShieldCheck size={24} />
            </div>
            <div>
              <h4 className="font-display font-bold text-sm text-slate-900">Orijinal Ürün &amp; Distribütör Güvencesi</h4>
              <p className="text-xs text-slate-500">Tüm ürünler Akdağ Elektronik ve resmi distribütör garantilidir.</p>
            </div>
          </div>
          <div className="flex items-center gap-4">
            <div className="w-12 h-12 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center shrink-0">
              <Truck size={24} />
            </div>
            <div>
              <h4 className="font-display font-bold text-sm text-slate-900">Hızlı &amp; Sigortalı Kargo</h4>
              <p className="text-xs text-slate-500">Özel korumalı ambalajında hasarsız teslimat güvencesi.</p>
            </div>
          </div>
          <div className="flex items-center gap-4">
            <div className="w-12 h-12 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0">
              <CreditCard size={24} />
            </div>
            <div>
              <h4 className="font-display font-bold text-sm text-slate-900">Güvenli Ödeme &amp; Taksit</h4>
              <p className="text-xs text-slate-500">256-Bit SSL korumalı online ödeme ve vade farksız taksit imkanı.</p>
            </div>
          </div>
        </div>

        {/* Aktif Özel Kampanyalar (Kara Cuma vb. diğer dinamik kampanyalar) */}
        {otherCustomCampaigns.length > 0 && (
          <div className="mb-14">
            <div className="flex items-center gap-2 mb-5">
              <Sparkles className="text-brand-red" size={20} />
              <h2 className="text-xl font-display font-black text-slate-900 uppercase tracking-wide">
                {newYearActive ? 'Diğer Aktif Özel Kampanyalar' : 'Aktif Özel Kampanyalar'}
              </h2>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {otherCustomCampaigns.map(({ meta, count }) => {
                const theme = BADGE_COLOR_THEMES[meta.rozet_rengi] || BADGE_COLOR_THEMES.black;
                const isDark = meta.rozet_rengi === 'black';
                return (
                  <Link
                    key={meta.kampanya_slug}
                    href={`/kampanya/${meta.kampanya_slug}`}
                    className={`group rounded-2xl border p-6 flex flex-col justify-between gap-4 transition-all hover:shadow-lg ${
                      isDark
                        ? 'bg-gradient-to-br from-slate-950 via-slate-900 to-slate-950 text-white border-amber-400/30'
                        : `${theme.bannerBg} ${theme.bannerBorder}`
                    }`}
                  >
                    <div className="space-y-2.5">
                      <div className="flex items-center justify-between gap-2">
                        <CampaignBadge kampanya={meta} size="sm" />
                        <span
                          className={`text-xs font-display font-bold uppercase tracking-wider ${
                            isDark ? 'text-amber-300' : 'text-slate-600'
                          }`}
                        >
                          {count} İndirimli Ürün
                        </span>
                      </div>
                      <h3
                        className={`font-display font-black text-2xl uppercase tracking-tight ${
                          isDark ? 'text-white' : 'text-slate-900'
                        }`}
                      >
                        {meta.kampanya_adi}
                      </h3>
                      {meta.vurgu_metni && (
                        <p className={`text-xs font-body ${isDark ? 'text-slate-300' : 'text-slate-600'}`}>
                          {meta.vurgu_metni}
                        </p>
                      )}
                    </div>
                    <div
                      className={`inline-flex items-center gap-1.5 text-xs font-display font-bold uppercase tracking-wider ${
                        isDark ? 'text-amber-300' : 'text-brand-red'
                      }`}
                    >
                      <span>Kampanya Ürünlerini Gör</span>
                      <ArrowRight size={14} className="group-hover:translate-x-1 transition-transform" />
                    </div>
                  </Link>
                );
              })}
            </div>
          </div>
        )}

        {/* Campaign Banners */}
        <div className="space-y-6">
          <div className="flex items-center gap-2">
            {newYearActive && <Gift size={20} className="text-brand-red" />}
            <h2 className="text-xl font-display font-black text-slate-900 uppercase tracking-wide">
              {newYearActive ? 'Yılbaşı Hediye & Kategori Rehberi' : 'Öne Çıkan Kampanya Kategorileri'}
            </h2>
          </div>

          <div className="grid grid-cols-1 gap-6">
            {kampanyalar.map((kampanya) => (
              <div
                key={kampanya.id}
                className={`relative rounded-2xl overflow-hidden group shadow-md hover:shadow-xl transition-all duration-300 border bg-white ${
                  newYearActive ? 'border-amber-200/80' : 'border-slate-200'
                }`}
              >
                <div className="aspect-[16/10] sm:aspect-[24/9] md:aspect-[3/1] relative w-full overflow-hidden">
                  <Image
                    src={kampanya.image}
                    alt={kampanya.title}
                    fill
                    className="object-cover group-hover:scale-105 transition-transform duration-700"
                  />
                  <div className={`absolute inset-0 bg-gradient-to-r ${kampanya.color} mix-blend-multiply opacity-85`} />
                  {newYearActive && (
                    <div className="absolute inset-0 bg-gradient-to-t from-slate-950/60 via-transparent to-transparent" />
                  )}

                  <div className="absolute inset-0 flex flex-col justify-center p-6 sm:p-10 md:p-12">
                    <div className="max-w-2xl text-white relative z-10">
                      <span
                        className={`inline-flex items-center gap-1.5 px-3 py-1 backdrop-blur-sm rounded-full text-xs font-display font-bold uppercase tracking-wider mb-3 border ${
                          newYearActive
                            ? 'bg-amber-400/20 text-amber-200 border-amber-300/40'
                            : 'bg-white/20 text-white border-white/30'
                        }`}
                      >
                        {newYearActive && <Sparkles size={12} />}
                        {kampanya.badge}
                      </span>
                      <h3 className="text-2xl sm:text-3xl md:text-4xl font-display font-black mb-2 text-white">
                        {kampanya.title}
                      </h3>
                      <p className="text-xs sm:text-sm md:text-base text-white/90 mb-5 sm:mb-6 font-body max-w-xl leading-relaxed">
                        {kampanya.description}
                      </p>
                      <Link
                        href={kampanya.link}
                        className={`inline-flex items-center gap-2 px-5 py-2.5 rounded-xl font-display font-bold text-xs uppercase tracking-wider transition-colors shadow-sm ${
                          newYearActive
                            ? 'bg-amber-300 text-slate-950 hover:bg-white'
                            : 'bg-white text-slate-900 hover:bg-brand-red hover:text-white'
                        }`}
                      >
                        Kampanyayı Keşfet <ArrowRight size={14} />
                      </Link>
                    </div>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
