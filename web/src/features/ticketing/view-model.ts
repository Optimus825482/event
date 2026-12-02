import { formatCurrency } from "@/lib/money-format";
/** İç Siparişler ekranının saf gösterim yardımcıları. Para dizge olarak işlenir; `Number` kullanılmaz. */

export const DEMO_BADGE = "DEMO";

type Occupancy = { held: number; issued: number; seats: number };

/** `"5/8"`: dolu pay = tutulan + satılan. */
export function occupancyLabel(row: Occupancy): string {
  return `${row.held + row.issued}/${row.seats}`;
}

export function occupancyTone(row: Occupancy): "empty" | "partial" | "full" {
  const taken = row.held + row.issued;
  if (taken <= 0) return "empty";
  return taken >= row.seats ? "full" : "partial";
}

export function orderStatusLabel(status: "pending" | "paid" | "cancelled"): string {
  if (status === "cancelled") return "İptal edildi";
  return status === "paid" ? "Ödendi" : "Tutuluyor";
}

/** `"3000.00"`, `"TRY"` → `"₺3.000,00"`; ortak biçimlendiriciye devreder. */
export function formatMoney(amount: string, currency: string): string {
  return formatCurrency(amount, currency);
}
