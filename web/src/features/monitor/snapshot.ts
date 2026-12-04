// Etkinlik izleme okuma modeli: OMS ekranlarının tamamı bu tek anlık görüntüden çizilir.
// Operasyon ekranında da görünen her rakam o ekranın kullandığı fonksiyondan alınır; burada yeniden hesaplanmaz.
import { eq } from "drizzle-orm";
import type { Db, Tx } from "@/db/client";
import { venueTemplates } from "@/db/schema";
import type { EventStatus } from "@/domain/event-status";
import type { PlanningStage } from "@/domain/planning-stage";
import type { SaleCategory, TableAllocation } from "@/domain/seating";
import { addMoney } from "@/features/archive/money";
import { ForbiddenError } from "@/features/auth/errors";
import type { Actor } from "@/features/auth/session";
import { eventStats, type EventStats } from "@/features/check-in/read-service";
import { getEventOrThrow } from "@/features/events/service";
import { FINANCE_CATEGORIES, type FinanceCategory } from "@/features/finance/constants";
import type { CategoryLine, FinanceMetrics } from "@/features/finance/metrics";
import { getFinanceOverview, type FinanceOverview } from "@/features/finance/overview";
import type { FinanceRevenue } from "@/features/finance/revenue";
import { getSeatingOverview } from "@/features/seating/queries";
import { getSeatOccupancy } from "@/features/ticketing/occupancy";
import { getSalesTotals, type SalesTotals } from "@/features/ticketing/stats";
import type { FloorPlanData } from "@/features/venue/plan-types";
import { DomainError } from "@/lib/action";
import { canMonitor } from "./access";
import { evaluateAttention, type AttentionItem } from "./attention";
import { eventCapacity } from "./capacity";
import { bucketGateEntries, entryRate, type GateBucket } from "./gate-flow";
import { projectNoShow, type NoShowProjection } from "./no-show";
import {
  readDailySales,
  readGateEntries,
  readHistoricalNoShowRate,
  readStageTransitions,
  readSaleOpenInputs,
  readStaffingReadiness,
  readTableCheckIns,
  readTableGuests,
} from "./queries";
import { planningProgress, type StaffingReadiness } from "./readiness";
import { buildStageTimeline, type StageTimeline } from "./stage-timeline";
import { buildSalesCurve, resolveSaleOpenedAt, type SalesCurve } from "./sales-curve";

export type MonitorTable = {
  id: string;
  label: string;
  capacity: number;
  category: SaleCategory;
  allocation: TableAllocation;
  isLoca: boolean;
  sold: number;
  held: number;
  casinoGuests: number;
  checkedIn: number;
  /** (sold + held + casinoGuests) / capacity, 0..1 kırpılmış; kapasite 0 ise 0. */
  fill: number;
};

export type IncomeCategoryLine = { category: FinanceCategory; estimated: string; actual: string | null };

export type EventMonitor = {
  generatedAt: string;
  event: {
    id: string;
    name: string;
    startsAt: string;
    endsAt: string | null;
    status: EventStatus;
    stage: PlanningStage;
    stageChangedAt: string | null;
    venueName: string | null;
    /** status === "active" */
    isLive: boolean;
  };
  currency: string;
  occupancy: {
    capacity: number;
    sellable: number;
    sold: number;
    held: number;
    casinoSeats: number;
    casinoGuests: number;
    free: number;
    checkedIn: number;
    /** (sold + casinoGuests) / capacity, 0..1 kırpılmış; kapasite 0 ise null. */
    rate: number | null;
  };
  sales: { totals: SalesTotals; curve: SalesCurve };
  finance: {
    revenue: FinanceRevenue;
    metrics: FinanceMetrics;
    targetProfit: string;
    /** direction = income kalemleri, kategoriye göre (FINANCE_CATEGORIES sırası). */
    incomeByCategory: IncomeCategoryLine[];
    /** metrics.expenseByCategory */
    expenseByCategory: CategoryLine[];
  };
  readiness: { stage: { reached: number; total: number }; staffing: StaffingReadiness };
  gate: { stats: EventStats; flow: GateBucket[]; entryRate: number | null; noShow: NoShowProjection };
  tables: MonitorTable[];
  plan: FloorPlanData;
  attention: AttentionItem[];
  timeline: StageTimeline;
};

