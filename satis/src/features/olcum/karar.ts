/** Ölçüm kararı için gezgin (navigator) ipuçları; sunucuda `null`. */
export type GezginIpuclari = {
  doNotTrack?: string | null;
  globalPrivacyControl?: boolean;
  webdriver?: boolean;
};

/**
 * Ölçüm yapılır mı? Sunucu tarafında, "Do Not Track" ya da Global Privacy Control açıkken ve
 * otomasyonla sürülen tarayıcıda (e2e) yapılmaz.
 */
export function olcumYapilir(gezgin: GezginIpuclari | null): boolean {
  if (!gezgin) return false;
  if (gezgin.doNotTrack === "1") return false;
  if (gezgin.globalPrivacyControl === true) return false;
  if (gezgin.webdriver === true) return false;
  return true;
}

/** Tarayıcının gerçek değerleriyle karar; SSR'da `false`. */
export function tarayicidaOlcumYapilir(): boolean {
  if (typeof window === "undefined" || typeof navigator === "undefined") return false;
  return olcumYapilir(navigator as GezginIpuclari);
}
