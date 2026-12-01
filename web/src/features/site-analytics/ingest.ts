import { and, eq, gt, inArray, sql } from "drizzle-orm";
import type { Db } from "@/db/client";
import {
  events,
  eventTables,
  siteAnalyticsEvents,
  siteAnalyticsVisitors,
  type SiteClickFlag,
  type SiteDevice,
  type SiteEventKind,
} from "@/db/schema";
import { sha256Hex } from "@/lib/digest";
import { isUuid } from "@/lib/identifiers";
import {
  BOT_SCORE_BOT,
  BOT_VELOCITY_LIMIT,
  BOT_VELOCITY_WINDOW_SECONDS,
  scoreBot,
  type BotSignal,
} from "./bot-score";
import { scheduleSiteAnalyticsRetention } from "./retention";

/** Satır yazmayan olay türü: `pageviewId` ile eşleşen sayfa görüntüleme satırını günceller. */
export const SITE_ENGAGE_KIND = "page_engage";
/** Sayfa görüntüleme sayılan türler: satış sitesi etkinlik sayfalarında `page_view` yerine `event_view` gönderir. */
const PAGEVIEW_KINDS = ["page_view", "event_view"] as const satisfies readonly SiteEventKind[];
export const SITE_TABLE_KINDS =["table_view", "table_select", "table_deselect"] as const satisfies readonly SiteEventKind[];

export type SiteEventInput = {
  kind: SiteEventKind | typeof SITE_ENGAGE_KIND;
  eventId?: string | undefined;
  path: string;
  /** İstemci olay kimliği; aynı kimlik ikinci kez yazılmaz. */
  id?: string | undefined;
  pageviewId?: string | undefined;
  tableId?: string | undefined;
  zone?: string | undefined;
  x?: number | undefined;
  y?: number | undefined;
  flag?: SiteClickFlag | undefined;
  engagedMs?: number | undefined;
  scrollPct?: number | undefined;
  interacted?: boolean | undefined;
};

export type SiteEventsInput = {
  visitorId: string;
  sessionId: string;
  device: SiteDevice;
  referrerHost: string | null;
  signals?: readonly BotSignal[] | undefined;
  events: readonly SiteEventInput[];
};

type IngestDb = Pick<Db, "select" | "insert" | "update" | "delete">;
type Engagement = { engagedMs?: number; scrollPct?: number; interacted: boolean };

const TABLE_KINDS: ReadonlySet<string> = new Set(SITE_TABLE_KINDS);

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

function uniqueLower(ids: readonly (string | undefined)[]): string[] {
  return [...new Set(ids.flatMap((id) => (id ? [id.toLowerCase()] : [])))];
}

const maxDefined = (a: number | undefined, b: number | undefined): number | undefined =>
  a === undefined ? b : b === undefined ? a : Math.max(a, b);

/** Aynı sayfa için gelen `page_engage` olaylarını birleştirir: süre ve kaydırma azami değer, etkileşim "veya". */
function mergeEngagements(list: readonly SiteEventInput[]): Map<string, Engagement> {
  const merged = new Map<string, Engagement>();
  for (const event of list) {
    if (event.pageviewId === undefined) continue;
    const previous = merged.get(event.pageviewId);
    const engagedMs = maxDefined(previous?.engagedMs, event.engagedMs);
    const scrollPct = maxDefined(previous?.scrollPct, event.scrollPct);
    merged.set(event.pageviewId, {
      ...(engagedMs !== undefined && { engagedMs }),
      ...(scrollPct !== undefined && { scrollPct }),
      interacted: (previous?.interacted ?? false) || event.interacted === true,
    });
  }
  return merged;
}

/**
 * Ziyaret olaylarını kaydeder; gerçekten yazılan satır sayısını döner. Zaman damgası veritabanı saatidir;
 * IP ya da başka kişisel veri yazılmaz.
 *
 * - Var olmayan etkinliğe ya da o etkinliğe ait olmayan masaya bağlı olaylar sessizce atlanır.
 * - İstemci olay kimliği (`id`) daha önce yazılmışsa olay yeniden yazılmaz (yeniden deneme, çift gönderim).
 * - `page_engage` satır yazmaz: aynı ziyaretçinin `pageviewId` ile eşleşen sayfa görüntüleme satırını günceller
 *   (değerler yalnızca artar); eşleşme yoksa yok sayılır.
 * - Her satıra gönderimin bot puanı yazılır; bot olduğu açık gönderim (puan ≥ 70) ziyaretçi satırı yaratmaz.
 */
