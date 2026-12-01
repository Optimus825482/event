import { CONTACT, SITE_NAME } from "@/content/site";
import type { EventCard, EventDetail, SaleState } from "@/lib/core/contract";
import { imageUrl } from "@/lib/image-url";
import { APP_TIME_ZONE } from "@/lib/time-zone";

/** Arama motoru ve paylaşım (SEO) yardımcıları: saf işlevler; site adresi çağırandan gelir. */

/** Dizine girmesi istenen sabit sayfalar (sipariş/PNR yolları yoktur). */
export const STATIC_PATHS = [
  "/",
  "/etkinlikler",
  "/takvim",
  "/hakkimizda",
  "/sss",
  "/iade",
  "/kvkk",
  "/mesafeli-satis",
] as const;

/** Arama motorlarına kapalı yollar; `/bilet/` `/biletimi-bul` ile eşleşmez (o sayfa `noindex` taşır). */
export const ROBOTS_DISALLOW = ["/odeme/", "/bilet/", "/api/"] as const;
/** Etkinlik görselleri `/api/gorsel/` altındadır; paylaşım önizlemeleri için açık kalır. */
export const ROBOTS_ALLOW = ["/", "/api/gorsel/"] as const;

export const DESCRIPTION_MAX = 160;

export function absoluteUrl(siteUrl: string, path: string): string {
  return `${siteUrl.replace(/\/+$/, "")}${path.startsWith("/") ? path : `/${path}`}`;
}

export function eventPath(eventId: string): string {
  return `/etkinlik/${eventId}`;
}

/** Açıklamayı tek satıra indirir ve sözcük sınırında kısaltır. */
export function clampDescription(text: string, max: number = DESCRIPTION_MAX): string {
  const flat = text.replace(/\s+/g, " ").trim();
  if (flat.length <= max) return flat;
  const cut = flat.slice(0, max - 1);
  const lastSpace = cut.lastIndexOf(" ");
  return `${(lastSpace > max * 0.6 ? cut.slice(0, lastSpace) : cut).trimEnd()}…`;
}

const zoneParts = new Intl.DateTimeFormat("en-CA", {
  timeZone: APP_TIME_ZONE,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
  hourCycle: "h23",
});

/**
 * Anı uygulama saat dilimindeki yerel saat ve o andaki UTC farkıyla yazar
 * (`"2026-12-31T21:00:00+02:00"`); yaz saatinde fark kendiliğinden değişir. Geçersiz girdide `null`.
 */
