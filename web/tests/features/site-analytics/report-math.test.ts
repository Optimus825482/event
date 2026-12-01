import { describe, expect, it } from "vitest";
import { csvCell, toCsv } from "@/features/site-analytics/csv";
import {
  buildDaysOutCurve,
  buildHeatGrid,
  funnelSteps,
  gridBucket,
  HEAT_COLORS,
  HEAT_LEVELS,
  HEAT_NEUTRAL,
  heatColor,
  heatLevel,
  heatTextColor,
  percentChange,
  ratio,
  tableHeatValue,
  tableSaleState,
} from "@/features/site-analytics/report-math";
import { exportHref, insightsHref, parseInsightsState } from "@/features/site-analytics/view-params";

describe("rapor hesapları", () => {
  it("percentChange: artış, azalış, değişim yok ve tanımsız", () => {
    expect(percentChange(150, 100)).toBe(0.5);
    expect(percentChange(50, 100)).toBe(-0.5);
    expect(percentChange(0, 100)).toBe(-1);
    expect(percentChange(0, 0)).toBe(0);
    expect(percentChange(5, 0)).toBeNull();
  });

  it("ratio: 0..1 aralığına kırpılır, payda sıfırsa null", () => {
    expect(ratio(1, 4)).toBe(0.25);
    expect(ratio(9, 4)).toBe(1);
    expect(ratio(0, 4)).toBe(0);
    expect(ratio(3, 0)).toBeNull();
  });

  it("funnelSteps: ardışık adımlar arası geçiş ve kayıp", () => {
    expect(funnelSteps([200, 100, 25, 0, 0])).toEqual([
      { count: 200, fromPrevious: null, dropOff: null },
      { count: 100, fromPrevious: 0.5, dropOff: 0.5 },
      { count: 25, fromPrevious: 0.25, dropOff: 0.75 },
      { count: 0, fromPrevious: 0, dropOff: 1 },
      { count: 0, fromPrevious: null, dropOff: null },
    ]);
    // Sonraki adım öncekinden büyükse (adımlar bağımsız sayılır) kayıp eksiye düşmez.
    expect(funnelSteps([2, 5])[1]).toEqual({ count: 5, fromPrevious: 1, dropOff: 0 });
  });

  it("gridBucket: binde konumu 20 hücreye böler, sınırlar içeride kalır", () => {
    expect(gridBucket(0)).toBe(0);
    expect(gridBucket(49)).toBe(0);
    expect(gridBucket(50)).toBe(1);
    expect(gridBucket(999)).toBe(19);
    expect(gridBucket(1000)).toBe(19);
    expect(gridBucket(-5)).toBe(0);
    expect(gridBucket(4000)).toBe(19);
    expect(gridBucket(500, 4)).toBe(2);
  });

  it("buildHeatGrid: seyrek hücreleri ızgaraya açar, sınır dışını atar", () => {
    const grid = buildHeatGrid(
      [
        { x: 0, y: 0, count: 3 },
        { x: 2, y: 1, count: 5 },
        { x: 9, y: 9, count: 4 },
        { x: 1, y: 3, count: 0 },
      ],
      3,
    );
    expect(grid).toEqual({
      size: 3,
      total: 8,
      max: 5,
      rows: [
        [3, 0, 0],
        [0, 0, 5],
        [0, 0, 0],
      ],
    });
  });

  it("renk ölçeği: sıfır nötr, pozitif değer en az 1. basamak, azami değer son basamak", () => {
    expect(heatLevel(0, 10)).toBe(0);
    expect(heatLevel(null, 10)).toBe(0);
    expect(heatLevel(3, 0)).toBe(0);
    expect(heatLevel(0.01, 10)).toBe(1);
    expect(heatLevel(2, 10)).toBe(1);
    expect(heatLevel(2.1, 10)).toBe(2);
    expect(heatLevel(10, 10)).toBe(HEAT_LEVELS);
    expect(heatLevel(50, 10)).toBe(HEAT_LEVELS);
    expect(heatColor(0)).toBe(HEAT_NEUTRAL);
    expect(heatColor(1)).toBe(HEAT_COLORS[0]);
    expect(heatColor(HEAT_LEVELS)).toBe(HEAT_COLORS.at(-1));
    expect(heatColor(99)).toBe(HEAT_COLORS.at(-1));
    expect(heatTextColor(1)).not.toBe(heatTextColor(HEAT_LEVELS));
  });

  it("renk ölçeği tek yönlüdür: her basamak bir öncekinden daha parlaktır", () => {
    const luminance = (hex: string) => {
      const [r, g, b] = [1, 3, 5].map((i) => {
        const c = parseInt(hex.slice(i, i + 2), 16) / 255;
        return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
      }) as [number, number, number];
      return 0.2126 * r + 0.7152 * g + 0.0722 * b;
    };
    const values = HEAT_COLORS.map(luminance);
    for (let i = 1; i < values.length; i += 1) expect(values[i]!).toBeGreaterThan(values[i - 1]!);
    // Üzerindeki etiket her basamakta okunur (en az 4.5:1).
    HEAT_COLORS.forEach((color, index) => {
      const a = luminance(color);
      const b = luminance(heatTextColor(index + 1));
      expect((Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05)).toBeGreaterThanOrEqual(4.5);
    });
  });

  it("buildDaysOutCurve: en uzak günden etkinlik gününe birikimli; boş günler değeri taşır, etkinlik sonrası atılır", () => {
    expect(
      buildDaysOutCurve([
        { daysOut: 0, viewers: 2, purchases: 1 },
        { daysOut: 3, viewers: 4, purchases: 0 },
        { daysOut: 1, viewers: 1, purchases: 2 },
        { daysOut: -1, viewers: 9, purchases: 9 },
      ]),
    ).toEqual([
      { daysOut: 3, viewers: 4, purchases: 0 },
      { daysOut: 2, viewers: 4, purchases: 0 },
      { daysOut: 1, viewers: 5, purchases: 2 },
      { daysOut: 0, viewers: 7, purchases: 3 },
    ]);
    expect(buildDaysOutCurve([])).toEqual([]);
  });

  it("tableSaleState: rezervasyon, tam/kısmi satış, satışta ve kapalı", () => {
    const base = { allocation: "online", sellableSeats: 8, soldSeats: 0, hasActiveReservation: false };
    expect(tableSaleState(base)).toBe("available");
    expect(tableSaleState({ ...base, soldSeats: 3 })).toBe("partial");
    expect(tableSaleState({ ...base, soldSeats: 8 })).toBe("sold");
    expect(tableSaleState({ ...base, allocation: "casino", hasActiveReservation: true })).toBe("reserved");
    expect(tableSaleState({ ...base, allocation: "casino" })).toBe("unavailable");
    expect(tableSaleState({ ...base, allocation: "pending" })).toBe("unavailable");
  });

  it("tableHeatValue: ölçüte göre değer", () => {
    const open = { uniqueViewers: 10, selects: 4, soldSeats: 0, saleState: "available" as const };
    const sold = { uniqueViewers: 4, selects: 6, soldSeats: 8, saleState: "sold" as const };
    expect(tableHeatValue(open, "ilgi")).toBe(10);
    expect(tableHeatValue(open, "secim")).toBe(4);
    expect(tableHeatValue(open, "satilmayan")).toBe(10);
    expect(tableHeatValue(sold, "satilmayan")).toBe(0);
    expect(tableHeatValue({ ...sold, saleState: "partial" }, "satilmayan")).toBe(4);
    expect(tableHeatValue(open, "donusum")).toBe(0);
    expect(tableHeatValue(sold, "donusum")).toBe(1);
    expect(tableHeatValue({ ...sold, uniqueViewers: 16 }, "donusum")).toBe(0.5);
    expect(tableHeatValue({ ...open, uniqueViewers: 0 }, "donusum")).toBeNull();
  });
});

