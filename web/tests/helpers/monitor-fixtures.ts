// OMS ekran testleri için ortak, tam tipli `EventMonitor` örnekleri. Salon, Finans ve Özet testleri aynı kaynağı kullanır.
import type { EventStatus } from "@/domain/event-status";
import type { PlanningStage } from "@/domain/planning-stage";
import type { EventMonitor, MonitorTable } from "@/features/monitor/snapshot";
import { buildStageTimeline } from "@/features/monitor/stage-timeline";

export type DeepPartial<T> = T extends readonly unknown[] ? T : T extends object ? { [K in keyof T]?: DeepPartial<T[K]> } : T;

const isPlainObject = (v: unknown): v is Record<string, unknown> =>
  typeof v === "object" && v !== null && !Array.isArray(v);

/** Düz nesneleri derinlemesine birleştirir; diziler ve ilkel değerler (null dahil) bütünüyle değiştirilir. */
function deepMerge<T>(base: T, patch: DeepPartial<T> | undefined): T {
  if (patch === undefined) return base;
  if (!isPlainObject(base) || !isPlainObject(patch)) return patch as T;
  const out: Record<string, unknown> = { ...base };
  for (const [key, value] of Object.entries(patch)) {
    if (value === undefined) continue;
    out[key] = deepMerge(out[key], value as never);
  }
  return out as T;
}

function table(id: string, label: string, over: Partial<MonitorTable> = {}): MonitorTable {
  const t: MonitorTable = {
    id,
    label,
    capacity: 10,
    category: "standard",
    allocation: "online",
    isLoca: false,
    sold: 0,
    held: 0,
    casinoGuests: 0,
    checkedIn: 0,
    fill: 0,
    ...over,
  };
  return { ...t, fill: t.capacity > 0 ? Math.min(1, (t.sold + t.held + t.casinoGuests) / t.capacity) : 0 };
}

const money = (revenueCategory: { seats: number; sold: number; price: string | null; projected: string; actual: string }) => ({
  ...revenueCategory,
  priceKind: revenueCategory.price ? ("final" as const) : null,
});

/** Sabit geçmişli zaman çizgisi: 1 Kasım'da yaratıldı, aşamalar 20 Kasım ve 1 Aralık'ta ilerledi, 2 Kasım'da yayınlandı. */
function timelineFor(stage: PlanningStage, status: EventStatus, now: string): EventMonitor["timeline"] {
  const planning = [
    { from: "defined", to: "layout_ready", at: new Date("2026-11-10T09:00:00Z"), actorName: "Ayşe Kaya" },
    { from: "layout_ready", to: "staffing_ready", at: new Date("2026-11-20T09:00:00Z"), actorName: "Mehmet Demir" },
    { from: "staffing_ready", to: "tables_classified", at: new Date("2026-12-01T09:00:00Z"), actorName: "Ayşe Kaya" },
  ] as const;
  const statusSteps = [
    { from: "draft", to: "published", at: new Date("2026-11-02T08:00:00Z"), actorName: "Ayşe Kaya" },
    { from: "published", to: "active", at: new Date("2026-12-31T18:00:00Z"), actorName: null },
  ] as const;
  const order = ["defined", "layout_ready", "staffing_ready", "tables_classified"];
  const reached = planning.filter((t) => order.indexOf(t.to) <= order.indexOf(stage));
  return buildStageTimeline({
    createdAt: new Date("2026-11-01T08:00:00Z"),
    now: new Date(now),
    stage,
    status,
    stageChangedAt: reached.length ? reached[reached.length - 1]!.at : null,
    planningTransitions: reached,
    statusTransitions: status === "draft" ? [] : status === "published" ? statusSteps.slice(0, 1) : statusSteps,
  });
}

