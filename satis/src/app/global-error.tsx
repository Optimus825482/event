"use client"; // Hata sınırları istemci bileşeni olmak zorundadır.

import { buttonClass } from "@/components/ui/button";
import { SITE_NAME } from "@/content/site";
import "./globals.css";

/**
 * Kök düzenin kendisi hata verdiğinde düzenin yerine geçer; bu yüzden kendi `<html>`/`<body>`
 * etiketlerini ve genel stilleri taşır. Üst menü ve alt bilgi burada yoktur.
 */
export default function GlobalError({ retry }: { error: unknown; retry: () => void }) {
  return (
    <html lang="tr">
      <body>
        <title>{`Bir sorun oluştu | ${SITE_NAME}`}</title>
        <main className="page-gutter mx-auto flex min-h-dvh max-w-3xl flex-col items-start justify-center gap-5 py-16">
          <p className="eyebrow">{SITE_NAME}</p>
          <h1 className="text-[clamp(34px,5vw,56px)] text-ivory">Bir sorun oluştu</h1>
          <p className="max-w-[60ch] text-base leading-relaxed text-muted">
            Site şu anda yüklenemedi. Yeniden deneyebilir ya da ana sayfayı baştan açabilirsiniz.
          </p>
          <div className="flex flex-wrap gap-3 pt-1">
            <button type="button" onClick={() => retry()} className={buttonClass("gold")}>
              Yeniden dene
            </button>
            {/* eslint-disable-next-line @next/next/no-html-link-for-pages -- kök düzen çöktü; tam sayfa yüklemesi gerekir */}
            <a href="/" className={buttonClass("glass")}>
              Ana sayfa
            </a>
          </div>
        </main>
      </body>
    </html>
  );
}
