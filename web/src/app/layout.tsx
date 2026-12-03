import type { Metadata, Viewport } from "next";
import { Cinzel, Geist, Geist_Mono } from "next/font/google";
import { headers } from "next/headers";
import { NonceProvider } from "@/components/nonce-provider";
import { PendingSignOut } from "@/components/layout/pending-sign-out";
import "./globals.css";

const geistSans = Geist({ variable: "--font-geist-sans", subsets: ["latin", "latin-ext"] });
const geistMono = Geist_Mono({ variable: "--font-geist-mono", subsets: ["latin", "latin-ext"] });
/** Modül adı (ENTERTAINMENT vb.) için klasik büyük harf görünümlü serif display fontu. */
const cinzel = Cinzel({ variable: "--font-cinzel", subsets: ["latin", "latin-ext"], weight: ["600", "700"] });

const APP_NAME = "EventFlow PRO";
const APP_DEFAULT_TITLE = "EventFlow PRO - Etkinlik Yönetim Sistemi";
// Sayfalar başlığı "… | EventFlow" olarak kendileri verir; şablon yinelemeye yol açardı.
const APP_TITLE_TEMPLATE = "%s";
const APP_DESCRIPTION = "Yeni nesil etkinlik yönetim, planlama ve deneyim ekosistemi";

export const metadata: Metadata = {
  applicationName: APP_NAME,
  title: { default: APP_DEFAULT_TITLE, template: APP_TITLE_TEMPLATE },
  description: APP_DESCRIPTION,
  appleWebApp: { capable: true, statusBarStyle: "black-translucent", title: APP_NAME },
  formatDetection: { telephone: false },
  // /favicon.ico dosya kuralıyla (`app/favicon.ico`) sunulur.
  icons: {
    icon: [
      { url: "/favicon-16x16.png", sizes: "16x16", type: "image/png" },
      { url: "/favicon-32x32.png", sizes: "32x32", type: "image/png" },
    ],
    apple: "/apple-touch-icon.png",
  },
  openGraph: {
    type: "website",
    siteName: APP_NAME,
    title: { default: APP_DEFAULT_TITLE, template: APP_TITLE_TEMPLATE },
    description: APP_DESCRIPTION,
    locale: "tr_TR",
  },
  twitter: {
    card: "summary_large_image",
    title: { default: APP_DEFAULT_TITLE, template: APP_TITLE_TEMPLATE },
    description: APP_DESCRIPTION,
  },
};

export const viewport: Viewport = {
  themeColor: "#0f172a",
  width: "device-width",
  initialScale: 1,
  maximumScale: 5,
  userScalable: true,
  // Çentik/Dynamic Island alanlarına taşmayı sağlar; env(safe-area-inset-*) ancak bununla çalışır.
  viewportFit: "cover",
  // Android Chrome'da yazılım klavyesi açılınca layout viewport'u küçültür (dvh ile uyumlu).
  interactiveWidget: "resizes-content",
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  // Nonce'u proxy üretir (`src/proxy.ts`); okumak sayfaları istek başına dinamik yapar (CSP için zaten gerekli).
  const nonce = (await headers()).get("x-nonce") ?? undefined;
  return (
    <html lang="tr" className="dark">
      <body
        className={`${geistSans.variable} ${geistMono.variable} ${cinzel.variable} antialiased bg-background text-white`}
      >
        <NonceProvider nonce={nonce}>
          <div id="app-root">{children}</div>
        </NonceProvider>
        <PendingSignOut />
      </body>
    </html>
  );
}
