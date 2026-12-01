import { AZAMI_ILGI_MS } from "./yol";

/** Bir sayfa görüntülemenin ilgi özeti (`page_engage` alanları). */
export type IlgiOzeti = { engagedMs: number; scrollPct: number; interacted: boolean };

export type Etkilesim = {
  /** Sekme görünür/gizli oldu; yalnız görünürken geçen süre sayılır. */
  gorunurluk(gorunur: boolean, simdi: number): void;
  /** Ulaşılan kaydırma yüzdesi; azamisi tutulur. */
  kaydir(yuzde: number): void;
  /** İlk pointerdown/keydown/scroll/touchstart. */
  dokun(): void;
  ozet(simdi: number): IlgiOzeti;
};

/** Sayfa görüntüleme başına ilgi sayacı: görünür süre, azami kaydırma, etkileşim bayrağı. Saf; saat dışarıdan verilir. */
export function createEtkilesim(simdi: number, gorunur: boolean): Etkilesim {
  let birikmis = 0;
  let gorunurBaslangic: number | null = gorunur ? simdi : null;
  let azamiKaydirma = 0;
  let etkilesti = false;

  return {
    gorunurluk(yeni, an) {
      if (yeni && gorunurBaslangic === null) gorunurBaslangic = an;
      else if (!yeni && gorunurBaslangic !== null) {
        birikmis += Math.max(0, an - gorunurBaslangic);
        gorunurBaslangic = null;
      }
    },
    kaydir(yuzde) {
      if (Number.isFinite(yuzde)) azamiKaydirma = Math.max(azamiKaydirma, Math.min(100, Math.max(0, Math.round(yuzde))));
    },
    dokun() {
      etkilesti = true;
    },
    ozet(an) {
      const suren = gorunurBaslangic === null ? 0 : Math.max(0, an - gorunurBaslangic);
      return {
        engagedMs: Math.min(AZAMI_ILGI_MS, Math.round(birikmis + suren)),
        scrollPct: azamiKaydirma,
        interacted: etkilesti,
      };
    },
  };
}

/**
 * Görünümün alt kenarının belgede ulaştığı yüzde (0..100). Belge görünüme sığıyorsa tamamı görülmüştür: 100.
 */
export function kaydirmaYuzdesi(o: { scrollY: number; gorunumYuksekligi: number; belgeYuksekligi: number }): number {
  if (!(o.belgeYuksekligi > 0) || o.belgeYuksekligi <= o.gorunumYuksekligi) return 100;
  const oran = (Math.max(0, o.scrollY) + o.gorunumYuksekligi) / o.belgeYuksekligi;
  return Math.min(100, Math.max(0, Math.round(oran * 100)));
}

export function ayniOzet(a: IlgiOzeti | null, b: IlgiOzeti): boolean {
  return a !== null && a.engagedMs === b.engagedMs && a.scrollPct === b.scrollPct && a.interacted === b.interacted;
}
