import { db } from "@/db/client";
import {
  siteAnalyticsEvents,
  siteAnalyticsVisitors,
  type SiteClickFlag,
  type SiteDevice,
  type SiteEventKind,
} from "@/db/schema";

// Kıbrıs yazın UTC+3: yerel 15 Haziran 13:00. Yerel gün 14 Haziran 21:00Z'de başlar.
export const NOW = new Date("2027-06-15T10:00:00Z");

export type Track = {
  v: string;
  s?: string;
  kind?: SiteEventKind;
  eventId?: string;
  at: string;
  path?: string;
  device?: SiteDevice;
  ref?: string | null;
  bot?: number;
  reasons?: string[];
  tableId?: string;
  tableLabel?: string;
  zone?: string;
  x?: number;
  y?: number;
  flag?: SiteClickFlag;
  engagedMs?: number;
  scrollPct?: number;
  interacted?: boolean;
};

/** Ölçüm satırlarını doğrudan tabloya yazar (kayıt hattını atlar): raporların girdisi tam olarak denetlenir. */
export async function track(...items: Track[]): Promise<void> {
  await db.insert(siteAnalyticsEvents).values(
    items.map((item) => ({
      visitorHash: item.v,
      sessionHash: item.s ?? `${item.v}-s1`,
      kind: item.kind ?? "page_view",
      eventId: item.eventId ?? null,
      path: item.path ?? "/",
      device: item.device ?? "mobile",
      referrerHost: item.ref ?? null,
      occurredAt: new Date(item.at),
      botScore: item.bot ?? 0,
      botReasons: item.reasons ?? [],
      tableId: item.tableId ?? null,
      tableLabel: item.tableLabel ?? null,
      zone: item.zone ?? null,
      relX: item.x ?? null,
      relY: item.y ?? null,
      flag: item.flag ?? null,
      engagedMs: item.engagedMs ?? null,
      scrollPct: item.scrollPct ?? null,
      interacted: item.interacted ?? false,
    })),
  );
}

/** Ziyaretçinin ilk görülme zamanını yazar ("yeni / geri dönen" ayrımı). */
export async function firstSeen(visitorHash: string, at: string): Promise<void> {
  await db.insert(siteAnalyticsVisitors).values({ visitorHash, firstSeenAt: new Date(at), lastSeenAt: new Date(at) });
}
