/**
 * `purchase` olayının sipariş başına bir kez gönderilmesi: sipariş anahtarı (belirteç) hiçbir yere yazılmaz,
 * yalnız kısa bir özeti `sessionStorage` anahtarında kullanılır.
 */
export const SATIN_ALMA_ANAHTARI = "mr_olcum_satis";

type Depo = Pick<Storage, "getItem" | "setItem">;

function fnv1a(metin: string, tohum: number): number {
  let h = tohum >>> 0;
  for (let i = 0; i < metin.length; i++) {
    h ^= metin.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h >>> 0;
}

/** Kısa, tek yönlü özet (13 karaktere kadar, base36). Gizlilik için yeterli; kriptografik değildir. */
export function kisaOzet(metin: string): string {
  return fnv1a(metin, 0x811c9dc5).toString(36) + fnv1a(metin, 0x9747b28c).toString(36);
}

const gonderilen = new Set<string>();

/** Bu sipariş için `purchase` daha önce gönderilmediyse `true` döner ve gönderildi diye işaretler. */
export function satinAlmaIlkMi(depoAl: () => Depo, siparisAnahtari: string): boolean {
  if (siparisAnahtari === "") return false;
  const anahtar = `${SATIN_ALMA_ANAHTARI}:${kisaOzet(siparisAnahtari)}`;
  if (gonderilen.has(anahtar)) return false;
  gonderilen.add(anahtar);
  try {
    const depo = depoAl();
    if (depo.getItem(anahtar)) return false;
    depo.setItem(anahtar, "1");
  } catch {
    // Depolama yoksa sayfa ömrü boyunca bellekteki küme yeterlidir.
  }
  return true;
}