export async function recordSiteEvents(
  db: IngestDb,
  input: SiteEventsInput,
  options: { salt: string },
): Promise<number> {
  void scheduleSiteAnalyticsRetention(db);

  const visitorHash = hashAnalyticsId(options.salt, input.visitorId);
  const sessionHash = hashAnalyticsId(options.salt, input.sessionId);
  const eventIds = uniqueLower(input.events.map((event) => event.eventId));
  const tableIds = uniqueLower(input.events.map((event) => (TABLE_KINDS.has(event.kind) ? event.tableId : undefined)));

  // Ön sorgular birbirinden bağımsızdır; hız denetimi (oturum, zaman) indeksinden en çok 31 satır okur.
  const [eventRows, tableRows, recentPageViews] = await Promise.all([
    eventIds.length > 0 ? db.select({ id: events.id }).from(events).where(inArray(events.id, eventIds)) : [],
    tableIds.length > 0
      ? db
          .select({ id: eventTables.id, eventId: eventTables.eventId, label: eventTables.label })
          .from(eventTables)
          .where(inArray(eventTables.id, tableIds))
      : [],
    db
      .select({ id: siteAnalyticsEvents.id })
      .from(siteAnalyticsEvents)
      .where(
        and(
          eq(siteAnalyticsEvents.sessionHash, sessionHash),
          inArray(siteAnalyticsEvents.kind, PAGEVIEW_KINDS),
          gt(siteAnalyticsEvents.occurredAt, sql`now() - make_interval(secs => ${BOT_VELOCITY_WINDOW_SECONDS})`),
        ),
      )
      .limit(BOT_VELOCITY_LIMIT + 1),
  ]);
  const knownEvents = new Set(eventRows.map((row) => row.id));
  const tables = new Map(tableRows.map((row) => [row.id, row]));
  const bot = scoreBot(input.signals ?? [], { recentPageViews: recentPageViews.length });

  const engagements: SiteEventInput[] = [];
  const values: (typeof siteAnalyticsEvents.$inferInsert)[] = [];
  for (const event of input.events) {
    const eventId = event.eventId?.toLowerCase() ?? null;
    if (eventId !== null && !knownEvents.has(eventId)) continue;
    if (event.kind === SITE_ENGAGE_KIND) {
      engagements.push(event);
      continue;
    }
    let table: { id: string; label: string } | null = null;
    if (TABLE_KINDS.has(event.kind)) {
      const found = event.tableId ? tables.get(event.tableId.toLowerCase()) : undefined;
      if (!found || found.eventId !== eventId) continue;
      table = found;
    }
    const click = event.kind === "zone_click";
    values.push({
      visitorHash,
      sessionHash,
      kind: event.kind,
      eventId,
      path: normalizeAnalyticsPath(event.path),
      device: input.device,
      referrerHost: input.referrerHost,
      clientEventId: event.id ?? null,
      pageviewId: event.pageviewId ?? null,
      tableId: table?.id ?? null,
      tableLabel: table?.label ?? null,
      zone: click ? (event.zone ?? null) : null,
      relX: click ? (event.x ?? null) : null,
      relY: click ? (event.y ?? null) : null,
      flag: click ? (event.flag ?? null) : null,
      engagedMs: event.kind === "table_view" ? (event.engagedMs ?? null) : null,
      botScore: bot.score,
      botReasons: bot.reasons,
    });
  }

  let inserted = 0;
  if (values.length > 0) {
    const rows = await db
      .insert(siteAnalyticsEvents)
      .values(values)
      // Hedef, kısmi benzersiz indekstir; yüklem indeksinkiyle aynı olmalıdır.
      .onConflictDoNothing({ target: siteAnalyticsEvents.clientEventId, where: sql`client_event_id IS NOT NULL` })
      .returning({ id: siteAnalyticsEvents.id });
    inserted = rows.length;
  }

  // Güncellemeler eklemeden sonra çalışır: sayfa görüntüleme ve ilk etkileşim bildirimi aynı gönderimde gelebilir.
  const followUps: Promise<unknown>[] = [];
  for (const [pageviewId, engagement] of mergeEngagements(engagements)) {
    followUps.push(
      db
        .update(siteAnalyticsEvents)
        .set({
          ...(engagement.engagedMs !== undefined && {
            engagedMs: sql`GREATEST(coalesce(${siteAnalyticsEvents.engagedMs}, 0), ${engagement.engagedMs})`,
          }),
          ...(engagement.scrollPct !== undefined && {
            scrollPct: sql`GREATEST(coalesce(${siteAnalyticsEvents.scrollPct}, 0), ${engagement.scrollPct})`,
          }),
          interacted: sql`${siteAnalyticsEvents.interacted} OR ${engagement.interacted}`,
        })
        .where(
          and(
            eq(siteAnalyticsEvents.clientEventId, pageviewId),
            eq(siteAnalyticsEvents.visitorHash, visitorHash),
            inArray(siteAnalyticsEvents.kind, PAGEVIEW_KINDS),
          ),
        ),
    );
  }
  if (bot.score < BOT_SCORE_BOT && (values.length > 0 || engagements.length > 0)) {
    followUps.push(
      db
        .insert(siteAnalyticsVisitors)
        .values({ visitorHash })
        .onConflictDoUpdate({ target: siteAnalyticsVisitors.visitorHash, set: { lastSeenAt: sql`now()` } }),
    );
  }
  await Promise.all(followUps);
  return inserted;
}
