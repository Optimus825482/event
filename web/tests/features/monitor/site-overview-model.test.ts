import { describe, expect, it } from "vitest";
import { calendarBounds, localDayKey, shapeSales, type SaleRow } from "@/features/monitor/site-overview-model";

const row = (o: Partial<SaleRow>): SaleRow => ({
  day: "2026-12-04",
  eventId: "e1",
  name: "Gala",
  startsAt: "2026-12-31T18:00:00.000Z",
  currency: "TRY",
  tickets: 1,
  revenue: "100.00",
  ...o,
});

describe("localDayKey (Asia/Famagusta)", () => {
  it("23:30 UTC satış yerel olarak ertesi güne düşer (kış, UTC+2)", () => {
    expect(localDayKey(new Date("2026-11-30T23:30:00Z"))).toBe("2026-12-01");
  });

  it("yaz saatinde (UTC+3) 21:30 UTC ertesi gündür, 20:59 UTC aynı gündür", () => {
    expect(localDayKey(new Date("2026-07-14T21:30:00Z"))).toBe("2026-07-15");
    expect(localDayKey(new Date("2026-07-14T20:59:00Z"))).toBe("2026-07-14");
  });
});

describe("calendarBounds", () => {
  it("gün ve ay sınırları yerel takvime göre", () => {
    const b = calendarBounds(new Date("2026-12-04T10:00:00Z"));
    expect(b.todayKey).toBe("2026-12-04");
    expect(b.yesterdayKey).toBe("2026-12-03");
    expect(b.monthKey).toBe("2026-12");
    expect(b.previousMonthKey).toBe("2026-11");
    // Kış: yerel 00:00 = 22:00 UTC önceki gün.
    expect(b.monthStart.toISOString()).toBe("2026-11-30T22:00:00.000Z");
    expect(b.previousMonthStart.toISOString()).toBe("2026-10-31T22:00:00.000Z");
    expect(b.tomorrowStart.toISOString()).toBe("2026-12-04T22:00:00.000Z");
  });

  it("UTC'de hâlâ 30 Kasım iken yerelde 1 Aralık: bu ay Aralık, dün 30 Kasım", () => {
    const b = calendarBounds(new Date("2026-11-30T23:30:00Z"));
    expect(b.todayKey).toBe("2026-12-01");
    expect(b.yesterdayKey).toBe("2026-11-30");
    expect(b.monthKey).toBe("2026-12");
    expect(b.previousMonthKey).toBe("2026-11");
  });

  it("Ocak'ta geçen ay önceki yılın Aralık'ı", () => {
    const b = calendarBounds(new Date("2027-01-01T08:00:00Z"));
    expect(b.monthKey).toBe("2027-01");
    expect(b.previousMonthKey).toBe("2026-12");
    expect(b.yesterdayKey).toBe("2026-12-31");
  });

  it("yaz saati ayında ay başı yerel 00:00 = 21:00 UTC", () => {
    const b = calendarBounds(new Date("2026-08-10T12:00:00Z"));
    expect(b.monthStart.toISOString()).toBe("2026-07-31T21:00:00.000Z");
  });
});

describe("shapeSales", () => {
  // Yerelde 1 Aralık 01:30 (UTC 30 Kasım 23:30); bugün 4 Aralık.
  const bounds = calendarBounds(new Date("2026-12-04T10:00:00Z"));
  const lateSaleDay = localDayKey(new Date("2026-11-30T23:30:00Z"));

  it("23:30 UTC satışı Kasım'a değil Aralık'a sayılır", () => {
    const shaped = shapeSales([row({ day: lateSaleDay, tickets: 2, revenue: "300.00" })], bounds);
    expect(shaped.month).toEqual({ tickets: 2, revenue: [{ currency: "TRY", amount: "300.00" }] });
    expect(shaped.previousMonth).toEqual({ tickets: 0, revenue: [] });
  });

  it("bugün, dün, bu ay, geçen ay ve gün serisi; tutarlar kuruş aritmetiğiyle", () => {
    const shaped = shapeSales(
      [
        row({ day: "2026-12-04", tickets: 3, revenue: "0.10" }),
        row({ day: "2026-12-04", eventId: "e2", name: "Konser", tickets: 1, revenue: "0.20" }),
        row({ day: "2026-12-03", tickets: 2, revenue: "50.00" }),
        row({ day: "2026-11-15", tickets: 5, revenue: "500.00" }),
        row({ day: "2026-10-31", tickets: 9, revenue: "900.00" }),
      ],
      bounds,
    );
    expect(shaped.today).toEqual({ tickets: 4, revenue: [{ currency: "TRY", amount: "0.30" }] });
    expect(shaped.yesterday).toEqual({ tickets: 2, revenue: [{ currency: "TRY", amount: "50.00" }] });
    expect(shaped.month).toEqual({ tickets: 6, revenue: [{ currency: "TRY", amount: "50.30" }] });
    expect(shaped.previousMonth).toEqual({ tickets: 5, revenue: [{ currency: "TRY", amount: "500.00" }] });
    expect(shaped.ticketsByDay.get("2026-12-04")).toBe(4);
    expect(shaped.ticketsByDay.get("2026-10-31")).toBe(9);
  });

  it("para birimleri toplanmaz, yan yana döner", () => {
    const shaped = shapeSales(
      [row({ currency: "TRY", revenue: "100.00" }), row({ currency: "EUR", revenue: "10.00" }), row({ currency: "EUR", revenue: "5.50" })],
      bounds,
    );
    expect(shaped.today.revenue).toEqual([
      { currency: "EUR", amount: "15.50" },
      { currency: "TRY", amount: "100.00" },
    ]);
  });

  it("etkinlik listesi: yalnız bu ay satışı olanlar, bu ay en çok satan önce", () => {
    const shaped = shapeSales(
      [
        row({ eventId: "a", name: "Az", day: "2026-12-02", tickets: 1 }),
        row({ eventId: "b", name: "Çok", day: "2026-12-01", tickets: 4 }),
        row({ eventId: "b", name: "Çok", day: "2026-12-04", tickets: 2, revenue: "40.00" }),
        row({ eventId: "c", name: "Geçen ay", day: "2026-11-20", tickets: 10 }),
      ],
      bounds,
    );
    expect(shaped.events.map((e) => e.eventId)).toEqual(["b", "a"]);
    expect(shaped.events[0]!.month.tickets).toBe(6);
    expect(shaped.events[0]!.today).toEqual({ tickets: 2, revenue: [{ currency: "TRY", amount: "40.00" }] });
    expect(shaped.events[1]!.today).toEqual({ tickets: 0, revenue: [] });
  });

  it("satır yoksa gerçek sıfırlar", () => {
    const shaped = shapeSales([], bounds);
    expect(shaped.today).toEqual({ tickets: 0, revenue: [] });
    expect(shaped.month).toEqual({ tickets: 0, revenue: [] });
    expect(shaped.events).toEqual([]);
  });
});
