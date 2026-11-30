import { sql } from "drizzle-orm";
import { bigint, check, index, pgTable, text, uuid } from "drizzle-orm/pg-core";
import { tstz } from "./columns";
import { events } from "./events";

export const SITE_EVENT_KINDS = ["page_view", "event_view", "plan_open", "seat_select", "checkout_start"] as const;
export type SiteEventKind = (typeof SITE_EVENT_KINDS)[number];

export const SITE_DEVICES = ["mobile", "tablet", "desktop"] as const;
export type SiteDevice = (typeof SITE_DEVICES)[number];

/**
 * Satış sitesi ziyaret ve ilgi olayları. Kişisel veri tutulmaz: IP, User-Agent, ad ya da e-posta yoktur;
 * ziyaretçi ve oturum kimlikleri tuzlu SHA-256 özetinin ilk 32 karakteridir (bkz. `features/site-analytics/ingest.ts`).
 * `occurredAt` sunucu saatidir (istemci saatine güvenilmez); `path` normalize edilmiş, belirteçsiz yoldur.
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
  },
  (t) => [
    check(
      "site_analytics_events_kind_valid",
      sql`${t.kind} IN ('page_view', 'event_view', 'plan_open', 'seat_select', 'checkout_start')`,
    ),
    check("site_analytics_events_device_valid", sql`${t.device} IN ('mobile', 'tablet', 'desktop')`),
    index("site_analytics_events_occurred_at_idx").on(t.occurredAt),
    index("site_analytics_events_event_kind_idx").on(t.eventId, t.kind, t.occurredAt),
  ],
);
