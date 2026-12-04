// Salon ekranının rezervasyon okuma modeli (saf, istemci güvenli): ham satırlardan özet, Casino masaları ve liste kurulur.
// Durum tanımları operasyon ekranıyla aynıdır (`domain/reservation-status`, `reservations/labels`); iptal ve gelmedi
// kendi satırlarında sayılır, hiçbiri atılmaz. Kişisel veri: yalnızca rezervasyon sahibi adı (operasyon listesi `guestName`'i
// `reservations:view` olan herkese gösterir); telefon, e-posta, kimlik ve not bu modele hiç girmez.
import { ACTIVE_RESERVATION_STATUSES, RESERVATION_STATUSES, type ReservationStatus } from "@/domain/reservation-status";
import type { SaleCategory, TableAllocation } from "@/domain/seating";
import { RESERVATION_STATUS_LABELS } from "@/features/reservations/labels";

export type StatusTally = { reservations: number; guests: number };
export type StatusSummary = Record<ReservationStatus, StatusTally>;

export type MonitorCasinoTable = {
  tableId: string;
  tableName: string;
  category: SaleCategory;
  capacity: number;
  /** Etkin (bekliyor + onaylı + giriş yaptı) rezervasyonların misafir toplamı. */
  reservedGuests: number;
  /** Giriş yapmış rezervasyonların misafir toplamı. */
  checkedInGuests: number;
  byStatus: StatusSummary;
};

export type MonitorReservation = {
  id: string;
  tableId: string;
  tableName: string;
  guestCount: number;
  status: ReservationStatus;
  statusLabel: string;
  holderName?: string;
  createdAt: string;
  checkedInAt?: string;
};

export type MonitorReservations = {
  summary: { byStatus: StatusSummary; totalGuests: number };
  casinoTables: MonitorCasinoTable[];
  reservations: MonitorReservation[];
};

export type RawTableRow = { id: string; label: string; capacity: number; saleCategory: SaleCategory; allocation: TableAllocation };
export type RawReservationRow = {
  id: string;
  tableId: string;
  guestCount: number;
  status: ReservationStatus;
  guestName: string | null;
  createdAt: Date;
  checkedInAt: Date | null;
};

/** Ekranda bir adımda gösterilen satır sayısı. */
export const RESERVATION_PAGE_SIZE = 50;

const collator = new Intl.Collator("tr", { numeric: true, sensitivity: "base" });
export const naturalCompare = (a: string, b: string): number => collator.compare(a, b);

const emptySummary = (): StatusSummary =>
  Object.fromEntries(RESERVATION_STATUSES.map((s) => [s, { reservations: 0, guests: 0 }])) as StatusSummary;

const isActive = (status: ReservationStatus): boolean => (ACTIVE_RESERVATION_STATUSES as readonly string[]).includes(status);

function tally(summary: StatusSummary, row: Pick<RawReservationRow, "status" | "guestCount">) {
  summary[row.status].reservations += 1;
  summary[row.status].guests += row.guestCount;
}

export function buildReservationsModel(tables: readonly RawTableRow[], rows: readonly RawReservationRow[]): MonitorReservations {
  const nameById = new Map(tables.map((t) => [t.id, t.label]));
  const byStatus = emptySummary();
  const perTable = new Map<string, StatusSummary>();
  let totalGuests = 0;

  for (const row of rows) {
    tally(byStatus, row);
    if (isActive(row.status)) totalGuests += row.guestCount;
    let s = perTable.get(row.tableId);
    if (!s) perTable.set(row.tableId, (s = emptySummary()));
    tally(s, row);
  }

  const casinoTables: MonitorCasinoTable[] = tables
    .filter((t) => t.allocation === "casino")
    .map((t) => {
      const s = perTable.get(t.id) ?? emptySummary();
      const reservedGuests = RESERVATION_STATUSES.filter(isActive).reduce((n, st) => n + s[st].guests, 0);
      return { tableId: t.id, tableName: t.label, category: t.saleCategory, capacity: t.capacity, reservedGuests, checkedInGuests: s.checked_in.guests, byStatus: s };
    })
    .sort((a, b) => naturalCompare(a.tableName, b.tableName) || a.tableId.localeCompare(b.tableId));

  const reservations: MonitorReservation[] = rows
    .map((row): MonitorReservation => {
      const holder = row.guestName?.trim();
      return {
        id: row.id,
        tableId: row.tableId,
        tableName: nameById.get(row.tableId) ?? "",
        guestCount: row.guestCount,
        status: row.status,
        statusLabel: RESERVATION_STATUS_LABELS[row.status],
        ...(holder ? { holderName: holder } : {}),
        createdAt: row.createdAt.toISOString(),
        ...(row.checkedInAt ? { checkedInAt: row.checkedInAt.toISOString() } : {}),
      };
    })
    .sort((a, b) => naturalCompare(a.tableName, b.tableName) || a.createdAt.localeCompare(b.createdAt) || a.id.localeCompare(b.id));

  return { summary: { byStatus, totalGuests }, casinoTables, reservations };
}

/** `null` süzgeç hepsini verir. */
export function filterReservations(list: readonly MonitorReservation[], status: ReservationStatus | null): MonitorReservation[] {
  return status === null ? [...list] : list.filter((r) => r.status === status);
}

export function reservationsForTable(list: readonly MonitorReservation[], tableId: string): MonitorReservation[] {
  return list.filter((r) => r.tableId === tableId);
}

/** İlk `steps` adımı (her adım 50 satır) ve kalan satır sayısı. */
export function pageSlice<T>(list: readonly T[], steps: number): { items: T[]; remaining: number } {
  const end = Math.max(1, steps) * RESERVATION_PAGE_SIZE;
  return { items: list.slice(0, end), remaining: Math.max(0, list.length - end) };
}
