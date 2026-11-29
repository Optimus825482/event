export const SITE_NAME = "Merit Entertainment";
export const SITE_TAGLINE = "Konser & Gala Biletleri";

/** Altın vektör logo (bilet1 varlığı); oran 280×132. */
export const BRAND_LOGO = {
  src: "/brand/merit-entertainment-logo.svg",
  width: 280,
  height: 132,
  homeLabel: `${SITE_NAME} — Ana sayfa`,
} as const;

/** Ana uygulamanın (web) herkese açık adresi; tanımlı değilse "Masamı bul" bağlantısı gösterilmez. */
const MAIN_SITE_URL = process.env.NEXT_PUBLIC_MAIN_SITE_URL?.trim().replace(/\/+$/, "");

export const FIND_TABLE_LINK = MAIN_SITE_URL ? { href: `${MAIN_SITE_URL}/masam`, label: "Masamı bul" } : null;

export const NAV_ITEMS: { href: string; label: string }[] = [
  { href: "/", label: "Ana Sayfa" },
  { href: "/etkinlikler", label: "Yaklaşan Etkinlikler" },
  { href: "/takvim", label: "Etkinlik Takvimi" },
  { href: "/biletimi-bul", label: "Biletim (PNR)" },
  ...(FIND_TABLE_LINK ? [FIND_TABLE_LINK] : []),
  { href: "/hakkimizda", label: "Hakkımızda" },
];

export const NAV_CTA = { href: "/etkinlikler", label: "Bilet Al" } as const;

export const FOOTER_DESCRIPTION =
  "Kuzey Kıbrıs'ın en prestijli gala salonlarında dünya standartlarında sahne prodüksiyonları ve unutulmaz konser geceleri.";

export const FOOTER_EXPLORE = [
  ...NAV_ITEMS,
  { href: "/sss", label: "Sık Sorulan Sorular" },
  { href: "/iade", label: "İade Koşulları" },
] as const;

export const FOOTER_LEGAL = [
  { href: "/kvkk", label: "KVKK" },
  { href: "/mesafeli-satis", label: "Mesafeli Satış" },
] as const;

export const CONTACT = {
  venue: "Merit Royal Diamond Hotel & Spa",
  address: "Alsancak, Girne / KKTC",
  phone: "+90 392 650 40 00",
  phoneHref: "tel:+903926504000",
  email: "entertainment@merithotels.com",
} as const;

export const COPYRIGHT = "© 2026 Merit Entertainment. Tüm hakları saklıdır.";

export function isCurrentPath(pathname: string, href: string): boolean {
  if (href === "/") return pathname === "/";
  return pathname === href || pathname.startsWith(`${href}/`);
}
