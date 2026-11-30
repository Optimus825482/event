/**
 * Ölçüm olaylarının saf yol mantığı. Tarayıcıda ve `/api/olcum` rotasında ortak kullanılır;
 * bu yüzden tarayıcı ya da sunucu API'sine dokunmaz.
 */
export const OLAY_TURLERI = ["page_view", "event_view", "plan_open", "seat_select", "checkout_start"] as const;
export type OlayTuru = (typeof OLAY_TURLERI)[number];
export type Olay = { kind: OlayTuru; eventId?: string; path: string };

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

/** Rota değişiminde gönderilecek sayfa olayı: etkinlik sayfaları `event_view`, diğerleri `page_view`. */
export function sayfaOlayi(pathname: string): Olay {
  const path = temizYol(pathname);
  const eventId = ETKINLIK_YOLU.exec(path)?.[1]?.toLowerCase();
  if (eventId && UUID_KALIBI.test(eventId)) return { kind: "event_view", eventId, path };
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