const NOT_FOUND = "Etkinlik bulunamadı";
const MINUTE_MS = 60_000;
/** Kapı akışı penceresi: başlangıçtan bu kadar önce açılır. */
const GATE_LEAD_MINUTES = 60;
/** Bitiş saati yoksa pencere başlangıçtan bu kadar sonra kapanır. */
const GATE_FALLBACK_HOURS = 6;

const ratio = (part: number, whole: number) => Math.min(1, Math.max(0, part / whole));

/** Gelir kalemlerini kategoriye göre toplar; gerçekleşen hiç girilmemişse `null`. */
function incomeByCategory(items: FinanceOverview["items"]): IncomeCategoryLine[] {
  const lines: IncomeCategoryLine[] = [];
  for (const category of FINANCE_CATEGORIES) {
    const rows = items.filter((i) => i.direction === "income" && i.category === category);
    if (rows.length === 0) continue;
    const actuals = rows.flatMap((i) => (i.actualAmount === null ? [] : [i.actualAmount]));
    lines.push({
      category,
      estimated: addMoney(...rows.map((i) => i.estimatedAmount)),
      actual: actuals.length > 0 ? addMoney(...actuals) : null,
    });
  }
  return lines;
}

async function venueName(ex: Db | Tx, venueTemplateId: string | null): Promise<string | null> {
  if (!venueTemplateId) return null;
  const [row] = await ex.select({ name: venueTemplates.name }).from(venueTemplates).where(eq(venueTemplates.id, venueTemplateId));
  return row?.name ?? null;
}

