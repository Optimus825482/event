import type { Olay, OlayTuru } from "./yol";

export const OLCUM_UCU = "/api/olcum";
export const AZAMI_OLAY = 20;
export const GONDERIM_ARALIGI_MS = 2000;
export const TEKRAR_PENCERESI_MS = 2000;
/** Gönderim hiç yapılamazsa kuyruk bu sayıyı aşmaz; fazlası atılır. */
export const AZAMI_KUYRUK = 100;

/**
 * Kısa süreli tekrar süzgecine girmeyen türler: her biri ayrı bir kullanıcı etkileşimidir (bölge tıklaması,
 * masa seçme/bırakma) ya da kaynağında zaten tekilleştirilir (sayfa görüntüleme, ilgi özeti, satın alma).
 * Süzgeç yalnız çift tetiklenebilen huni adımlarını ve `table_view`'ı (masa başına) korur.
 */
const TEKRARI_SERBEST: ReadonlySet<OlayTuru> = new Set<OlayTuru>([
  "page_view",
  "event_view",
  "page_engage",
  "zone_click",
  "table_select",
  "table_deselect",
  "purchase",
]);

export type Kuyruk = {
  /** Olayı kuyruğa alır; aynı huni olayı kısa süre içinde tekrar gelirse atılır. */
  ekle(olay: Olay): void;
  /** Bekleyen olayları hemen gönderir (sayfa gizlenirken/kapanırken). */
  bosalt(): void;
};

export type KuyrukBagimliliklari = {
  gonder(olaylar: Olay[]): void;
  simdi(): number;
  zamanla(fn: () => void, ms: number): unknown;
  iptal(tutamac: unknown): void;
};

/**
 * Küçük gönderim kuyruğu: olayları biriktirir, ~2 sn'de bir tek istekte (en çok 20 olay) gönderir.
 * Ölçüm siteyi asla bozmaz: gönderim hataları yutulur.
 */
export function createKuyruk(deps: KuyrukBagimliliklari): Kuyruk {
  let bekleyen: Olay[] = [];
  let zamanlayici: unknown = null;
  let zamanli = false;
  const sonGorulme = new Map<string, number>();

  const bosalt = () => {
    if (zamanli) {
      deps.iptal(zamanlayici);
      zamanli = false;
      zamanlayici = null;
    }
    const olaylar = bekleyen;
    bekleyen = [];
    for (let i = 0; i < olaylar.length; i += AZAMI_OLAY) {
      try {
        deps.gonder(olaylar.slice(i, i + AZAMI_OLAY));
      } catch {
        // Ölçüm hatası kullanıcıya yansımaz.
      }
    }
  };

  const ekle = (olay: Olay) => {
    if (!TEKRARI_SERBEST.has(olay.kind)) {
      const an = deps.simdi();
      const anahtar = `${olay.kind}|${olay.eventId ?? ""}|${olay.path}|${olay.tableId ?? ""}`;
      const once = sonGorulme.get(anahtar);
      if (once !== undefined && an - once < TEKRAR_PENCERESI_MS) return;
      for (const [k, t] of sonGorulme) {
        if (an - t >= TEKRAR_PENCERESI_MS) sonGorulme.delete(k);
      }
      sonGorulme.set(anahtar, an);
    }
    if (bekleyen.length >= AZAMI_KUYRUK) return;
    bekleyen.push(olay);
    if (!zamanli) {
      zamanli = true;
      zamanlayici = deps.zamanla(() => {
        zamanli = false;
        zamanlayici = null;
        bosalt();
      }, GONDERIM_ARALIGI_MS);
    }
  };

  return { ekle, bosalt };
}

/**
 * Gövdeyi kendi kökenimizdeki ölçüm ucuna yollar: sayfa kapanırken de ulaşması için önce `sendBeacon`,
 * yoksa (ya da kuyruğa alamazsa) `keepalive` ile `fetch`. Yanıt okunmaz, hata yutulur.
 */
export function tarayiciGonder(govde: string): void {
  try {
    if (typeof navigator.sendBeacon === "function") {
      const kabul = navigator.sendBeacon(OLCUM_UCU, new Blob([govde], { type: "application/json" }));
      if (kabul) return;
    }
    void fetch(OLCUM_UCU, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: govde,
      keepalive: true,
      // Ziyaretçi çerezi (`mr_z`, HttpOnly) aynı kökene gider; `sendBeacon` da böyle davranır.
      credentials: "same-origin",
    }).catch(() => undefined);
  } catch {
    // Ölçüm hatası kullanıcıya yansımaz.
  }
}
