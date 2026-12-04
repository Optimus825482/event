// "Salon ısı haritası" sekmesi: seçili etkinliğin masa başına ilgi raporu ve planı çizmek için masa geometrisi.
import { and, asc, eq, inArray, sql } from "drizzle-orm";
import { events, eventTables, reservations, tableTypes, tickets } from "@/db/schema";
import { ACTIVE_RESERVATION_STATUSES } from "@/domain/reservation-status";
import type { SaleCategory, TableAllocation } from "@/domain/seating";
import type { PolicyActor } from "@/features/auth/policy";
import { getSeatPrices } from "@/features/seating/prices";
import { parseDecor, type DecorKind, type TableShape } from "@/features/venue/schemas";
import { isUuid } from "@/lib/identifiers";
import { authorizeSiteAnalytics, HUMAN, inRange, resolvePeriod, rowsOf, type InsightDays, type ReportDb } from "./report-core";
import { tableSaleState, type TableSaleState } from "./report-math";

export type TableInterest = {
  /** `table_view` sayısı. */
  views: number;
  uniqueViewers: number;
  /** `table_view.engaged_ms` toplamı ve ortalaması. */
  totalEngagedMs: number;
  avgEngagedMs: number | null;
  selects: number;
  deselects: number;
  /** `selects - deselects`. */
  netSelects: number;
  uniqueSelectors: number;
};

export type TableHeatRow = TableInterest & {
  tableId: string;
  label: string;
  floor: number;
  x: number;
  y: number;
  rotation: number;
  shape: TableShape;
  isLoca: boolean;
  /** Düzenleyicide verilen çizim boyutu (px); yoksa kapasiteden türetilir. */
  size?: number | null;
  capacity: number;
  category: SaleCategory;
  /** Kategorinin kesin koltuk fiyatı; belirlenmemişse `null`. */
  seatPrice: string | null;
  allocation: TableAllocation;
  sellableSeats: number;
  /** Kesilmiş (`issued`) bilet sayısı. */
  soldSeats: number;
  saleState: TableSaleState;
  /** Olayların bir kısmı artık var olmayan masa kimliğinden, etiket eşleşmesiyle geldi (plan yeniden üretilmiş). */
  matchedByLabel: boolean;
};

export type PlanDecor = {
  id: string;
  kind: DecorKind;
  x: number;
  y: number;
  width: number;
  height: number;
  rotation: number;
  label: string;
  floor: number;
};

export type PlanLine = { id: string; x1: number; y1: number; x2: number; y2: number; color: string; width: number; floor: number };

export type TableHeatReport = {
  event: { eventId: string; name: string; startsAt: string };
  canvas: { width: number; height: number };
  decor: PlanDecor[];
  /** Ayırıcı çizgiler; eski planlarda yoktur. */
  lines?: PlanLine[];
  tables: TableHeatRow[];
  /** Ne kimliği ne etiketi güncel planda bulunan masalara ait olaylar (etiket bazında). */
  unmatched: ({ label: string } & TableInterest)[];
};

type InterestRow = {
  table_id: string | null;
  lost_label: string | null;
  by_label: boolean;
  views: number;
  unique_viewers: number;
  total_engaged_ms: number;
  avg_engaged_ms: number | null;
  selects: number;
  deselects: number;
  unique_selectors: number;
};

const NO_INTEREST: TableInterest = {
  views: 0,
  uniqueViewers: 0,
  totalEngagedMs: 0,
  avgEngagedMs: null,
  selects: 0,
  deselects: 0,
  netSelects: 0,
  uniqueSelectors: 0,
};

function interestOf(row: InterestRow): TableInterest {
  return {
    views: row.views,
    uniqueViewers: row.unique_viewers,
    totalEngagedMs: row.total_engaged_ms,
    avgEngagedMs: row.avg_engaged_ms,
    selects: row.selects,
    deselects: row.deselects,
    netSelects: row.selects - row.deselects,
    uniqueSelectors: row.unique_selectors,
  };
}

function shapeOf(value: string | null): TableShape {
  return value === "rectangle" || value === "square" ? value : "round";
}

/**
 * Masa başına ilgi (dönem içi, yalnız insan kayıtları) ve güncel satış durumu. Olay, kimliği güncel planda bulunan
 * masaya yazılır; kimlik artık yoksa (plan yeniden üretilmiş) kayıt anındaki etiketle eşleştirilir, o da yoksa
 * `unmatched` listesine düşer. Verisi olmayan masalar da sıfırlarla döner. Etkinlik yoksa `null`.
 */
export async function getTableHeatReport(
  db: ReportDb,
  actor: PolicyActor,
  options: { eventId: string; days: InsightDays; now?: Date },
): Promise<TableHeatReport | null> {
  authorizeSiteAnalytics(actor);
  return readTableHeatReport(db, options);
}