/** Yayında bir etkinlik: satış, finans, personel ve birkaç masa dolu. Kapı akışı boş, canlı değil. */
function baseMonitor(): EventMonitor {
  return {
    generatedAt: "2026-12-04T10:00:00.000Z",
    event: {
      id: "11111111-1111-4111-8111-111111111111",
      name: "Yılbaşı Gala Gecesi",
      startsAt: "2026-12-31T18:00:00.000Z",
      endsAt: "2027-01-01T01:00:00.000Z",
      status: "published",
      stage: "tables_classified",
      stageChangedAt: "2026-12-01T09:00:00.000Z",
      venueName: "Ana Salon",
      isLive: false,
    },
    currency: "TRY",
    occupancy: { capacity: 200, sellable: 180, sold: 120, held: 10, casinoSeats: 20, casinoGuests: 12, free: 58, checkedIn: 0, rate: 0.66 },
    sales: {
      totals: {
        issued: 120,
        revenue: "300000.00",
        demoIssued: 0,
        demoRevenue: "0.00",
        checkedIn: 0,
        byCategory: {
          standard: { issued: 80, revenue: "160000.00" },
          premium: { issued: 30, revenue: "90000.00" },
          vip: { issued: 10, revenue: "50000.00" },
        },
      },
      curve: {
        openedDay: "2026-11-01",
        eventDay: "2026-12-31",
        sellableSeats: 180,
        points: [
          { day: "2026-11-01", cumulative: 10, target: 0 },
          { day: "2026-11-20", cumulative: 70, target: 55 },
          { day: "2026-12-04", cumulative: 120, target: 100 },
        ],
        pace: 1.2,
      },
    },
    finance: {
      revenue: {
        byCategory: {
          standard: money({ seats: 100, sold: 80, price: "2000.00", projected: "200000.00", actual: "160000.00" }),
          premium: money({ seats: 50, sold: 30, price: "3000.00", projected: "150000.00", actual: "90000.00" }),
          vip: money({ seats: 30, sold: 10, price: "5000.00", projected: "150000.00", actual: "50000.00" }),
        },
        sellableSeats: 180,
        ticketsSold: 120,
        projectionBasis: "final",
        projectedTicket: "500000.00",
        actualTicket: "300000.00",
        casinoShare: "40000.00",
        estimatedIncome: "560000.00",
        actualIncome: "340000.00",
        estimatedExpense: "380000.00",
        actualExpense: "210000.00",
        estimatedNet: "180000.00",
        actualNet: "130000.00",
        breakEvenTicketRevenue: "340000.00",
      },
      metrics: {
        expenseByCategory: [{ category: "artist_fee", estimated: "150000.00", actual: "100000.00", variance: "-50000.00", share: 39.5 }],
        fnbSourced: { count: 2, estimated: "40000.00", actual: "20000.00" },
        sellThrough: 66.7,
        averageTicketPrice: "2500.00",
        estimatedMargin: 32.1,
        actualMargin: 38.2,
        targetAttainment: 65,
        breakEvenTickets: 136,
        breakEvenOccupancy: 75.6,
        costPerGuestEstimated: "2111.11",
        costPerGuestActual: "1590.91",
        revenuePerGuestEstimated: "3111.11",
        revenuePerGuestActual: "2575.76",
        artistFeeRatio: 39.5,
        payables: { total: "210000.00", paid: "120000.00", unpaid: "90000.00", overdue: "0.00", unpaidCount: 3, overdueCount: 0 },
        casino: { capacity: 20, reserved: 12, arrived: 0, fillRate: 60, transferIncome: "40000.00", seatValue: "50000.00" },
      },
      targetProfit: "200000.00",
      incomeByCategory: [
        { category: "sponsorship", estimated: "500000.00", actual: "300000.00" },
        { category: "other", estimated: "40000.00", actual: null },
      ],
      expenseByCategory: [{ category: "artist_fee", estimated: "150000.00", actual: "100000.00", variance: "-50000.00", share: 39.5 }],
    },
    readiness: {
      stage: { reached: 4, total: 8 },
      staffing: { servicePoints: 10, staffedPoints: 7, unassignedPoints: 3, requiredStaff: 30, assignedStaff: 22 },
    },
    gate: {
      stats: {
        pending: 4,
        confirmed: 8,
        checkedIn: 0,
        cancelled: 1,
        noShow: 0,
        expectedGuests: 12,
        checkedInGuests: 0,
        totalExpected: 12,
        remaining: 12,
        checkInPercentage: 0,
        ticketsIssued: 120,
        ticketsCheckedIn: 0,
      },
      flow: [],
      entryRate: 0,
      noShow: { notArrived: 132, historicalRate: 0.08, projected: 11 },
    },
    tables: [
      table("t1", "A1", { sold: 8, held: 1, casinoGuests: 0 }),
      table("t2", "A2", { sold: 10 }),
      table("t3", "B1", { category: "premium", sold: 4, casinoGuests: 4 }),
      table("t4", "Loca 1", { category: "vip", isLoca: true, capacity: 6, sold: 2 }),
      table("t5", "C1", { allocation: "casino", casinoGuests: 6 }),
      table("t6", "C2"),
    ],
    plan: { canvas: { width: 1200, height: 800 }, tables: [], decor: [] },
    attention: [
      { code: "unassigned_points", level: "warning", message: "3 hizmet noktasına personel atanmadı", tab: "asamalar" },
    ],
    timeline: timelineFor("tables_classified", "published", "2026-12-04T10:00:00.000Z"),
  };
}

/** Tam, gerçekçi bir anlık görüntü; `overrides` derin birleştirilir (diziler bütünüyle değişir). */
export function monitorFixture(overrides?: DeepPartial<EventMonitor>): EventMonitor {
  return deepMerge<EventMonitor>(baseMonitor(), overrides);
}

