"use client";

import { useEffect } from "react";

/** Üretimde ya da `NEXT_PUBLIC_ENABLE_SW=1` ile açıkça istenirse kaydedilir; dev HMR'yi bozmaz. */
export function serviceWorkerEnabled(): boolean {
  return process.env.NODE_ENV === "production" || process.env.NEXT_PUBLIC_ENABLE_SW === "1";
}

function staticAssetUrls(): string[] {
  return performance
    .getEntriesByType("resource")
    .map((entry) => entry.name)
    .filter((name) => {
      try {
        const url = new URL(name);
        return url.origin === location.origin && url.pathname.startsWith("/_next/static/");
      } catch {
        return false;
      }
    });
}

const DEFAULT_WARM_PATHS: readonly string[] = ["/check-in"];

/**
 * Service worker'ı kaydeder ve çevrimiçiyken kabuğu ısıtır: bu sayfanın HTML'i ve yüklenmiş statik
 * dosyalar (ilk yüklemede sayfa henüz worker tarafından denetlenmediği için kendiliğinden
 * önbelleğe girmez). Görünmez bileşen.
 */
export function ServiceWorkerRegistrar({ warmPaths = DEFAULT_WARM_PATHS }: { warmPaths?: readonly string[] }) {
  // Dizi kimliği her çizimde değişebilir; efekt yalnızca içeriğe bağlı olsun.
  const warmKey = warmPaths.join("|");
  useEffect(() => {
    if (!serviceWorkerEnabled() || !("serviceWorker" in navigator)) return;
    let cancelled = false;
    void navigator.serviceWorker
      .register("/sw.js", { scope: "/", updateViaCache: "none" })
      .then(() => navigator.serviceWorker.ready)
      .then((registration) => {
        if (cancelled || !registration.active) return;
        registration.active.postMessage({
          type: "warm",
          urls: [
            `${location.origin}${location.pathname}`,
            ...warmKey.split("|").map((path) => `${location.origin}${path}`),
            ...staticAssetUrls(),
          ],
        });
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [warmKey]);
  return null;
}
