import { describe, expect, it } from "vitest";
import { countdownLabel, summaryIndicators } from "@/features/monitor/summary";
import { emptyMonitorFixture, liveMonitorFixture, monitorFixture } from "../../helpers/monitor-fixtures";

// Intl bölünmez boşluk üretir; karşılaştırma düz boşlukla yapılır.
const sp = (text: string | null) => text?.replace(/\s/g, " ") ?? null;
const find = (m: ReturnType<typeof monitorFixture>, key: string) => summaryIndicators(m).find((i) => i.key === key);

describe("summaryIndicators", () => {
  it("canlı değilken beş gösterge sırası", () =>
    expect(summaryIndicators(monitorFixture()).map((i) => i.key)).toEqual(["occupancy", "pace", "revenue", "profit", "readiness"]));

  it("canlı modda kapı ve no-show gelir", () =>
    expect(summaryIndicators(liveMonitorFixture()).map((i) => i.key)).toEqual(["occupancy", "noshow", "revenue", "profit", "gate"]));

  it("etiketler", () => {
    expect(summaryIndicators(monitorFixture()).map((i) => i.label)).toEqual(["Doluluk", "Satış hızı", "Gelir", "Tahmini kâr", "Hazırlık"]);
    expect(summaryIndicators(liveMonitorFixture()).map((i) => i.label)).toEqual(["Doluluk", "No-show beklentisi", "Gelir", "Tahmini kâr", "Kapı girişi"]);
  });

  it("doluluk: oran ve hedefe göre fark", () => {
    const i = find(monitorFixture(), "occupancy")!;
    expect(i.value).toBe("%66");
    expect(i.delta).toBe("hedefin 20 üstünde");
    expect(i.progress).toBe(0.66);
    expect(find(monitorFixture({ sales: { curve: { points: [{ day: "2026-12-04", cumulative: 120, target: 150 }] } } }), "occupancy")!.delta).toBe("hedefin 30 altında");
    expect(find(monitorFixture({ sales: { curve: { points: [{ day: "2026-12-04", cumulative: 120, target: 120 }] } } }), "occupancy")!.delta).toBe("hedefte");
  });

  it("doluluk farkı eğri kaynağından: koltuk sayısı değil bilet eğrisi", () => {
    // occupancy.sold (koltuk) eğriyle çelişse bile fark eğrinin kendi cumulative - target değeridir.
    const m = monitorFixture({ occupancy: { sold: 999 }, sales: { curve: { points: [{ day: "2026-12-04", cumulative: 90, target: 100 }] } } });
    expect(find(m, "occupancy")!.delta).toBe("hedefin 10 altında");
  });

  it("zarar kırmızı ton", () => {
    const i = find(monitorFixture({ finance: { revenue: { estimatedNet: "-10.00" } } }), "profit")!;
    expect(i.tone).toBe("bad");
    expect(i.value).toBe("-₺10");
  });

  it("kâr: hedef farkı, hedef 0 ise fark yok", () => {
    expect(sp(find(monitorFixture(), "profit")!.delta)).toBe("hedef ₺200 B");
    expect(find(monitorFixture({ finance: { targetProfit: "0.00" } }), "profit")!.delta).toBeNull();
  });

  it("kâr tonu para karşılaştırmasıdır (kuruş): kayan nokta yanıltmaz", () => {
    // Number ile 9007199254740993 === 9007199254740992 olurdu; kuruş hassasiyeti net < hedef demektir.
    const warn = find(monitorFixture({ finance: { revenue: { estimatedNet: "90071992547409.92" }, targetProfit: "90071992547409.93" } }), "profit")!;
    expect(warn.tone).toBe("warn");
    const good = find(monitorFixture({ finance: { revenue: { estimatedNet: "90071992547409.93" }, targetProfit: "90071992547409.93" } }), "profit")!;
    expect(good.tone).toBe("good");
    expect(find(monitorFixture({ finance: { revenue: { estimatedNet: "-0.01" }, targetProfit: "0.00" } }), "profit")!.tone).toBe("bad");
    expect(find(monitorFixture({ finance: { revenue: { estimatedNet: "-5.00" }, targetProfit: "100.00" } }), "profit")!.tone).toBe("bad");
    expect(find(monitorFixture({ finance: { revenue: { estimatedNet: "5.00" }, targetProfit: "0.00" } }), "profit")!.delta).toBeNull();
    expect(find(monitorFixture({ finance: { revenue: { estimatedNet: "5.00" }, targetProfit: "0.01" } }), "profit")!.delta).not.toBeNull();
  });

  it("veri yoksa tire", () => {
    const i = find(monitorFixture({ sales: { curve: { pace: null } } }), "pace")!;
    expect(i.value).toBe("—");
    expect(i.delta).toBeNull();
    expect(i.progress).toBeNull();
    expect(find(emptyMonitorFixture(), "occupancy")!.value).toBe("—");
  });

  it("satış hızı yüzde ve hedef", () => {
    const i = find(monitorFixture({ sales: { curve: { pace: 0.78 } } }), "pace")!;
    expect(i.value).toBe("%78");
    expect(i.delta).toBe("hedef %100");
    expect(i.tone).toBe("warn");
    expect(find(monitorFixture({ sales: { curve: { pace: 0.5 } } }), "pace")!.tone).toBe("bad");
    expect(find(monitorFixture({ sales: { curve: { pace: 1.2 } } }), "pace")!.progress).toBe(1);
  });

  it("gelir: gerçekleşen ve tahmini", () => {
    const i = find(monitorFixture(), "revenue")!;
    expect(sp(i.value)).toBe("₺340 B");
    expect(sp(i.delta)).toBe("tahmini ₺560 B");
  });

  it("hazırlık: aşama ve eksik nokta", () => {
    const i = find(monitorFixture(), "readiness")!;
    expect(i.value).toBe("4/8 aşama");
    expect(i.delta).toBe("3 nokta eksik");
    expect(find(monitorFixture({ readiness: { staffing: { unassignedPoints: 0 } } }), "readiness")!.delta).toBeNull();
  });

  it("kapı: giren / beklenen ve oran", () => {
    const i = find(liveMonitorFixture(), "gate")!;
    expect(i.value).toBe("78 / 132");
    expect(i.progress).toBe(0.59);
    expect(find(liveMonitorFixture({ gate: { entryRate: null } }), "gate")!.progress).toBeNull();
  });

  it("no-show: geçmiş oran yoksa tire, sıfır değil", () => {
    const withRate = find(liveMonitorFixture(), "noshow")!;
    expect(withRate.value).toBe("~11");
    expect(withRate.delta).toBe("henüz gelmeyen 54");
    const none = find(liveMonitorFixture({ gate: { noShow: { historicalRate: null, projected: null } } }), "noshow")!;
    expect(none.value).toBe("—");
    expect(none.delta).toBe("henüz gelmeyen 54");
  });

  it("boş etkinlik çökmez", () => {
    const list = summaryIndicators(emptyMonitorFixture());
    expect(list).toHaveLength(5);
    expect(list.every((i) => i.value.length > 0)).toBe(true);
  });
});

describe("countdownLabel", () => {
  it("geri sayım", () => {
    const now = new Date("2026-12-04T10:00:00Z");
    expect(countdownLabel("2026-12-31T18:00:00Z", now)).toBe("27 gün kaldı");
    expect(countdownLabel("2026-12-05T18:00:00Z", now)).toBe("Yarın");
    expect(countdownLabel("2026-12-04T21:30:00Z", now)).toBe("Bugün");
    expect(countdownLabel("2026-12-03T18:00:00Z", now)).toBeNull();
  });
  it("gün sınırı Kıbrıs saatidir", () => {
    // 22:30Z = 00:30 ertesi gün (UTC+2): UTC'de bugün, Kıbrıs'ta yarın.
    expect(countdownLabel("2026-12-04T22:30:00Z", new Date("2026-12-04T10:00:00Z"))).toBe("Yarın");
  });
  it("geçersiz tarih", () => expect(countdownLabel("bozuk", new Date())).toBeNull());
});
