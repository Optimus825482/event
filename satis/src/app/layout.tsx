import type { Metadata, Viewport } from "next";
import { headers } from "next/headers";
import { SiteFooter } from "@/components/site-footer";
import { SiteHeader } from "@/components/site-header";
import { DEFAULT_SHARE_IMAGE, SITE_DESCRIPTION, SITE_NAME, SITE_TAGLINE } from "@/content/site";
import { OlcumIzleyici } from "@/features/olcum/olcum-izleyici";
import { env } from "@/lib/env";
import { COLORS } from "@/lib/theme";
import "./globals.css";

// Kanonik adres (`alternates.canonical`) burada verilmez: alt sayfalara miras kalır ve hepsini ana
// sayfaya bağlar. Her sayfa kendi kanonik yolunu yazar. Open Graph/Twitter başlık ve açıklaması
// verilmediğinde sayfanın `title`/`description` değerinden doldurulur.
export const metadata: Metadata = {
  metadataBase: new URL(env.SITE_URL),
  title: { default: `${SITE_NAME} · ${SITE_TAGLINE}`, template: `%s | ${SITE_NAME}` },
  description: SITE_DESCRIPTION,
  applicationName: SITE_NAME,
  openGraph: {
    type: "website",
    siteName: SITE_NAME,
    locale: "tr_TR",
    images: [DEFAULT_SHARE_IMAGE],
  },
  // Varsayılan görsel dikeydir; geniş kart kırpar. Etkinlik sayfaları kendi geniş kartını yazar.
  twitter: { card: "summary", images: [DEFAULT_SHARE_IMAGE.url] },
};

// interactive-widget: iOS Safari'de klavye açılınca düzen görünümünü küçültür; form alanları klavye altında kalmaz.
// viewport-fit: çentik/Dynamic Island alanlarına taşmayı sağlar; env(safe-area-inset-*) bununla çalışır.
// themeColor: tarayıcı çubuğu sayfa zeminiyle aynı renkte kalır.
export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  interactiveWidget: "resizes-content",
  themeColor: COLORS.bg,
  colorScheme: "dark",
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  // Nonce'u proxy üretir; okumak sayfaları istek başına dinamik yapar (CSP için gerekli).
  await headers();
  return (
    <html lang="tr">
      <body>
        <a
          href="#icerik"
          className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:rounded-full focus:bg-gold focus:px-4 focus:py-2 focus:font-bold focus:text-on-gold"
        >
          İçeriğe geç
        </a>
        <SiteHeader />
        <div id="icerik" tabIndex={-1}>
          {children}
        </div>
        <SiteFooter />
        <OlcumIzleyici />
      </body>
    </html>
  );
}
