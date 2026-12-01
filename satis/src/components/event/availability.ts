import type { Availability, EventDetail } from "@/lib/core/contract";
import { formatEventWhen } from "@/lib/time-zone";

/** Bu sayının altında (dahil) boş masa kaldığında gösterge çıkar; üstünde hiçbir şey yazılmaz. */
export const LOW_TABLE_THRESHOLD = 5;

export type AvailabilitySignal = { kind: "sold_out" } | { kind: "low"; tables: number } | null;

type PlanTables = EventDetail["plan"]["tables"];

/**
 * Satın alınabilir masa sayısı. Salon planındaki kuralla aynıdır: satıştaki masa, boş sandalyesi varsa
 * ve (bütün satılıyorsa) tamamı boşsa alınabilir.
 */
export function countAvailableTables(tables: PlanTables, availability: Availability): number {
  const freeById = new Map(availability.tables.map((row) => [row.id, row.free]));
  return tables.filter((table) => {
    if (!table.sellable) return false;
    const free = freeById.get(table.id) ?? 0;
    if (free <= 0) return false;
    return !(table.wholeOnly && free < (table.seats ?? 0));
  }).length;
}

/**
 * Canlı masa durumundan dürüst gösterge. Satış açık değilse, canlı durum okunamadıysa ya da planda
 * satıştaki masa yoksa `null` döner: bilinmeyen şey "tükendi" diye gösterilmez.
 */
export function availabilitySignal(
  event: { sale: Pick<EventDetail["sale"], "state">; plan: Pick<EventDetail["plan"], "tables"> },
  availability: Availability | null,
): AvailabilitySignal {
  if (event.sale.state !== "open" || availability === null) return null;
  if (!event.plan.tables.some((table) => table.sellable)) return null;
  const available = countAvailableTables(event.plan.tables, availability);
  if (available === 0) return { kind: "sold_out" };
  return available <= LOW_TABLE_THRESHOLD ? { kind: "low", tables: available } : null;
}

export function availabilityLabel(signal: AvailabilitySignal): string | null {
  if (signal === null) return null;
  return signal.kind === "sold_out" ? "Tükendi" : `Son ${signal.tables} masa`;
}

/** Satışın açılış (henüz başlamadıysa) ya da kapanış (açıksa) zamanı; sözleşme vermiyorsa `null`. */
export function saleWindowNote(sale: Pick<EventDetail["sale"], "state" | "opensAt" | "closesAt">): string | null {
  if (sale.state === "not_started" && sale.opensAt) return `Bilet satışı ${formatEventWhen(sale.opensAt)} itibarıyla açılır.`;
  if (sale.state === "open" && sale.closesAt) return `Online satış ${formatEventWhen(sale.closesAt)} saatine kadar açıktır.`;
  return null;
}
