/**
 * Ölçüm olaylarının saf yol mantığı. Tarayıcıda ve `/api/olcum` rotasında ortak kullanılır;
 * bu yüzden tarayıcı ya da sunucu API'sine dokunmaz.
 */
export const OLAY_TURLERI = [
  "page_view",
  "event_view",
  "plan_open",
  "seat_select",
  "checkout_start",
  "page_engage",
  "zone_click",
  "table_view",
  "table_select",
  "table_deselect",
  "purchase",
] as const;
export type OlayTuru = (typeof OLAY_TURLERI)[number];

/** Bot şüphesi işaretleri: istemci (webdriver, zero_viewport, no_languages) ve sunucu (diğerleri) üretir. */
export const BOT_ISARETLERI = [
  "ua_bot",
  "headless",
  "webdriver",
  "no_accept_language",
  "zero_viewport",
  "no_languages",
] as const;
export type BotIsareti = (typeof BOT_ISARETLERI)[number];
export const AZAMI_ISARET = 8;

export const TIKLAMA_BAYRAKLARI = ["dead", "rage"] as const;
export type TiklamaBayragi = (typeof TIKLAMA_BAYRAKLARI)[number];

/** Masa düzeyi olaylar: `tableId` yalnız bunlarda bulunur ve zorunludur. */
export const MASA_OLAYLARI = ["table_view", "table_select", "table_deselect"] as const;
export type MasaOlayi = (typeof MASA_OLAYLARI)[number];
/** `eventId` taşımak zorunda olmayan türler. */
export const ETKINLIKSIZ_OLAYLAR: readonly OlayTuru[] = ["page_view", "page_engage", "zone_click"];

export type Olay = {
  kind: OlayTuru;
  path: string;
  eventId?: string;
  /** İstemci olay kimliği; `page_engage` dışında her olayda bulunur. */
  id?: string;
  /** Olayın ait olduğu sayfa görüntülemenin `id` değeri. */
  pageviewId?: string;
  tableId?: string;
  zone?: string;
  /** Bölge öğesi içindeki konum, binde (0..1000). */
  x?: number;
  y?: number;
  flag?: TiklamaBayragi;
  engagedMs?: number;
  scrollPct?: number;
  interacted?: boolean;
};

export const BOLGE_KALIBI = /^[a-z0-9][a-z0-9-]{0,39}$/;
export const AZAMI_KONUM = 1000;
export const AZAMI_ILGI_MS = 3_600_000;

export const AZAMI_YOL = 200;
export const AZAMI_ALAN_ADI = 100;
export const UUID_KALIBI = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
export const ALAN_ADI_KALIBI = /^[a-z0-9.-]+$/;

/** Sipariş belirteci taşıyan yollar: belirteç yerine sabit `:id` gönderilir. */
const BELIRTECLI_ONEKLER = ["/odeme", "/bilet"] as const;
const ETKINLIK_YOLU = /^\/etkinlik\/([^/]+)(?:\/|$)/;

/** Sorgu dizesini ve parçayı atar, sipariş belirtecini maskeler, uzunluğu sınırlar. */
export function temizYol(ham: string): string {
  let yol = ham.split(/[?#]/, 1)[0] ?? "";
  if (!yol.startsWith("/")) yol = `/${yol}`;
  if (yol.length > 1) yol = yol.replace(/\/+$/, "") || "/";
  for (const onek of BELIRTECLI_ONEKLER) {
    if (yol.startsWith(`${onek}/`)) return `${onek}/:id`;
  }
  return yol.slice(0, AZAMI_YOL);
}

/** Yol bir etkinlik sayfasıysa etkinlik kimliği (küçük harf); değilse `undefined`. */
export function etkinlikKimligi(yol: string): string | undefined {
  const eventId = ETKINLIK_YOLU.exec(yol)?.[1]?.toLowerCase();
  return eventId && UUID_KALIBI.test(eventId) ? eventId : undefined;
}

/** Rota değişiminde gönderilecek sayfa olayı: etkinlik sayfaları `event_view`, diğerleri `page_view`. */
export function sayfaOlayi(pathname: string): Olay {
  const path = temizYol(pathname);
  const eventId = etkinlikKimligi(path);
  if (eventId) return { kind: "event_view", eventId, path };
  return { kind: "page_view", path };
}

/** `document.referrer`'dan yalnızca alan adı; kendi sitemiz, boş ya da http(s) dışı değerlerde `null`. */
export function yonlendirenAlan(referrer: string, kendiAlani: string): string | null {
  if (!referrer) return null;
  let url: URL;
  try {
    url = new URL(referrer);
  } catch {
    return null;
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") return null;
  const alan = url.hostname.toLowerCase();
  if (alan === kendiAlani.toLowerCase()) return null;
  if (alan.length > AZAMI_ALAN_ADI || !ALAN_ADI_KALIBI.test(alan)) return null;
  return alan;
}