/** Masası, satışı, gideri ve personeli olmayan etkinlik: sıfırlar, boş oranlar, boş diziler, dikkat maddesi yok. */
export function emptyMonitorFixture(): EventMonitor {
  return monitorFixture({
    event: { stage: "defined" },
    occupancy: { capacity: 0, sellable: 0, sold: 0, held: 0, casinoSeats: 0, casinoGuests: 0, free: 0, checkedIn: 0, rate: null },
    sales: {
      totals: {
        issued: 0,
        revenue: "0.00",
        checkedIn: 0,
        byCategory: {
          standard: { issued: 0, revenue: "0.00" },
          premium: { issued: 0, revenue: "0.00" },
          vip: { issued: 0, revenue: "0.00" },
        },
      },
      curve: { sellableSeats: 0, points: [], pace: null },
    },
    finance: {
      revenue: {
        byCategory: {
          standard: { seats: 0, sold: 0, price: null, priceKind: null, projected: "0.00", actual: "0.00" },
          premium: { seats: 0, sold: 0, price: null, priceKind: null, projected: "0.00", actual: "0.00" },
          vip: { seats: 0, sold: 0, price: null, priceKind: null, projected: "0.00", actual: "0.00" },
        },
        sellableSeats: 0,
        ticketsSold: 0,
        projectionBasis: "none",
        projectedTicket: "0.00",
        actualTicket: "0.00",
        casinoShare: "0.00",
        estimatedIncome: "0.00",
        actualIncome: "0.00",
        estimatedExpense: "0.00",
        actualExpense: "0.00",
        estimatedNet: "0.00",
        actualNet: "0.00",
        breakEvenTicketRevenue: "0.00",
      },
      metrics: {
        expenseByCategory: [],
        fnbSourced: { count: 0, estimated: "0.00", actual: "0.00" },
        sellThrough: null,
        averageTicketPrice: null,
        estimatedMargin: null,
        actualMargin: null,
        targetAttainment: null,
        breakEvenTickets: null,
        breakEvenOccupancy: null,
        costPerGuestEstimated: null,
        costPerGuestActual: null,
        revenuePerGuestEstimated: null,
        revenuePerGuestActual: null,
        artistFeeRatio: null,
        payables: { total: "0.00", paid: "0.00", unpaid: "0.00", overdue: "0.00", unpaidCount: 0, overdueCount: 0 },
        casino: { capacity: 0, reserved: 0, arrived: 0, fillRate: null, transferIncome: "0.00", seatValue: null },
      },
      targetProfit: "0.00",
      incomeByCategory: [],
      expenseByCategory: [],
    },
    readiness: {
      stage: { reached: 1, total: 8 },
      staffing: { servicePoints: 0, staffedPoints: 0, unassignedPoints: 0, requiredStaff: 0, assignedStaff: 0 },
    },
    gate: {
      stats: {
        pending: 0, confirmed: 0, checkedIn: 0, cancelled: 0, noShow: 0, expectedGuests: 0, checkedInGuests: 0,
        totalExpected: 0, remaining: 0, checkInPercentage: 0, ticketsIssued: 0, ticketsCheckedIn: 0,
      },
      flow: [],
      entryRate: null,
      noShow: { notArrived: 0, historicalRate: null, projected: null },
    },
    tables: [],
    attention: [],
    timeline: timelineFor("defined", "published", "2026-12-04T10:00:00.000Z"),
  });
}

/** Canlı etkinlik: durum `active`, kapı akışında 15 dakikalık dilimler var, girişler sürüyor. */
export function liveMonitorFixture(overrides?: DeepPartial<EventMonitor>): EventMonitor {
  const live: DeepPartial<EventMonitor> = {
    generatedAt: "2026-12-31T19:20:00.000Z",
    event: { status: "active", isLive: true, stage: "sales_closed" },
    gate: {
      stats: { ticketsCheckedIn: 70, checkedInGuests: 8, checkedIn: 8, totalExpected: 12, remaining: 4, checkInPercentage: 67 },
      flow: [
        { start: "2026-12-31T17:00:00.000Z", people: 4 },
        { start: "2026-12-31T17:15:00.000Z", people: 12 },
        { start: "2026-12-31T17:30:00.000Z", people: 25 },
        { start: "2026-12-31T17:45:00.000Z", people: 22 },
        { start: "2026-12-31T18:00:00.000Z", people: 15 },
      ],
      entryRate: 0.59,
      noShow: { notArrived: 54, historicalRate: 0.08, projected: 11 },
    },
    occupancy: { checkedIn: 78 },
    attention: [],
    timeline: timelineFor("tables_classified", "active", "2026-12-31T19:20:00.000Z"),
  };
  return monitorFixture(deepMerge<DeepPartial<EventMonitor>>(live, overrides));
}
