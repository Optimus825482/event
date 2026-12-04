import { describe, expect, it } from "vitest";
import { bucketGateEntries, entryRate, GATE_BUCKET_MINUTES } from "@/features/monitor/gate-flow";

describe("gate flow", () => {
  it("15 dk dilimleri, boş dilimler dahil, pencere dışı atılır", () =>
    expect(bucketGateEntries(
      [{ at: "2026-12-31T18:01:00Z", people: 1 }, { at: "2026-12-31T18:14:00Z", people: 2 },
       { at: "2026-12-31T18:16:00Z", people: 1 }, { at: "2026-12-31T19:40:00Z", people: 5 }],
      new Date("2026-12-31T18:00:00Z"), new Date("2026-12-31T18:45:00Z"))).toEqual([
      { start: "2026-12-31T18:00:00.000Z", people: 3 },
      { start: "2026-12-31T18:15:00.000Z", people: 1 },
      { start: "2026-12-31T18:30:00.000Z", people: 0 }]));
  it("sabit 15 dk", () => expect(GATE_BUCKET_MINUTES).toBe(15));
  it("hizasız başlangıç dilim sınırına çekilir, pencere öncesi giriş sayılmaz", () => {
    const r = bucketGateEntries(
      [{ at: "2026-12-31T18:05:00Z", people: 4 }, { at: "2026-12-31T18:20:00Z", people: 2 }],
      new Date("2026-12-31T18:10:00Z"), new Date("2026-12-31T18:40:00Z"));
    expect(r).toEqual([
      { start: "2026-12-31T18:00:00.000Z", people: 0 },
      { start: "2026-12-31T18:15:00.000Z", people: 2 },
      { start: "2026-12-31T18:30:00.000Z", people: 0 }]);
  });
  it("boş giriş, ters ya da boş pencere", () => {
    expect(bucketGateEntries([], new Date("2026-12-31T18:00:00Z"), new Date("2026-12-31T18:15:00Z")))
      .toEqual([{ start: "2026-12-31T18:00:00.000Z", people: 0 }]);
    expect(bucketGateEntries([{ at: "2026-12-31T18:01:00Z", people: 1 }], new Date("2026-12-31T19:00:00Z"), new Date("2026-12-31T18:00:00Z"))).toEqual([]);
    expect(bucketGateEntries([], new Date("2026-12-31T18:00:00Z"), new Date("2026-12-31T18:00:00Z"))).toEqual([]);
  });
  it("geçersiz zaman damgası atlanır", () => {
    const r = bucketGateEntries([{ at: "nope", people: 9 }], new Date("2026-12-31T18:00:00Z"), new Date("2026-12-31T18:15:00Z"));
    expect(r).toEqual([{ start: "2026-12-31T18:00:00.000Z", people: 0 }]);
  });
  it("beklenen 0 → oran null", () => expect(entryRate({ arrived: 0, expected: 0 })).toBeNull());
  it("oran 0..1 aralığında", () => {
    expect(entryRate({ arrived: 30, expected: 120 })).toBeCloseTo(0.25);
    expect(entryRate({ arrived: 150, expected: 100 })).toBe(1);
    expect(entryRate({ arrived: 0, expected: 100 })).toBe(0);
  });
});
