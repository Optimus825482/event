import { inArray } from "drizzle-orm";
import type { Db } from "@/db/client";
import { events, siteAnalyticsEvents, type SiteDevice, type SiteEventKind } from "@/db/schema";
import { sha256Hex } from "@/lib/digest";
import { isUuid } from "@/lib/identifiers";

export type SiteEventInput = { kind: SiteEventKind; eventId?: string; path: string };

export type SiteEventsInput = {
  visitorId: string;
  sessionId: string;
  device: SiteDevice;
  referrerHost: string | null;
  events: readonly SiteEventInput[];
};

const HASH_LENGTH = 32;
const MAX_PATH_LENGTH = 200;
/** Kendisinden sonraki parça her zaman değişken (ve gizli olabilen) bir kimlik olan yol başlıkları. */
const ID_PARENTS = new Set(["etkinlik", "odeme", "bilet"]);
/** Bilinen kalıpların dışında kalan, belirteç ya da kimlik görünümlü uzun parça. */
const OPAQUE_SEGMENT = /^[A-Za-z0-9_.~-]{24,}$/;

/** Ham kimlik saklanmaz: tuzlu SHA-256 özetinin ilk 32 karakteri. Tuz olmadan geri eşlenemez. */
export function hashAnalyticsId(salt: string, value: string): string {
  return sha256Hex(`${salt}:${value}`).slice(0, HASH_LENGTH);
}

/**
 * Yolu saklanabilir biçime indirir: sorgu dizesi ve `#` kısmı atılır; `/etkinlik/<kimlik>`,
 * `/odeme/<belirteç>`, `/bilet/<belirteç>` kalıplarında ve kimlik/belirteç görünümlü her parçada
 * değişken kısım `:id` olur. Böylece sipariş belirteci gibi gizli parçalar tabloya yazılmaz.
 */
export function normalizeAnalyticsPath(raw: string): string {
  const pathOnly = raw.split(/[?#]/, 1)[0] ?? "";
  const segments = pathOnly.split("/").filter((segment) => segment !== "");
  const out: string[] = [];
  for (const [index, segment] of segments.entries()) {
    const parent = index > 0 ? segments[index - 1] : undefined;
    const variable =
      (parent !== undefined && ID_PARENTS.has(parent.toLowerCase())) || isUuid(segment) || OPAQUE_SEGMENT.test(segment);
    out.push(variable ? ":id" : segment);
  }
  return `/${out.join("/")}`.slice(0, MAX_PATH_LENGTH);
}

/**
 * Ziyaret olaylarını kaydeder; kaydedilen olay sayısını döner. Var olmayan etkinliğe bağlı olaylar
 * sessizce atlanır. Zaman damgası veritabanı saatidir; IP ya da başka kişisel veri yazılmaz.
 */
export async function recordSiteEvents(
  db: Pick<Db, "select" | "insert">,
  input: SiteEventsInput,
  options: { salt: string },
): Promise<number> {
  const eventIds = [...new Set(input.events.flatMap((event) => (event.eventId ? [event.eventId.toLowerCase()] : [])))];
  const known = new Set<string>();
  if (eventIds.length > 0) {
    const rows = await db.select({ id: events.id }).from(events).where(inArray(events.id, eventIds));
    for (const row of rows) known.add(row.id);
  }

  const visitorHash = hashAnalyticsId(options.salt, input.visitorId);
  const sessionHash = hashAnalyticsId(options.salt, input.sessionId);
  const values = input.events
    .filter((event) => event.eventId === undefined || known.has(event.eventId.toLowerCase()))
    .map((event) => ({
      visitorHash,
      sessionHash,
      kind: event.kind,
      eventId: event.eventId?.toLowerCase() ?? null,
      path: normalizeAnalyticsPath(event.path),
      device: input.device,
      referrerHost: input.referrerHost,
    }));
  if (values.length === 0) return 0;
  await db.insert(siteAnalyticsEvents).values(values);
  return values.length;
}
