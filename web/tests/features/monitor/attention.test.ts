import { describe, expect, it } from "vitest";
import { ATTENTION_THRESHOLDS, evaluateAttention, type AttentionInput } from "@/features/monitor/attention";

const base = (o: Partial<AttentionInput> = {}): AttentionInput => ({
  now: new Date("2026-12-04T10:00:00Z"), startsAt: new Date("2026-12-31T18:00:00Z"), status: "published",
  stage: "on_sale", stageChangedAt: new Date("2026-12-01T10:00:00Z"), salesPace: 1, estimatedNet: "0.00",
  targetProfit: "0.00", expenseByCategory: [], unassignedPoints: 0, entry: { arrived: 0, expected: 0 }, ...o });
const codes = (o: Partial<AttentionInput>) => evaluateAttention(base(o)).map((i) => `${i.level}:${i.code}`);
const line = (estimated: string, actual: string, variance: string | null, category: "staff" | "production" = "staff") =>
  ({ category, estimated, actual, variance, share: 10 }) as const;
const at = (iso: string) => new Date(iso);
const DAY = 86_400_000;
const NOW = at("2026-12-04T10:00:00Z");

describe("attention", () => {
  it("boş etkinlik → yolunda", () => expect(evaluateAttention(base())).toEqual([]));

  it("eşikler tek nesnede ve sahibin değiştireceği sayılar", () => {
    expect(ATTENTION_THRESHOLDS).toEqual({
      salesPaceWarning: 0.85, salesPaceCritical: 0.7, onSaleDeadlineDays: 14, stageStallDays: 7,
      expenseOverrunRatio: 0.1, unassignedPointsDays: 3, liveEntryCheckMinutes: 60, liveEntryRateWarning: 0.5,
    });
  });

  describe("sales_pace", () => {
    it.each([
      [0.86, []], [0.85, []], [0.849, ["warning:sales_pace"]],
      [0.71, ["warning:sales_pace"]], [0.7, ["warning:sales_pace"]], [0.69, ["critical:sales_pace"]],
    ] as const)("satış hızı %s", (pace, expected) => expect(codes({ salesPace: pace })).toEqual(expected));
    it("satış hızı mesajı", () => expect(evaluateAttention(base({ salesPace: 0.78 }))[0]?.message).toBe("Satış hızı hedefin %78'i"));
    it("sekme finans", () => expect(evaluateAttention(base({ salesPace: 0.5 }))[0]?.tab).toBe("finans"));
    it("hız null ise üretilmez", () => expect(codes({ salesPace: null })).toEqual([]));
    it("satışta değilse üretilmez", () => expect(codes({ stage: "priced", salesPace: 0.1 })).toEqual([]));
  });

  describe("on_sale_late", () => {
    const late = (days: number, extra: Partial<AttentionInput> = {}) => codes({
      stage: "priced", stageChangedAt: at("2026-12-03T10:00:00Z"), startsAt: new Date(NOW.getTime() + days * DAY), ...extra });
    it("13 gün kala → kritik", () => expect(late(13)).toEqual(["critical:on_sale_late"]));
    it("tam 14 gün kala → yok", () => expect(late(14)).toEqual([]));
    it("15 gün kala → yok", () => expect(late(15)).toEqual([]));
    it("brief örneği", () =>
      expect(codes({ stage: "priced", startsAt: at("2026-12-15T18:00:00Z"), stageChangedAt: at("2026-12-03T10:00:00Z") })).toEqual(["critical:on_sale_late"]));
    it("mesaj ve sekme", () => {
      const [item] = evaluateAttention(base({ stage: "priced", stageChangedAt: at("2026-12-03T10:00:00Z"), startsAt: new Date(NOW.getTime() + 5 * DAY) }));
      expect(item).toMatchObject({ tab: "asamalar", level: "critical", message: "Etkinliğe 5 gün kaldı, satış açılmadı" });
    });
    it("status active ise üretilmez", () => expect(late(5, { status: "active" })).toEqual([]));
    it("satışta olan aşamada üretilmez", () => expect(late(5, { stage: "on_sale" })).toEqual([]));
  });

  describe("stage_stalled", () => {
    const stalled = (ms: number, extra: Partial<AttentionInput> = {}) =>
      codes({ stage: "layout_ready", stageChangedAt: new Date(NOW.getTime() - ms), ...extra });
    it("7 günün 1 sn altı → yok", () => expect(stalled(7 * DAY - 1000)).toEqual([]));
    it("tam 7 gün → yok", () => expect(stalled(7 * DAY)).toEqual([]));
    it("7 günü 1 sn aşınca → uyarı", () => expect(stalled(7 * DAY + 1000)).toEqual(["warning:stage_stalled"]));
    it("brief örneği", () =>
      expect(codes({ stage: "layout_ready", stageChangedAt: at("2026-11-26T09:00:00Z") })).toEqual(["warning:stage_stalled"]));
    it("mesaj ve sekme", () => {
      const [item] = evaluateAttention(base({ stage: "layout_ready", stageChangedAt: new Date(NOW.getTime() - 9 * DAY - 3600_000) }));
      expect(item).toMatchObject({ tab: "asamalar", level: "warning", message: '"Yerleşim hazır" aşamasında 9 gündür bekleniyor' });
    });
    it("stageChangedAt null ise atlanır ve hata vermez", () => {
      expect(() => evaluateAttention(base({ stage: "layout_ready", stageChangedAt: null }))).not.toThrow();
      expect(codes({ stage: "layout_ready", stageChangedAt: null })).toEqual([]);
    });
    it("satışta ve sonrasında üretilmez", () => {
      expect(stalled(30 * DAY, { stage: "on_sale" })).toEqual([]);
      expect(stalled(30 * DAY, { stage: "sales_closed" })).toEqual([]);
    });
  });

  describe("loss / profit_below_target", () => {
    it("zarar kritik, hedef altı bastırılır", () => expect(codes({ estimatedNet: "-1.00", targetProfit: "100.00" })).toEqual(["critical:loss"]));
    it("zarar mesajı", () => expect(evaluateAttention(base({ estimatedNet: "-0.01" }))[0]).toEqual({ code: "loss", level: "critical", message: "Tahmini zarar", tab: "finans" }));
    it("net tam 0 → zarar yok", () => expect(codes({ estimatedNet: "0.00" })).toEqual([]));
    it("hedef altı", () => expect(codes({ estimatedNet: "50.00", targetProfit: "100.00" })).toEqual(["warning:profit_below_target"]));
    it("hedef altı: 1 kuruş altı", () => expect(codes({ estimatedNet: "99.99", targetProfit: "100.00" })).toEqual(["warning:profit_below_target"]));
    it("net tam hedefte → yok", () => expect(codes({ estimatedNet: "100.00", targetProfit: "100.00" })).toEqual([]));
    it("net hedefin üstünde → yok", () => expect(codes({ estimatedNet: "100.01", targetProfit: "100.00" })).toEqual([]));
    it("hedef 0 ise hedef altı yok", () => expect(codes({ estimatedNet: "0.00", targetProfit: "0.00" })).toEqual([]));
    it("hedef mesajı ve sekmesi", () => {
      const [item] = evaluateAttention(base({ estimatedNet: "5.00", targetProfit: "100.00" }));
      expect(item).toEqual({ code: "profit_below_target", level: "warning", message: "Tahmini kâr hedefin altında", tab: "finans" });
    });
  });

  describe("expense_overrun", () => {
    it("%10'dan fazla aşmış", () => expect(codes({ expenseByCategory: [
      line("100.00", "110.01", "10.01"), line("100.00", "110.00", "10.00", "production")] })).toEqual(["warning:expense_overrun"]));
    it("10.00 üstü 1 kuruş → var, tam eşik → yok, 1 kuruş altı → yok", () => {
      expect(codes({ expenseByCategory: [line("100.00", "109.99", "9.99")] })).toEqual([]);
      expect(codes({ expenseByCategory: [line("100.00", "110.00", "10.00")] })).toEqual([]);
      expect(codes({ expenseByCategory: [line("100.00", "110.01", "10.01")] })).toEqual(["warning:expense_overrun"]);
    });
    it("mesaj kategori etiketi ve yüzde ile", () => {
      const [item] = evaluateAttention(base({ expenseByCategory: [line("200.00", "250.00", "50.00")] }));
      expect(item).toMatchObject({ tab: "finans", level: "warning", message: "Personel tahmini %25 aştı" });
    });
    it("kategori başına bir kalem, girdi sırasıyla", () => {
      const items = evaluateAttention(base({ expenseByCategory: [
        line("100.00", "200.00", "100.00", "production"), line("100.00", "300.00", "200.00", "staff")] }));
      expect(items.map((i) => i.message)).toEqual(["Prodüksiyon tahmini %100 aştı", "Personel tahmini %200 aştı"]);
    });
    it("variance null → atlanır", () => expect(codes({ expenseByCategory: [line("100.00", "0.00", null)] })).toEqual([]));
    it("tahmin 0 → atlanır, sıfıra bölme yok", () => expect(codes({ expenseByCategory: [line("0.00", "50.00", "50.00")] })).toEqual([]));
  });

  describe("unassigned_points", () => {
    const un = (days: number, n = 2) => codes({ startsAt: new Date(NOW.getTime() + days * DAY), unassignedPoints: n });
    it("3 günden az kala atanmamış nokta", () =>
      expect(codes({ startsAt: at("2026-12-06T18:00:00Z"), unassignedPoints: 2 })).toEqual(["warning:unassigned_points"]));
    it("sınır: az altı / tam / üstü", () => {
      expect(un(3 - 1 / 1440)).toEqual(["warning:unassigned_points"]);
      expect(un(3)).toEqual([]);
      expect(un(3 + 1 / 1440)).toEqual([]);
    });
    it("başlangıç şimdi → var; geçmiş → yok", () => {
      expect(un(0)).toEqual(["warning:unassigned_points"]);
      expect(un(-1 / 1440)).toEqual([]);
    });
    it("atanmamış 0 → yok", () => expect(un(1, 0)).toEqual([]));
    it("mesaj ve sekme", () => {
      const [item] = evaluateAttention(base({ startsAt: new Date(NOW.getTime() + DAY), unassignedPoints: 4 }));
      expect(item).toEqual({ code: "unassigned_points", level: "warning", message: "4 görev noktasına personel atanmadı", tab: "asamalar" });
    });
  });

  describe("low_entry_rate", () => {
    const live = (minutesSinceStart: number, arrived: number, expected = 100, extra: Partial<AttentionInput> = {}) => codes({
      status: "active", salesPace: null, startsAt: new Date(NOW.getTime() - minutesSinceStart * 60_000), entry: { arrived, expected }, ...extra });
    it("canlı: 60 dk sonra giriş %50 altında", () => expect(codes({ status: "active", salesPace: null,
      startsAt: at("2026-12-04T08:59:00Z"), entry: { arrived: 49, expected: 100 } })).toEqual(["warning:low_entry_rate"]));
    it("süre sınırı: 59 dk → yok, tam 60 dk → var", () => {
      expect(live(59, 10)).toEqual([]);
      expect(live(60, 10)).toEqual(["warning:low_entry_rate"]);
      expect(live(61, 10)).toEqual(["warning:low_entry_rate"]);
    });
    it("oran sınırı: %49 var, %50 yok, %51 yok", () => {
      expect(live(90, 49)).toEqual(["warning:low_entry_rate"]);
      expect(live(90, 50)).toEqual([]);
      expect(live(90, 51)).toEqual([]);
    });
    it("beklenen 0 → atlanır", () => expect(live(90, 0, 0)).toEqual([]));
    it("status active değilse üretilmez", () => expect(live(90, 10, 100, { status: "published" })).toEqual([]));
    it("mesaj ve sekme", () => {
      const [item] = evaluateAttention(base({ status: "active", salesPace: null, startsAt: new Date(NOW.getTime() - 90 * 60_000), entry: { arrived: 37, expected: 100 } }));
      expect(item).toEqual({ code: "low_entry_rate", level: "warning", message: "Giriş oranı %37", tab: "ozet" });
    });
  });

  describe("durum ve sıralama", () => {
    it.each(["completed", "cancelled"] as const)("%s → []", (status) =>
      expect(codes({ status, salesPace: 0.1, estimatedNet: "-5.00" })).toEqual([]));
    it("kritik önce", () => expect(codes({ salesPace: 0.8, estimatedNet: "-1.00" })).toEqual(["critical:loss", "warning:sales_pace"]));
    it("her düzeyde kural sırası sabit", () => expect(codes({
      stage: "priced", stageChangedAt: at("2026-11-01T10:00:00Z"), startsAt: new Date(NOW.getTime() + 2 * DAY),
      estimatedNet: "-1.00", unassignedPoints: 3, expenseByCategory: [line("100.00", "200.00", "100.00")],
    })).toEqual([
      "critical:on_sale_late", "critical:loss",
      "warning:stage_stalled", "warning:expense_overrun", "warning:unassigned_points",
    ]));
    it("sonuç JSON güvenli ve deterministik", () => {
      const input = base({ salesPace: 0.5, estimatedNet: "-1.00" });
      const a = evaluateAttention(input);
      expect(evaluateAttention(input)).toEqual(a);
      expect(JSON.parse(JSON.stringify(a))).toEqual(a);
    });
    it("özel eşikler kullanılır", () => {
      const items = evaluateAttention(base({ salesPace: 0.9 }), { ...ATTENTION_THRESHOLDS, salesPaceWarning: 0.95 });
      expect(items.map((i) => i.code)).toEqual(["sales_pace"]);
    });
  });
});
