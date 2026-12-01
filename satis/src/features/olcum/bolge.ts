import { AZAMI_KONUM, BOLGE_KALIBI, type TiklamaBayragi } from "./yol";

/**
 * Bölge (`data-hm`) tıklamalarının saf mantığı: göreli konum, öfke tıklaması ve ölü tıklama sezgisi.
 * Metin içeriği ya da form değeri hiçbir yerde okunmaz.
 */
export const BOLGE_SECICI = "[data-hm]";
/** Sayfa görüntüleme başına gönderilen bölge tıklaması üst sınırı. */
export const AZAMI_BOLGE_TIKLAMA = 60;
export const OFKE_ADET = 3;
export const OFKE_PENCERE_MS = 1000;
export const OFKE_YARICAP_PX = 30;

type Kutu = { left: number; top: number; width: number; height: number };

const binde = (deger: number, boyut: number): number => {
  if (!(boyut > 0) || !Number.isFinite(deger)) return 0;
  return Math.min(AZAMI_KONUM, Math.max(0, Math.round((deger / boyut) * AZAMI_KONUM)));
};

/** Tıklamanın bölge öğesi içindeki konumu, binde (0..1000, sınırlanmış). */
export function goreliKonum(kutu: Kutu, clientX: number, clientY: number): { x: number; y: number } {
  return { x: binde(clientX - kutu.left, kutu.width), y: binde(clientY - kutu.top, kutu.height) };
}

/** Geçerli bölge adı; kalıba uymuyorsa `null` (olay üretilmez). */
export function bolgeAdi(ham: string | null | undefined): string | null {
  return ham && BOLGE_KALIBI.test(ham) ? ham : null;
}

export type OfkeSayaci = {
  /** Tıklamayı kaydeder; bu tıklama bir öfke patlamasını ilk kez tamamlıyorsa `true` (patlama başına bir kez). */
  tikla(x: number, y: number, simdi: number): boolean;
};

/** Öfke tıklaması: 1 sn içinde, birbirine ~30 px yakın en az 3 tıklama. */
export function createOfkeSayaci(): OfkeSayaci {
  let son: { x: number; y: number; t: number }[] = [];
  let bildirildi = false;
  return {
    tikla(x, y, simdi) {
      const onceki = son[son.length - 1];
      const surer =
        onceki !== undefined &&
        simdi - onceki.t <= OFKE_PENCERE_MS &&
        Math.hypot(x - onceki.x, y - onceki.y) <= OFKE_YARICAP_PX;
      if (!surer) {
        son = [];
        bildirildi = false;
      }
      son.push({ x, y, t: simdi });
      son = son.filter((n) => simdi - n.t <= OFKE_PENCERE_MS && Math.hypot(x - n.x, y - n.y) <= OFKE_YARICAP_PX);
      if (son.length >= OFKE_ADET && !bildirildi) {
        bildirildi = true;
        return true;
      }
      return false;
    },
  };
}

/** Tıklamaya yanıt verebilecek öğeler. */
export const ETKILESIMLI_SECICI = [
  "a",
  "button",
  "input",
  "select",
  "textarea",
  "label",
  "summary",
  "canvas",
  "video",
  "audio",
  '[role="button"]',
  '[role="link"]',
  '[role="tab"]',
  '[role="checkbox"]',
  '[role="radio"]',
  '[role="switch"]',
  "[tabindex]",
  "[onclick]",
].join(",");

type OgeBenzeri = { matches(secici: string): boolean; parentElement: OgeBenzeri | null };

/**
 * Ölü tıklama: tıklanan öğeden bölge öğesine kadar (bölge dahil) hiçbir öğe etkileşimli değilse `true`.
 * Kasıtlı olarak basit bir sezgidir; betikle bağlanmış dinleyicileri göremez.
 */
export function oluTiklama(hedef: OgeBenzeri, bolge: OgeBenzeri): boolean {
  let oge: OgeBenzeri | null = hedef;
  for (let adim = 0; oge !== null && adim < 64; adim++) {
    if (oge.matches(ETKILESIMLI_SECICI)) return false;
    if (oge === bolge) return true;
    oge = oge.parentElement;
  }
  return true;
}

/** Tıklamanın bayrağı: öfke patlaması ölü tıklamadan önce gelir. */
export function tiklamaBayragi(ofke: boolean, olu: boolean): TiklamaBayragi | undefined {
  if (ofke) return "rage";
  return olu ? "dead" : undefined;
}
