import { and, asc, desc, eq, inArray, sql } from "drizzle-orm";
import type { Db, Tx } from "@/db/client";
import { eventArchives, events, reservations, venueTemplates } from "@/db/schema";
import type { EventStatus } from "@/domain/event-status";
import type { PlanningStage } from "@/domain/planning-stage";
import { ACTIVE_RESERVATION_STATUSES } from "@/domain/reservation-status";
import { toArchiveSummary } from "@/features/archive/read";
import { authorize } from "@/features/auth/policy";
import type { Actor } from "@/features/auth/session";
import { readFinanceCore } from "@/features/finance/core";
import { getSalesTotals } from "@/features/ticketing/stats";
import { eventCapacity } from "./capacity";

export type MonitorEventGroup = "live" | "upcoming" | "completed" | "cancelled";

export type MonitorEventCard = {
  id: string;
  name: string;
  startsAt: string;
  status: EventStatus;
  stage: PlanningStage;
  venueName: string | null;
  /** (satılan bilet + Casino misafiri) / toplam kapasite, 0..1; kapasite 0 ya da gruba uygulanmıyorsa null. */
  occupancyRate: number | null;
  /** Tamamlanan: arşiv `netActual`; canlı/yaklaşan: tahmini net; iptal edilen ve arşivsiz tamamlanan: null. */
  net: { amount: string; kind: "estimated" | "actual" } | null;
  currency: string;
};

export type MonitorEventGroups = Record<MonitorEventGroup, MonitorEventCard[]>;

const COMPLETED_LIMIT = 20;
const CANCELLED_LIMIT = 10;
/** `currency` sütununun varsayılanı; para tutarı okunmayan kartlarda gösterim birimi. */
const FALLBACK_CURRENCY = "TRY";

export function monitorGroupOf(status: EventStatus): MonitorEventGroup {
  if (status === "active") return "live";
  if (status === "completed") return "completed";
  if (status === "cancelled") return "cancelled";
  return "upcoming";
}

type EventRow = {
  id: string;
  name: string;
  startsAt: Date;
  status: EventStatus;
  stage: PlanningStage;
  venueName: string | null;
};

const columns = {
  id: events.id,
  name: events.name,
  startsAt: events.startsAt,
  status: events.status,
  stage: events.planningStage,
  venueName: venueTemplates.name,
};

function base(ex: Db | Tx) {
  return ex.select(columns).from(events).leftJoin(venueTemplates, eq(venueTemplates.id, events.venueTemplateId));
}

/** Aktif Casino rezervasyonlarının toplam misafiri. */
async function casinoGuests(ex: Db | Tx, eventId: string): Promise<number> {
  const [row] = await ex
    .select({ total: sql<number>`coalesce(sum(${reservations.guestCount}), 0)::int` })
    .from(reservations)
    .where(and(eq(reservations.eventId, eventId), inArray(reservations.status, ACTIVE_RESERVATION_STATUSES)));
  return row?.total ?? 0;
}

async function openCard(ex: Db | Tx, row: EventRow): Promise<MonitorEventCard> {
  const core = await readFinanceCore(ex, row.id);
  const capacity = await eventCapacity(ex, row.id);
  let occupancyRate: number | null = null;
  if (capacity > 0) {
    const sold = (await getSalesTotals(ex, row.id)).issued;
    const guests = await casinoGuests(ex, row.id);
    occupancyRate = Math.min(1, (sold + guests) / capacity);
  }
  return {
    ...cardBase(row),
    occupancyRate,
    net: { amount: core.revenue.estimatedNet, kind: "estimated" },
    currency: core.summary.currency,
  };
}

function cardBase(row: EventRow) {
  return {
    id: row.id,
    name: row.name,
    startsAt: row.startsAt.toISOString(),
    status: row.status,
    stage: row.stage,
    venueName: row.venueName,
  };
}

async function completedCard(ex: Db | Tx, row: EventRow): Promise<MonitorEventCard> {
  const [archive] = await ex.select().from(eventArchives).where(eq(eventArchives.eventId, row.id)).limit(1);
  return {
    ...cardBase(row),
    occupancyRate: null,
    net: archive ? { amount: toArchiveSummary(archive).netActual, kind: "actual" } : null,
    currency: archive?.currency ?? FALLBACK_CURRENCY,
  };
}

/**
 * Sahip listesi: demo olmayan etkinlikler yaşam döngüsü gruplarında. Canlı/yaklaşan başlangıca göre artan;
 * tamamlanan (en çok 20) ve iptal edilen (en çok 10) azalan. Yazma yok; yetki `events`/`view`.
 */
export async function listMonitorEvents(ex: Db | Tx, actor: Actor): Promise<MonitorEventGroups> {
  authorize(actor, "events", "view");
  const real = eq(events.isDemo, false);
  const open = await base(ex)
    .where(and(real, inArray(events.status, ["draft", "published", "active"])))
    .orderBy(asc(events.startsAt), asc(events.id));
  const completed = await base(ex)
    .where(and(real, eq(events.status, "completed")))
    .orderBy(desc(events.startsAt), desc(events.id))
    .limit(COMPLETED_LIMIT);
  const cancelled = await base(ex)
    .where(and(real, eq(events.status, "cancelled")))
    .orderBy(desc(events.startsAt), desc(events.id))
    .limit(CANCELLED_LIMIT);

  const groups: MonitorEventGroups = { live: [], upcoming: [], completed: [], cancelled: [] };
  // Aynı istemcide sıralı okunur (işlem içinde eşzamanlı sorgu açılmaz).
  for (const row of open) groups[monitorGroupOf(row.status)].push(await openCard(ex, row));
  for (const row of completed) groups.completed.push(await completedCard(ex, row));
  for (const row of cancelled) {
    groups.cancelled.push({ ...cardBase(row), occupancyRate: null, net: null, currency: FALLBACK_CURRENCY });
  }
  return groups;
}
