import { describe, expect, it } from "vitest";
import {
  availabilityLabel,
  availabilitySignal,
  countAvailableTables,
  LOW_TABLE_THRESHOLD,
  saleWindowNote,
} from "@/components/event/availability";
import type { Availability, PlanTablePublic, SaleState } from "@/lib/core/contract";

function table(id: string, overrides: Partial<PlanTablePublic> = {}): PlanTablePublic {
  return {
    id,
    label: id.toUpperCase(),
    x: 0,
    y: 0,
    rotation: 0,
    shape: "round",
    isLoca: false,
    sellable: true,
    category: "standard",
    capacity: 10,
    seats: 10,
    seatNos: [],
    wholeOnly: false,
    ...overrides,
  };
}

function availability(free: Record<string, number>): Availability {
  return { at: "2026-12-01T10:00:00.000Z", tables: Object.entries(free).map(([id, n]) => ({ id, free: n, freeSeats: [] })) };
}

function event(tables: PlanTablePublic[], state: SaleState = "open") {
  return { sale: { state }, plan: { tables } };
}

const many = (count: number) => Array.from({ length: count }, (_, i) => table(`t${i}`));
const allFree = (tables: PlanTablePublic[], free = 10) => availability(Object.fromEntries(tables.map((t) => [t.id, free])));

describe("countAvailableTables", () => {
  it("satışta olmayan, dolu ve durumu bilinmeyen masalar sayılmaz", () => {
    const tables = [table("a"), table("b"), table("c", { sellable: false }), table("d")];
    expect(countAvailableTables(tables, availability({ a: 4, b: 0, c: 10 }))).toBe(1);
  });
  it("bütün satılan masa kısmen doluysa alınamaz", () => {
    const tables = [table("loca", { wholeOnly: true, seats: 8 }), table("tam", { wholeOnly: true, seats: 8 })];
    expect(countAvailableTables(tables, availability({ loca: 5, tam: 8 }))).toBe(1);
  });
});

describe("availabilitySignal", () => {
  it("boş masa kalmadıysa tükendi", () => {
    const tables = many(3);
    const signal = availabilitySignal(event(tables), allFree(tables, 0));
    expect(signal).toEqual({ kind: "sold_out" });
    expect(availabilityLabel(signal)).toBe("Tükendi");
  });

  it("eşikte ve altında kalan masa sayısı gösterilir", () => {
    const tables = many(LOW_TABLE_THRESHOLD);
    const signal = availabilitySignal(event(tables), allFree(tables));
    expect(signal).toEqual({ kind: "low", tables: LOW_TABLE_THRESHOLD });
    expect(availabilityLabel(signal)).toBe("Son 5 masa");
  });

  it("eşiğin üstünde hiçbir şey gösterilmez (yapay aciliyet yok)", () => {
    const tables = many(LOW_TABLE_THRESHOLD + 1);
    expect(availabilitySignal(event(tables), allFree(tables))).toBeNull();
    expect(availabilityLabel(null)).toBeNull();
  });

  it("canlı durum okunamadıysa tahmin yürütülmez", () => {
    expect(availabilitySignal(event(many(2)), null)).toBeNull();
  });

  it.each(["not_started", "ended", "closed"] as const)("satış %s iken gösterge çıkmaz", (state) => {
    const tables = many(2);
    expect(availabilitySignal(event(tables, state), allFree(tables, 0))).toBeNull();
  });

  it("planda satıştaki masa yoksa 'tükendi' denmez", () => {
    const tables = [table("a", { sellable: false })];
    expect(availabilitySignal(event(tables), availability({ a: 0 }))).toBeNull();
    expect(availabilitySignal(event([]), availability({}))).toBeNull();
  });
});

describe("saleWindowNote", () => {
  const opensAt = "2026-12-10T08:00:00.000Z";
  const closesAt = "2026-12-31T16:00:00.000Z";

  it("satış başlamadıysa açılış zamanı Kıbrıs saatiyle yazılır", () => {
    expect(saleWindowNote({ state: "not_started", opensAt, closesAt })).toBe(
      "Bilet satışı 10 Aralık 2026 Perşembe · 10:00 itibarıyla açılır.",
    );
  });
  it("satış açıkken kapanış zamanı yazılır", () => {
    expect(saleWindowNote({ state: "open", opensAt, closesAt })).toBe(
      "Online satış 31 Aralık 2026 Perşembe · 18:00 saatine kadar açıktır.",
    );
  });
  it("sözleşme zamanı vermiyorsa ya da satış bittiyse not yoktur", () => {
    expect(saleWindowNote({ state: "not_started", opensAt: null, closesAt })).toBeNull();
    expect(saleWindowNote({ state: "open", opensAt, closesAt: null })).toBeNull();
    expect(saleWindowNote({ state: "ended", opensAt, closesAt })).toBeNull();
    expect(saleWindowNote({ state: "closed", opensAt, closesAt })).toBeNull();
  });
});