describe("CSV yazıcı", () => {
  it("formülle başlayan metni etkisizleştirir, sayıları olduğu gibi yazar", () => {
    expect(csvCell("=HYPERLINK(\"http://x\")")).toBe("\"'=HYPERLINK(\"\"http://x\"\")\"");
    expect(csvCell("+90555")).toBe("'+90555");
    expect(csvCell("-cmd")).toBe("'-cmd");
    expect(csvCell("@sum")).toBe("'@sum");
    expect(csvCell("\tgizli")).toBe("'\tgizli");
    expect(csvCell(-12.5)).toBe("-12.5");
    expect(csvCell(0)).toBe("0");
    expect(csvCell(null)).toBe("");
    expect(csvCell(Number.NaN)).toBe("");
    expect(csvCell("/etkinlik/:id")).toBe("/etkinlik/:id");
  });

  it("ayırıcı, tırnak ve satır sonu içeren hücreyi tırnaklar; BOM ve CRLF kullanır", () => {
    expect(csvCell("a;b")).toBe('"a;b"');
    expect(csvCell('5" ekran')).toBe('"5"" ekran"');
    expect(csvCell("iki\nsatır")).toBe('"iki\nsatır"');
    expect(toCsv(["Ad", "Sayı"], [["Şule", 3], ["=1+1", null]])).toBe("﻿Ad;Sayı\r\nŞule;3\r\n'=1+1;\r\n");
  });
});

