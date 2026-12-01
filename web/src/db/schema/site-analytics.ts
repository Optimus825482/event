import { sql } from "drizzle-orm";
import { bigint, boolean, check, index, integer, pgTable, smallint, text, uniqueIndex, uuid } from "drizzle-orm/pg-core";
import { tstz } from "./columns";
import { events } from "./events";

/** Tabloya yazılan olay türleri. `page_engage` burada yoktur: satır yazmaz, sayfa görüntüleme satırını günceller. */
export const SITE_EVENT_KINDS = [
  "page_view",
  "event_view",
  "plan_open",
  "seat_select",
  "checkout_start",
  "zone_click",
  "table_view",
  "table_select",
  "table_deselect",
  "purchase",
] as const;
export type SiteEventKind = (typeof SITE_EVENT_KINDS)[number];

export const SITE_DEVICES = ["mobile", "tablet", "desktop"] as const;
export type SiteDevice = (typeof SITE_DEVICES)[number];

/** Tıklama işareti: `dead` = tepki vermeyen öğeye tıklama, `rage` = art arda öfke tıklaması. */
export const SITE_CLICK_FLAGS = ["dead", "rage"] as const;
export type SiteClickFlag = (typeof SITE_CLICK_FLAGS)[number];

/**
 * Satış sitesi ziyaret ve ilgi olayları. Kişisel veri tutulmaz: IP, User-Agent, ad ya da e-posta yoktur;
 * ziyaretçi ve oturum kimlikleri tuzlu SHA-256 özetinin ilk 32 karakteridir (bkz. `features/site-analytics/ingest.ts`).
 * `occurredAt` sunucu saatidir (istemci saatine güvenilmez); `path` normalize edilmiş, belirteçsiz yoldur.
 *
 * `clientEventId` tarayıcının ürettiği rastgele olay kimliğidir: yinelenen gönderim ikinci kez yazılmaz.
 * `tableId` yabancı anahtar değildir (plan yeniden üretilince masalar değişir); `tableLabel` kayıt anındaki etikettir.
 * Bot şüphesi olan kayıt silinmez, `botScore` ile işaretlenir (rapor eşikleri: `features/site-analytics/bot-score.ts`).
 */
export const siteAnalyticsEvents = pgTable(
  "site_analytics_events",
  {
    id: bigint("id", { mode: "number" }).primaryKey().generatedAlwaysAsIdentity(),
    occurredAt: tstz("occurred_at").notNull().defaultNow(),
    visitorHash: text("visitor_hash").notNull(),
    sessionHash: text("session_hash").notNull(),
    kind: text("kind").$type<SiteEventKind>().notNull(),
    eventId: uuid("event_id").references(() => events.id, { onDelete: "cascade" }),
    path: text("path").notNull(),
    device: text("device").$type<SiteDevice>().notNull(),
    referrerHost: text("referrer_host"),
    clientEventId: text("client_event_id"),
    /** Olayın ait olduğu sayfa görüntülemenin `clientEventId` değeri. */
    pageviewId: text("pageview_id"),
    tableId: uuid("table_id"),
    tableLabel: text("table_label"),
    /** Tıklanan `data-hm` bölgesi. */
    zone: text("zone"),
    /** Bölge öğesi içindeki konum, binde (0..1000). */
    relX: smallint("rel_x"),
    relY: smallint("rel_y"),
    flag: text("flag").$type<SiteClickFlag>(),
    /** Sayfa görüntülemede görünür sürenin toplamı, masa incelemede masanın incelendiği süre (ms). */
    engagedMs: integer("engaged_ms"),
    scrollPct: smallint("scroll_pct"),
    interacted: boolean("interacted").notNull().default(false),
    botScore: smallint("bot_score").notNull().default(0),
    botReasons: text("bot_reasons")
      .array()
      .notNull()
      .default(sql`'{}'::text[]`),
  },
  (t) => [
    check(
      "site_analytics_events_kind_valid",
      sql`${t.kind} IN ('page_view', 'event_view', 'plan_open', 'seat_select', 'checkout_start', 'zone_click', 'table_view', 'table_select', 'table_deselect', 'purchase')`,
    ),
    check("site_analytics_events_device_valid", sql`${t.device} IN ('mobile', 'tablet', 'desktop')`),
    check("site_analytics_events_flag_valid", sql`${t.flag} IN ('dead', 'rage')`),
    check("site_analytics_events_rel_x_range", sql`${t.relX} BETWEEN 0 AND 1000`),
    check("site_analytics_events_rel_y_range", sql`${t.relY} BETWEEN 0 AND 1000`),
    check("site_analytics_events_scroll_pct_range", sql`${t.scrollPct} BETWEEN 0 AND 100`),
    check("site_analytics_events_bot_score_range", sql`${t.botScore} BETWEEN 0 AND 100`),
    index("site_analytics_events_occurred_at_idx").on(t.occurredAt),
    index("site_analytics_events_event_kind_idx").on(t.eventId, t.kind, t.occurredAt),
    uniqueIndex("site_analytics_events_client_event_id_uq")
      .on(t.clientEventId)
      .where(sql`${t.clientEventId} IS NOT NULL`),
    index("site_analytics_events_visitor_occurred_idx").on(t.visitorHash, t.occurredAt),
    // Oturum raporları ve kayıt anındaki hız denetimi (son 60 sn içindeki sayfa görüntülemeleri) için.
    index("site_analytics_events_session_occurred_idx").on(t.sessionHash, t.occurredAt),
    index("site_analytics_events_path_occurred_idx").on(t.path, t.occurredAt),
    index("site_analytics_events_event_table_idx")
      .on(t.eventId, t.tableId)
      .where(sql`${t.tableId} IS NOT NULL`),
    index("site_analytics_events_pageview_idx")
      .on(t.pageviewId)
      .where(sql`${t.pageviewId} IS NOT NULL`),
  ],
);

/**
 * Ziyaretçi başına ilk ve son görülme zamanı ("yeni / geri dönen" ayrımı için). Olay satırları saklama süresi
 * dolunca silinse de ilk görülme burada kalır. Bot olduğu açık gönderimler satır yaratmaz.
 */
export const siteAnalyticsVisitors = pgTable(
  "site_analytics_visitors",
  {
    visitorHash: text("visitor_hash").primaryKey(),
    firstSeenAt: tstz("first_seen_at").notNull().defaultNow(),
    lastSeenAt: tstz("last_seen_at").notNull().defaultNow(),
  },
  (t) => [index("site_analytics_visitors_last_seen_idx").on(t.lastSeenAt)],
);
