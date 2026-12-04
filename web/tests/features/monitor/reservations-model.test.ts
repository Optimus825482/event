import { describe, expect, it } from "vitest";
import {
  buildReservationsModel,
  filterReservations,
  naturalCompare,
  pageSlice,
  reservationsForTable,
  RESERVATION_PAGE_SIZE,
  type RawReservationRow,
  type RawTableRow,
} from "@/features/monitor/reservations-model";

const T = (id: string, label: string, allocation: RawTableRow["allocation"] = "casino", capacity = 8): RawTableRow => ({
  id,
  label,
  capacity,
  saleCategory: "standard",
  allocation,
});
const R = (id: string, tableId: string, status: RawReservationRow["status"], guestCount = 2, over: Partial<RawReservationRow> = {}): RawReservationRow => ({
  id,
  tableId,
  status,
  guestCount,
  guestName: null,
  createdAt: new Date("2027-01-09T10:00:00.000Z"),
  checkedInAt: null,
  ...over,
});

describe("naturalCompare", () => {
  it("sayıyı sayı gibi sıralar", () => {
    expect(["M10", "M2", "M1"].sort(naturalCompare)).toEqual(["M1", "M2", "M10"]);
  });
});

describe("buildReservationsModel", () => {
  it("her durum kendi satırında sayılır; iptal ve gelmedi atılmaz, sıfırlar da vardır", () => {
    const m = buildReservationsModel(
      [T("a", "M1")],
      [R("1", "a", "pending", 2), R("2", "a", "confirmed", 4), R("3", "a", "checked_in", 3), R("4", "a", "cancelled", 5), R("5", "a", "no_show", 6)],
    );
    expect(m.summary.byStatus).toEqual({
      pending: { reservations: 1, guests: 2 },
      confirmed: { reservations: 1, guests: 4 },
      checked_in: { reservations: 1, guests: 3 },
      cancelled: { reservations: 1, guests: 5 },
      no_show: { reservations: 1, guests: 6 },
    });
    expect(m.reservations).toHaveLength(5);
    expect(m.summary.totalGuests).toBe(9); // yalnızca etkin durumlar
  });

  it("boş etkinlik: tüm durumlar sıfır", () => {
    const m = buildReservationsModel([], []);
    expect(m.summary.totalGuests).toBe(0);
    expect(m.summary.byStatus.cancelled).toEqual({ reservations: 0, guests: 0 });
    expect(m.casinoTables).toEqual([]);
    expect(m.reservations).toEqual([]);
  });

  it("casino masaları: yalnızca casino tahsisli, ayrılan = etkin misafir, gelen = giriş yapan", () => {
    const m = buildReservationsModel(
      [T("a", "M2"), T("b", "M1"), T("c", "M3", "online")],
      [R("1", "a", "confirmed", 4), R("2", "a", "checked_in", 2), R("3", "a", "cancelled", 9), R("4", "c", "pending", 1)],
    );
    expect(m.casinoTables.map((t) => t.tableName)).toEqual(["M1", "M2"]);
    const a = m.casinoTables.find((t) => t.tableId === "a")!;
    expect(a).toMatchObject({ capacity: 8, category: "standard", reservedGuests: 6, checkedInGuests: 2 });
    expect(a.byStatus.cancelled).toEqual({ reservations: 1, guests: 9 });
    expect(m.casinoTables.find((t) => t.tableId === "b")!.reservedGuests).toBe(0);
  });

  it("rezervasyonlar masa adına göre doğal sırada; ad yalnızca doluysa; tarihler ISO", () => {
    const m = buildReservationsModel(
      [T("a", "M10"), T("b", "M2")],
      [
        R("1", "a", "pending", 2, { guestName: "  Ayşe  " }),
        R("2", "b", "checked_in", 3, { guestName: "   ", checkedInAt: new Date("2027-01-09T19:30:00.000Z") }),
      ],
    );
    expect(m.reservations.map((r) => r.id)).toEqual(["2", "1"]);
    const [second, first] = m.reservations;
    expect(first).toMatchObject({ tableName: "M10", holderName: "Ayşe", statusLabel: "Bekliyor", createdAt: "2027-01-09T10:00:00.000Z" });
    expect(first).not.toHaveProperty("checkedInAt");
    expect(second).not.toHaveProperty("holderName");
    expect(second).toMatchObject({ statusLabel: "Giriş yaptı", checkedInAt: "2027-01-09T19:30:00.000Z" });
    // kişisel veri alanı sızmaz
    expect(Object.keys(first!).sort()).toEqual(["createdAt", "guestCount", "holderName", "id", "status", "statusLabel", "tableId", "tableName"]);
  });
});

describe("seçiciler", () => {
  const m = buildReservationsModel([T("a", "M1"), T("b", "M2")], [R("1", "a", "pending"), R("2", "b", "cancelled"), R("3", "a", "no_show")]);
  it("filterReservations: null hepsi, durum yalnızca o durum", () => {
    expect(filterReservations(m.reservations, null)).toHaveLength(3);
    expect(filterReservations(m.reservations, "cancelled").map((r) => r.id)).toEqual(["2"]);
  });
  it("reservationsForTable", () => {
    expect(reservationsForTable(m.reservations, "a").map((r) => r.id).sort()).toEqual(["1", "3"]);
    expect(reservationsForTable(m.reservations, "zzz")).toEqual([]);
  });
  it("pageSlice: adım başına 50, kalan sayısı", () => {
    const list = Array.from({ length: 120 }, (_, i) => i);
    expect(RESERVATION_PAGE_SIZE).toBe(50);
    expect(pageSlice(list, 1)).toEqual({ items: list.slice(0, 50), remaining: 70 });
    expect(pageSlice(list, 3)).toEqual({ items: list, remaining: 0 });
    expect(pageSlice([], 1)).toEqual({ items: [], remaining: 0 });
  });
});
