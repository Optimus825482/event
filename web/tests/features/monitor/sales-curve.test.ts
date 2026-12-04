import { describe, expect, it } from "vitest";
import { buildSalesCurve, resolveSaleOpenedAt } from "@/features/monitor/sales-curve";

const d = (iso: string) => new Date(iso);
const base = { eventStartsAt: d("2026-12-11T18:00:00Z"), sellableSeats: 100 };

describe("sales curve", () => {
  it("açılış günü Asia/Famagusta'ya göre", () => {
    const c = buildSalesCurve({ ...base, daily: [], openedAt: d("2026-11-30T22:30:00Z"), now: d("2026-12-01T10:00:00Z") });
    expect(c.openedDay).toBe("2026-12-01");
    expect(c.eventDay).toBe("2026-12-11");
  });
  it("doğrusal hedef ve hız", () => {
    const c = buildSalesCurve({
      ...base,
      daily: [{ day: "2026-12-02", tickets: 10, revenue: "1000.00" }, { day: "2026-12-05", tickets: 20, revenue: "2000.00" }],
      openedAt: d("2026-12-01T08:00:00Z"), now: d("2026-12-06T10:00:00Z"),
    });
    expect(c.points).toHaveLength(6);
    expect(c.points[0]).toEqual({ day: "2026-12-01", cumulative: 0, target: 0 });
    expect(c.points[1]).toEqual({ day: "2026-12-02", cumulative: 10, target: 10 });
    expect(c.points[5]).toEqual({ day: "2026-12-06", cumulative: 30, target: 50 });
    expect(c.pace).toBeCloseTo(0.6);
  });
  it("satılabilir koltuk yok → hız null", () => {
    const c = buildSalesCurve({ ...base, sellableSeats: 0, daily: [], openedAt: d("2026-12-01T08:00:00Z"), now: d("2026-12-06T10:00:00Z") });
    expect(c.pace).toBeNull();
    expect(c.points.every((p) => p.target === 0)).toBe(true);
  });
  it("açılıştan önce nokta yok", () => {
    const c = buildSalesCurve({ ...base, sellableSeats: 10, daily: [], openedAt: d("2026-12-10T08:00:00Z"), now: d("2026-12-06T10:00:00Z") });
    expect(c.points).toEqual([]);
    expect(c.pace).toBeNull();
  });
  it("etkinlik geçmişte: eğri etkinlik gününde biter, hedef tam koltuk", () => {
    const c = buildSalesCurve({
      ...base, sellableSeats: 50,
      daily: [{ day: "2026-12-10", tickets: 40, revenue: "1.00" }],
      openedAt: d("2026-12-09T08:00:00Z"), now: d("2026-12-20T10:00:00Z"),
    });
    expect(c.points.map((p) => p.day)).toEqual(["2026-12-09", "2026-12-10", "2026-12-11"]);
    expect(c.points[2]).toEqual({ day: "2026-12-11", cumulative: 40, target: 50 });
    expect(c.pace).toBeCloseTo(0.8);
  });
  it("açılış etkinlik gününden sonra: her gün tam koltuk hedefi", () => {
    const c = buildSalesCurve({ ...base, sellableSeats: 20, daily: [], openedAt: d("2026-12-12T08:00:00Z"), now: d("2026-12-13T10:00:00Z") });
    expect(c.points).toEqual([]);
    const same = buildSalesCurve({ ...base, sellableSeats: 20, daily: [], openedAt: d("2026-12-11T08:00:00Z"), now: d("2026-12-11T10:00:00Z") });
    expect(same.points).toEqual([{ day: "2026-12-11", cumulative: 0, target: 20 }]);
    expect(same.pace).toBe(0);
  });
  it("sonuç JSON güvenli", () => {
    const c = buildSalesCurve({ ...base, daily: [], openedAt: d("2026-12-01T08:00:00Z"), now: d("2026-12-03T10:00:00Z") });
    expect(JSON.parse(JSON.stringify(c))).toEqual(c);
  });
  it("açılış önceliği: on_sale > ilk ödeme > oluşturma", () => {
    const createdAt = d("2026-11-01T00:00:00Z"), firstPaidAt = d("2026-11-10T00:00:00Z"), onSaleAt = d("2026-11-05T00:00:00Z");
    expect(resolveSaleOpenedAt({ onSaleAt, firstPaidAt, createdAt })).toBe(onSaleAt);
    expect(resolveSaleOpenedAt({ onSaleAt: null, firstPaidAt, createdAt })).toBe(firstPaidAt);
    expect(resolveSaleOpenedAt({ onSaleAt: null, firstPaidAt: null, createdAt })).toBe(createdAt);
  });
});
