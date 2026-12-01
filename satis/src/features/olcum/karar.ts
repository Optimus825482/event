import type { BotIsareti } from "./yol";

/** Ölçüm kararı için gezgin (navigator) ipuçları; sunucuda `null`. */
export type GezginIpuclari = {
  doNotTrack?: string | null;
  globalPrivacyControl?: boolean;
  webdriver?: boolean;
};

/**
 * Ölçüm yapılır mı? Sunucu tarafında, "Do Not Track" ya da Global Privacy Control açıkken yapılmaz.
 * Otomasyon (webdriver) ölçümü kapatmaz: olay gönderilir, `istemciIsaretleri` ile işaretlenir.
 */
export function olcumYapilir(gezgin: GezginIpuclari | null): boolean {
  if (!gezgin) return false;
  if (gezgin.doNotTrack === "1") return false;
  if (gezgin.globalPrivacyControl === true) return false;
  return true;
}

/** Tarayıcının gerçek değerleriyle karar; SSR'da `false`. */
export function tarayicidaOlcumYapilir(): boolean {
  if (typeof window === "undefined" || typeof navigator === "undefined") return false;
  return olcumYapilir(navigator as GezginIpuclari);
}

export type IstemciIpuclari = {
  webdriver?: boolean;
  innerWidth: number;
  innerHeight: number;
  languages?: readonly string[];
};

/** İstemcide görülebilen bot şüphesi işaretleri; User-Agent okunmaz. */
export function istemciIsaretleri(ipuclari: IstemciIpuclari): BotIsareti[] {
  const isaretler: BotIsareti[] = [];
  if (ipuclari.webdriver === true) isaretler.push("webdriver");
  if (ipuclari.innerWidth === 0 || ipuclari.innerHeight === 0) isaretler.push("zero_viewport");
  if (!ipuclari.languages || ipuclari.languages.length === 0) isaretler.push("no_languages");
  return isaretler;
}

/** Tarayıcının gerçek değerleriyle işaretler (yalnızca istemcide çağrılır). */
export function tarayiciIsaretleri(): BotIsareti[] {
  return istemciIsaretleri({
    webdriver: navigator.webdriver,
    innerWidth: window.innerWidth,
    innerHeight: window.innerHeight,
    languages: navigator.languages,
  });
}