describe("görünüm durumu (adres çubuğu)", () => {
  it("geçersiz her değer varsayılana döner", () => {
    expect(parseInsightsState({ gun: "12", sekme: "yok", etkinlik: "abc", sayfa: "etkinlik", bolge: "Hero!", olcut: "x", cihaz: "tv" })).toEqual({
      tab: "genel",
      days: 7,
      eventId: null,
      compareId: null,
      path: null,
      zone: null,
      metric: "ilgi",
      device: null,
    });
  });

  it("geçerli durum bağlantıya yazılır ve geri okunur; sekmeye ait olmayan alanlar taşınmaz", () => {
    const id = "0b7e4c1a-1111-4222-8333-444455556666";
    const salon = parseInsightsState(new URLSearchParams({ sekme: "salon", gun: "90", etkinlik: id.toUpperCase(), olcut: "donusum" }));
    expect(salon).toMatchObject({ tab: "salon", days: 90, eventId: id, metric: "donusum" });
    expect(insightsHref(salon)).toBe(`/sales-site/insights?sekme=salon&gun=90&etkinlik=${id}&olcut=donusum`);
    expect(insightsHref(salon, { tab: "genel" })).toBe("/sales-site/insights?gun=90");
    expect(insightsHref(salon, { tab: "genel", days: 7 })).toBe("/sales-site/insights");

    const pages = parseInsightsState({ sekme: "sayfalar", sayfa: "/etkinlik/:id", bolge: "plan-cta", cihaz: "mobile" });
    expect(pages).toMatchObject({ path: "/etkinlik/:id", zone: "plan-cta", device: "mobile" });
    expect(parseInsightsState(new URL(insightsHref(pages), "http://x").searchParams)).toEqual(pages);
    // Bölge, sayfa seçilmeden anlamsızdır.
    expect(parseInsightsState({ sekme: "sayfalar", bolge: "hero" }).zone).toBeNull();
    expect(exportHref(pages, "bolgeler")).toBe("/sales-site/insights/export?gorunum=bolgeler&gun=7&sayfa=%2Fetkinlik%2F%3Aid");
    expect(exportHref(salon, "masalar")).toBe(`/sales-site/insights/export?gorunum=masalar&gun=90&etkinlik=${id}`);
  });
});