export function isoInAppZone(iso: string): string | null {
  const date = new Date(iso);
  const time = date.getTime();
  if (Number.isNaN(time)) return null;
  const parts: Record<string, string> = {};
  for (const part of zoneParts.formatToParts(date)) parts[part.type] = part.value;
  const { year, month, day, hour, minute, second } = parts;
  if (!year || !month || !day || !hour || !minute || !second) return null;
  const wall = Date.UTC(Number(year), Number(month) - 1, Number(day), Number(hour), Number(minute), Number(second));
  const offsetMinutes = Math.round((wall - Math.floor(time / 1000) * 1000) / 60_000);
  const sign = offsetMinutes < 0 ? "-" : "+";
  const abs = Math.abs(offsetMinutes);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${year}-${month}-${day}T${hour}:${minute}:${second}${sign}${pad(Math.floor(abs / 60))}:${pad(abs % 60)}`;
}

// --- Site haritası ---

export type SitemapEntry = { url: string };

/** Etkinlik bitmemişse (bitiş yoksa başlangıç geçmemişse) haritaya girer. */
function isUpcoming(event: Pick<EventCard, "startsAt" | "endsAt">, now: Date): boolean {
  const end = new Date(event.endsAt ?? event.startsAt).getTime();
  return !Number.isNaN(end) && end >= now.getTime();
}

/** Sabit sayfalar + yaklaşan etkinlikler. `events` verilmezse (çekirdek erişilemedi) yalnızca sabit sayfalar. */
export function buildSitemap(
  siteUrl: string,
  events: readonly Pick<EventCard, "id" | "startsAt" | "endsAt">[] | null,
  now: Date = new Date(),
): SitemapEntry[] {
  const entries: SitemapEntry[] = STATIC_PATHS.map((path) => ({ url: absoluteUrl(siteUrl, path) }));
  const seen = new Set<string>();
  for (const event of events ?? []) {
    if (seen.has(event.id) || !isUpcoming(event, now)) continue;
    seen.add(event.id);
    entries.push({ url: absoluteUrl(siteUrl, eventPath(event.id)) });
  }
  return entries;
}

// --- Etkinlik görseli ve açıklaması ---

/** Paylaşım görseli: sabit kapak, yoksa hero görseli (video değil), yoksa sanatçı görseli. */
export function eventShareImage(
  event: Pick<EventDetail, "coverImage" | "artistImage"> & { site: Pick<EventDetail["site"], "heroImage"> },
): string | null {
  return imageUrl(event.coverImage) ?? imageUrl(event.site.heroImage) ?? imageUrl(event.artistImage);
}

export function eventDescription(event: Pick<EventDetail, "description"> & { site: Pick<EventDetail["site"], "summary"> }): string | null {
  const text = event.site.summary ?? event.description;
  return text && text.trim() ? clampDescription(text) : null;
}

// --- JSON-LD ---

const SCHEMA = "https://schema.org";

/**
 * Satış durumunun schema.org karşılığı. `soldOut` yalnızca canlı masa durumu güvenilir biçimde
 * "boş masa yok" dediğinde `true` verilir.
 */
export function offerAvailability(state: SaleState, soldOut: boolean): string {
  if (state === "not_started") return `${SCHEMA}/PreOrder`;
  if (state === "open") return soldOut ? `${SCHEMA}/SoldOut` : `${SCHEMA}/InStock`;
  return `${SCHEMA}/OutOfStock`;
}

function priceNumbers(event: Pick<EventDetail, "prices" | "minPrice">): { low: string; high: string; count: number } | null {
  const values = event.prices.map((p) => p.price).filter((p) => /^\d+(\.\d{1,2})?$/.test(p));
  if (values.length > 0) {
    const sorted = [...values].sort((a, b) => Number(a) - Number(b));
    return { low: sorted[0] as string, high: sorted[sorted.length - 1] as string, count: sorted.length };
  }
  if (event.minPrice !== null && /^\d+(\.\d{1,2})?$/.test(event.minPrice)) {
    return { low: event.minPrice, high: event.minPrice, count: 0 };
  }
  return null;
}

export type EventJsonLdInput = Pick<
  EventDetail,
  "id" | "name" | "startsAt" | "endsAt" | "artistName" | "currency" | "minPrice" | "description" | "coverImage" | "artistImage" | "prices"
> & {
  site: Pick<EventDetail["site"], "heroImage" | "summary" | "doorsOpenAt">;
  sale: Pick<EventDetail["sale"], "state" | "opensAt">;
};

/** Etkinlik detay sayfası için schema.org `Event` nesnesi; bilinmeyen alan yazılmaz. */
export function buildEventJsonLd(
  event: EventJsonLdInput,
  options: { siteUrl: string; soldOut?: boolean },
): Record<string, unknown> {
  const url = absoluteUrl(options.siteUrl, eventPath(event.id));
  const image = eventShareImage(event);
  const description = eventDescription(event);
  const startDate = isoInAppZone(event.startsAt);
  const endDate = event.endsAt ? isoInAppZone(event.endsAt) : null;
  const doorTime = event.site.doorsOpenAt ? isoInAppZone(event.site.doorsOpenAt) : null;
  const prices = priceNumbers(event);
  const validFrom = event.sale.opensAt ? isoInAppZone(event.sale.opensAt) : null;

  let offers: Record<string, unknown> | undefined;
  if (prices) {
    const shared = {
      priceCurrency: event.currency,
      availability: offerAvailability(event.sale.state, options.soldOut === true),
      url,
      ...(validFrom ? { validFrom } : {}),
    };
    offers =
      prices.count > 1
        ? { "@type": "AggregateOffer", lowPrice: prices.low, highPrice: prices.high, offerCount: prices.count, ...shared }
        : prices.count === 1
          ? { "@type": "Offer", price: prices.low, ...shared }
          : { "@type": "AggregateOffer", lowPrice: prices.low, ...shared };
  }

  return {
    "@context": SCHEMA,
    "@type": "Event",
    name: event.name,
    ...(startDate ? { startDate } : {}),
    ...(endDate ? { endDate } : {}),
    ...(doorTime ? { doorTime } : {}),
    eventStatus: `${SCHEMA}/EventScheduled`,
    eventAttendanceMode: `${SCHEMA}/OfflineEventAttendanceMode`,
    location: { "@type": "Place", name: CONTACT.venue, address: CONTACT.address },
    ...(image ? { image: [absoluteUrl(options.siteUrl, image)] } : {}),
    ...(description ? { description } : {}),
    ...(event.artistName ? { performer: { "@type": "PerformingGroup", name: event.artistName } } : {}),
    organizer: { "@type": "Organization", name: SITE_NAME, url: absoluteUrl(options.siteUrl, "/") },
    ...(offers ? { offers } : {}),
    url,
  };
}

/** `<script type="application/ld+json">` gövdesi; `<` kaçırılır (etiket kapatılamaz). */
export function jsonLdString(data: unknown): string {
  return JSON.stringify(data).replace(/</g, "\\u003c");
}