async function readMonitor(ex: Db | Tx, actor: Actor, eventId: string, now: Date): Promise<EventMonitor> {
  const event = await getEventOrThrow(ex, eventId);
  if (event.isDemo) throw new DomainError("not_found", NOT_FOUND);

  // Sıralı okuma: işlem tek bağlantıdır; `pg` aynı istemcide eşzamanlı sorguyu sıraya alır ve bunu kullanımdan
  // kaldırılmış sayar (bkz. finance/headcount). Masa başına sorgu yoktur; her okuma etkinliğin tamamını döner.
  const fin = await getFinanceOverview(ex, actor, eventId);
  const totals = await getSalesTotals(ex, eventId);
  const stats = await eventStats(ex, actor, eventId);
  const seating = await getSeatingOverview(ex, actor, eventId);
  const occupancyByTable = await getSeatOccupancy(ex, eventId);
  const capacity = await eventCapacity(ex, eventId);
  const daily = await readDailySales(ex, eventId);
  const saleOpen = await readSaleOpenInputs(ex, eventId);
  const gateEntries = await readGateEntries(ex, eventId);
  const checkInsByTable = await readTableCheckIns(ex, eventId);
  const guestsByTable = await readTableGuests(ex, eventId);
  const staffing = await readStaffingReadiness(ex, eventId);
  const historicalNoShowRate = await readHistoricalNoShowRate(ex);
  const venue = await venueName(ex, event.venueTemplateId);
  const transitions = await readStageTransitions(ex, eventId);

  const tables: MonitorTable[] = seating.tables.map((t) => {
    const occ = occupancyByTable.get(t.id);
    const sold = occ?.issued ?? 0;
    const held = occ?.held ?? 0;
    const casinoGuests = guestsByTable[t.id] ?? 0;
    return {
      id: t.id,
      label: t.label,
      capacity: t.capacity,
      category: t.category,
      allocation: t.allocation,
      isLoca: t.isLoca,
      sold,
      held,
      casinoGuests,
      checkedIn: checkInsByTable[t.id] ?? 0,
      fill: t.capacity > 0 ? ratio(sold + held + casinoGuests, t.capacity) : 0,
    };
  });

  const sold = totals.issued;
  const casinoGuests = stats.expectedGuests;
  const entry = {
    arrived: stats.ticketsCheckedIn + stats.checkedInGuests,
    expected: stats.ticketsIssued + stats.expectedGuests,
  };
  const occupancy: EventMonitor["occupancy"] = {
    capacity,
    sellable: fin.revenue.sellableSeats,
    sold,
    held: tables.reduce((n, t) => n + t.held, 0),
    casinoSeats: fin.headcount.casinoCapacity,
    casinoGuests,
    free: tables.reduce((n, t) => n + Math.max(0, t.capacity - t.sold - t.held - t.casinoGuests), 0),
    checkedIn: entry.arrived,
    rate: capacity > 0 ? ratio(sold + casinoGuests, capacity) : null,
  };

  const curve = buildSalesCurve({
    daily,
    openedAt: resolveSaleOpenedAt(saleOpen),
    eventStartsAt: event.startsAt,
    sellableSeats: occupancy.sellable,
    now,
  });

  const gateFrom = new Date(event.startsAt.getTime() - GATE_LEAD_MINUTES * MINUTE_MS);
  const gateEnd = event.endsAt ?? new Date(event.startsAt.getTime() + GATE_FALLBACK_HOURS * 60 * MINUTE_MS);
  const gateTo = new Date(Math.min(now.getTime(), gateEnd.getTime()));

  const finance: EventMonitor["finance"] = {
    revenue: fin.revenue,
    metrics: fin.metrics,
    targetProfit: fin.plan.targetProfit,
    incomeByCategory: incomeByCategory(fin.items),
    expenseByCategory: fin.metrics.expenseByCategory,
  };

  return {
    generatedAt: now.toISOString(),
    event: {
      id: event.id,
      name: event.name,
      startsAt: event.startsAt.toISOString(),
      endsAt: event.endsAt ? event.endsAt.toISOString() : null,
      status: event.status,
      stage: event.planningStage,
      stageChangedAt: event.stageChangedAt ? event.stageChangedAt.toISOString() : null,
      venueName: venue,
      isLive: event.status === "active",
    },
    currency: fin.currency,
    occupancy,
    sales: { totals, curve },
    finance,
    readiness: { stage: planningProgress(event.planningStage), staffing },
    gate: {
      stats,
      flow: bucketGateEntries(gateEntries, gateFrom, gateTo),
      entryRate: entryRate(entry),
      noShow: projectNoShow({ ...entry, historicalRate: historicalNoShowRate }),
    },
    tables,
    plan: seating.plan,
    attention: evaluateAttention({
      now,
      startsAt: event.startsAt,
      status: event.status,
      stage: event.planningStage,
      stageChangedAt: event.stageChangedAt,
      salesPace: curve.pace,
      estimatedNet: fin.revenue.estimatedNet,
      targetProfit: finance.targetProfit,
      expenseByCategory: finance.expenseByCategory,
      unassignedPoints: staffing.unassignedPoints,
      entry,
    }),
    timeline: buildStageTimeline({
      createdAt: event.createdAt,
      now,
      stage: event.planningStage,
      status: event.status,
      stageChangedAt: event.stageChangedAt,
      planningTransitions: transitions.planning,
      statusTransitions: transitions.status,
    }),
  };
}

/**
 * Bir etkinliğin izleme anlık görüntüsü (JSON-güvenli: zamanlar ISO, para ondalık dizge). İzleme yetkisi yoksa
 * `ForbiddenError`; etkinlik yoksa ya da demo ise `DomainError("not_found")`. `Db` verilirse tek
 * `repeatable read, read only` işlemde okunur; `Tx` verilirse çağıranın işleminden okunur.
 */
export async function getEventMonitor(ex: Db | Tx, actor: Actor, eventId: string, now: Date = new Date()): Promise<EventMonitor> {
  if (!canMonitor(actor)) throw new ForbiddenError();
  if ("rollback" in ex) return readMonitor(ex, actor, eventId, now);
  return ex.transaction((tx) => readMonitor(tx, actor, eventId, now), {
    isolationLevel: "repeatable read",
    accessMode: "read only",
  });
}
