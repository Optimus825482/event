import { createHizSiniri } from "./hiz-siniri";
import { AZAMI_ILGI_MS } from "./yol";

/**
 * Masa ilgisinin saf mantığı: inceleme oturumları (üzerinde/odakta kalma, ayrıntı penceresi),
 * `table_view` gürültü sınırı ve seçim farkı. Saat ve gönderim dışarıdan verilir.
 */
/** Masa üzerinde/odakta bu kadar kalınmadan `table_view` sayılmaz. */
export const MASA_BEKLEME_MS = 300;
/** Ayrıntı penceresi için alt sınır: yalnız anında aç-kapa (React Strict Mode çift etkisi) elenir. */
export const MASA_DETAY_ALT_SINIR_MS = 100;
/** Aynı masa için en çok bir `table_view` bu pencerede gönderilir. */
export const MASA_GORUNTULEME_ARALIGI_MS = 10_000;

/** `hover`: 2B/3B planda üzerinde ya da odakta kalma. `detail`: masa ayrıntı penceresi (önceliklidir). */
export type IncelemeKaynagi = "hover" | "detail";

export type MasaIncelemeleri = {
  /**
   * İnceleme başlatır; dönen işlev bitirir ve yeterince sürdüyse `table_view` bildirir.
   * Aynı masada açık bir inceleme varken yenisi yok sayılır; ayrıntı penceresi açık `hover` incelemesinin
   * yerini alır (o `hover` gönderilmez: tek inceleme, pencerenin süresiyle sayılır).
   */
  baslat(eventId: string, tableId: string, kaynak: IncelemeKaynagi): () => void;
  /** Açık bütün incelemeleri bitirir (sayfa gizlenirken/kapanırken). */
  hepsiniBitir(): void;
};

export type MasaBagimliliklari = {
  simdi(): number;
  bildir(eventId: string, tableId: string, engagedMs: number): void;
};

type Acik = { eventId: string; tableId: string; kaynak: IncelemeKaynagi; baslangic: number };

export function createMasaIncelemeleri(deps: MasaBagimliliklari): MasaIncelemeleri {
  const acik = new Map<string, Acik>();
  const sinir = createHizSiniri({ limit: 1, pencereMs: MASA_GORUNTULEME_ARALIGI_MS, azamiAnahtar: 2000 });

  const bitir = (anahtar: string, kayit: Acik) => {
    if (acik.get(anahtar) !== kayit) return;
    acik.delete(anahtar);
    const an = deps.simdi();
    const sure = Math.max(0, an - kayit.baslangic);
    const altSinir = kayit.kaynak === "detail" ? MASA_DETAY_ALT_SINIR_MS : MASA_BEKLEME_MS;
    if (sure < altSinir) return;
    if (!sinir.izinVer(anahtar, an)) return;
    deps.bildir(kayit.eventId, kayit.tableId, Math.min(AZAMI_ILGI_MS, Math.round(sure)));
  };

  return {
    baslat(eventId, tableId, kaynak) {
      const anahtar = `${eventId}|${tableId}`;
      const mevcut = acik.get(anahtar);
      if (mevcut && !(kaynak === "detail" && mevcut.kaynak === "hover")) return () => undefined;
      const kayit: Acik = { eventId, tableId, kaynak, baslangic: deps.simdi() };
      acik.set(anahtar, kayit);
      return () => bitir(anahtar, kayit);
    },
    hepsiniBitir() {
      for (const [anahtar, kayit] of [...acik]) bitir(anahtar, kayit);
    },
  };
}

/** İki seçim kümesi arasındaki fark: eklenen ve çıkarılan masa kimlikleri. */
export function secimFarki(
  onceki: ReadonlySet<string>,
  simdiki: ReadonlySet<string>,
): { eklenen: string[]; cikan: string[] } {
  return {
    eklenen: [...simdiki].filter((id) => !onceki.has(id)),
    cikan: [...onceki].filter((id) => !simdiki.has(id)),
  };
}