/** Yetki denetimsiz saf okuma (bkz. `getSiteOverview` / `readSiteOverview`). */
export async function readTableHeatReport(
  db: ReportDb,
  options: { eventId: string; days: InsightDays; now?: Date },
): Promise<TableHeatReport | null> {
  if (!isUuid(options.eventId)) return null;
  const [event] = await db
    .select({ eventId: events.id, name: events.name, startsAt: events.startsAt, layoutDecor: events.layoutDecor })
    .from(events)
    .where(eq(events.id, options.eventId));
  if (!event) return null;
  const period = resolvePeriod(options.now ?? new Date(), options.days);

  const tableRows = await db
    .select({
      tableId: eventTables.id,
      label: eventTables.label,
      floor: eventTables.floor,
      x: eventTables.x,
      y: eventTables.y,
      rotation: eventTables.rotation,
      shape: tableTypes.shape,
      isLoca: eventTables.isLoca,
      size: eventTables.size,
      capacity: eventTables.capacity,
      category: eventTables.saleCategory,
      allocation: eventTables.allocation,
      sellableSeats: eventTables.sellableSeats,
    })
    .from(eventTables)
    .leftJoin(tableTypes, eq(tableTypes.id, eventTables.tableTypeId))
    .where(eq(eventTables.eventId, event.eventId))
    .orderBy(asc(eventTables.sortNumber), asc(eventTables.label), asc(eventTables.id));
  const soldRows = await db
    .select({ tableId: tickets.tableId, value: sql<number>`count(*)::int` })
    .from(tickets)
    .where(and(eq(tickets.eventId, event.eventId), eq(tickets.status, "issued")))
    .groupBy(tickets.tableId);
  const reservedRows = await db
    .selectDistinct({ tableId: reservations.tableId })
    .from(reservations)
    .where(and(eq(reservations.eventId, event.eventId), inArray(reservations.status, [...ACTIVE_RESERVATION_STATUSES])));
  const prices = await getSeatPrices(db, event.eventId);

  // (event_id, table_id) kısmi indeksi: yalnız bu etkinliğin masa olayları okunur.
  const interestRows = await rowsOf<InterestRow>(
    db,
    sql`
      select
        coalesce(t.id, t2.id) as table_id,
        case when coalesce(t.id, t2.id) is null then coalesce(a.table_label, '') end as lost_label,
        bool_or(t.id is null and t2.id is not null) as by_label,
        (count(*) filter (where a.kind = 'table_view'))::int as views,
        (count(distinct a.visitor_hash) filter (where a.kind = 'table_view'))::int as unique_viewers,
        coalesce(sum(a.engaged_ms) filter (where a.kind = 'table_view'), 0)::float8 as total_engaged_ms,
        (avg(a.engaged_ms) filter (where a.kind = 'table_view'))::float8 as avg_engaged_ms,
        (count(*) filter (where a.kind = 'table_select'))::int as selects,
        (count(*) filter (where a.kind = 'table_deselect'))::int as deselects,
        (count(distinct a.visitor_hash) filter (where a.kind = 'table_select'))::int as unique_selectors
      from site_analytics_events a
      left join event_tables t on t.id = a.table_id and t.event_id = a.event_id
      left join event_tables t2 on t.id is null and t2.event_id = a.event_id and t2.label = a.table_label
      where a.event_id = ${event.eventId} and a.table_id is not null
        and ${inRange(period.from, period.to)} and ${HUMAN}
      group by 1, 2
      order by 2
    `,
  );

  const interestById = new Map(interestRows.flatMap((row) => (row.table_id ? [[row.table_id, row] as const] : [])));
  const soldById = new Map(soldRows.map((row) => [row.tableId, row.value]));
  const reservedIds = new Set(reservedRows.map((row) => row.tableId));
  const decor = parseDecor(event.layoutDecor);

  return {
    event: { eventId: event.eventId, name: event.name, startsAt: event.startsAt.toISOString() },
    canvas: { width: decor.width, height: decor.height },
    decor: decor.elements.map((item) => ({
      id: item.id,
      kind: item.kind,
      x: item.x,
      y: item.y,
      width: item.width,
      height: item.height,
      rotation: item.rotation,
      label: item.label,
      floor: item.floor ?? 1,
    })),
    lines: (decor.lines ?? []).map((line) => ({
      id: line.id,
      x1: line.x1,
      y1: line.y1,
      x2: line.x2,
      y2: line.y2,
      color: line.color,
      width: line.width,
      floor: line.floor ?? 1,
    })),
    tables: tableRows.map((row) => {
      const interest = interestById.get(row.tableId);
      const sellableSeats = row.sellableSeats ?? row.capacity;
      const soldSeats = soldById.get(row.tableId) ?? 0;
      return {
        ...(interest ? interestOf(interest) : NO_INTEREST),
        tableId: row.tableId,
        label: row.label,
        floor: row.floor,
        x: row.x,
        y: row.y,
        rotation: row.rotation,
        shape: shapeOf(row.shape),
        isLoca: row.isLoca,
        size: row.size,
        capacity: row.capacity,
        category: row.category,
        seatPrice: prices[row.category].finalPrice,
        allocation: row.allocation,
        sellableSeats,
        soldSeats,
        saleState: tableSaleState({
          allocation: row.allocation,
          sellableSeats,
          soldSeats,
          hasActiveReservation: reservedIds.has(row.tableId),
        }),
        matchedByLabel: interest?.by_label ?? false,
      };
    }),
    unmatched: interestRows
      .filter((row) => row.table_id === null)
      .map((row) => ({ label: row.lost_label || "(etiketsiz)", ...interestOf(row) })),
  };
}
