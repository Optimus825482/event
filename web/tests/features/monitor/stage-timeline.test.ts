import { describe, expect, it } from "vitest";
import { buildStageTimeline, departmentRows } from "@/features/monitor/stage-timeline";

const at = (s: string) => new Date(s);
const DAY = 24 * 60;
type Input = Parameters<typeof buildStageTimeline>[0];
const base = (over: Partial<Input> = {}): Input => ({
  createdAt: at("2026-11-01T00:00:00Z"),
  now: at("2026-11-10T00:00:00Z"),
  stage: "defined",
  status: "draft",
  stageChangedAt: null,
  planningTransitions: [],
  statusTransitions: [],
  ...over,
});

describe("buildStageTimeline: planlama ekseni", () => {
  it("bilinen geçişlerle süreler", () => {
    const t = buildStageTimeline(
      base({
        stage: "staffing_ready",
        stageChangedAt: at("2026-11-05T00:00:00Z"),
        planningTransitions: [
          { from: "defined", to: "layout_ready", at: at("2026-11-03T00:00:00Z"), actorName: "Ayşe" },
          { from: "layout_ready", to: "staffing_ready", at: at("2026-11-05T00:00:00Z") },
        ],
      }),
    );
    expect(t.planning.map((s) => s.state)).toEqual(["done", "done", "current", "pending", "pending", "pending", "pending", "pending"]);
    expect(t.planning[0]).toMatchObject({ enteredAt: "2026-11-01T00:00:00.000Z", durationMinutes: 2 * DAY, department: null, label: "Tanımlandı" });
    expect(t.planning[1]).toMatchObject({ durationMinutes: 2 * DAY, actorName: "Ayşe", department: "fnb" });
    expect(t.planning[2]).toMatchObject({ department: "fnb", durationMinutes: 5 * DAY, leftAt: null });
    expect(t.planning[3]).toMatchObject({ enteredAt: null, durationMinutes: null });
  });

  it("geçmişi olmayan etkinlik: yalnızca son geçiş zamanı, süre uydurulmaz", () => {
    const t = buildStageTimeline(base({ stage: "priced", status: "published", stageChangedAt: at("2026-11-08T00:00:00Z") }));
    expect(t.planning[1]).toMatchObject({ state: "done", enteredAt: null, durationMinutes: null });
    expect(t.planning[0]).toMatchObject({ state: "done", enteredAt: "2026-11-01T00:00:00.000Z", durationMinutes: null });
    expect(t.planning[5]).toMatchObject({ state: "current", enteredAt: "2026-11-08T00:00:00.000Z", durationMinutes: 2 * DAY });
  });

  it("sıradışı gelen kayıtlar zamana göre dizilir; aynı anlı geçişte süre 0", () => {
    const t = buildStageTimeline(
      base({
        stage: "staffing_ready",
        planningTransitions: [
          { from: "layout_ready", to: "staffing_ready", at: at("2026-11-03T00:00:00Z") },
          { from: "defined", to: "layout_ready", at: at("2026-11-03T00:00:00Z") },
        ],
      }),
    );
    expect(t.planning[1]).toMatchObject({ durationMinutes: 0 });
    expect(t.planning[2]!.durationMinutes).toBe(7 * DAY);
  });

  it("geri alınıp yeniden ilerletilen aşamada son giriş esas alınır", () => {
    const t = buildStageTimeline(
      base({
        stage: "layout_ready",
        planningTransitions: [
          { from: "defined", to: "layout_ready", at: at("2026-11-02T00:00:00Z") },
          { from: "layout_ready", to: "defined", at: at("2026-11-03T00:00:00Z") },
          { from: "defined", to: "layout_ready", at: at("2026-11-04T00:00:00Z") },
        ],
      }),
    );
    expect(t.planning[1]).toMatchObject({ state: "current", enteredAt: "2026-11-04T00:00:00.000Z", durationMinutes: 6 * DAY });
  });
});

describe("buildStageTimeline: durum ekseni", () => {
  it("kayıt yok, taslak: yaratılıştan beri açık parça", () => {
    const t = buildStageTimeline(base());
    expect(t.status.map((s) => [s.key, s.state])).toEqual([
      ["draft", "current"],
      ["published", "pending"],
      ["active", "pending"],
      ["completed", "pending"],
    ]);
    expect(t.status[0]).toMatchObject({ enteredAt: "2026-11-01T00:00:00.000Z", durationMinutes: 9 * DAY });
  });

  it("kayıt yok, yayında: mevcut durumun başlangıcı bilinmez", () => {
    const t = buildStageTimeline(base({ status: "published" }));
    expect(t.status[1]).toMatchObject({ key: "published", state: "current", enteredAt: null, durationMinutes: null });
    expect(t.status[0]).toMatchObject({ state: "done", durationMinutes: null });
  });

  it("kayıtlı geçişler: süreler ve geçişi yapan", () => {
    const t = buildStageTimeline(
      base({
        status: "active",
        statusTransitions: [
          { from: "draft", to: "published", at: at("2026-11-02T00:00:00Z"), actorName: "Mehmet" },
          { from: "published", to: "active", at: at("2026-11-09T00:00:00Z"), actorName: null },
        ],
      }),
    );
    expect(t.status.map((s) => s.key)).toEqual(["draft", "published", "active", "completed"]);
    expect(t.status[0]).toMatchObject({ durationMinutes: 1 * DAY });
    expect(t.status[1]).toMatchObject({ durationMinutes: 7 * DAY, actorName: "Mehmet" });
    expect(t.status[2]).toMatchObject({ state: "current", durationMinutes: 1 * DAY, actorName: null });
    expect(t.status[3]).toMatchObject({ state: "pending", enteredAt: null });
  });

  it("taslağa geri dönüş yeni bir parça olur", () => {
    const t = buildStageTimeline(
      base({
        statusTransitions: [
          { from: "draft", to: "published", at: at("2026-11-02T00:00:00Z") },
          { from: "published", to: "draft", at: at("2026-11-03T00:00:00Z") },
        ],
      }),
    );
    expect(t.status.map((s) => s.key)).toEqual(["draft", "published", "draft", "published", "active", "completed"]);
    expect(t.status.map((s) => s.state)).toEqual(["done", "done", "current", "pending", "pending", "pending"]);
  });

  it("iptal: son bilinen durumdan sonra tek iptal parçası, kalanlar atılır", () => {
    const t = buildStageTimeline(
      base({
        status: "cancelled",
        statusTransitions: [
          { from: "draft", to: "published", at: at("2026-11-02T00:00:00Z") },
          { from: "published", to: "cancelled", at: at("2026-11-04T00:00:00Z"), actorName: "Ayşe" },
        ],
      }),
    );
    expect(t.status.map((s) => s.key)).toEqual(["draft", "published", "cancelled"]);
    expect(t.status[2]).toMatchObject({ state: "current", actorName: "Ayşe", label: "İptal edildi" });
  });

  it("kayıtsız iptal: yalnızca iptal parçası, süre yok", () => {
    const t = buildStageTimeline(base({ status: "cancelled" }));
    expect(t.status).toHaveLength(1);
    expect(t.status[0]).toMatchObject({ key: "cancelled", enteredAt: null, durationMinutes: null });
  });

  it("tamamlandı: son parça tamamlandı, bekleyen yok", () => {
    const t = buildStageTimeline(
      base({
        status: "completed",
        statusTransitions: [
          { from: "draft", to: "published", at: at("2026-11-02T00:00:00Z") },
          { from: "published", to: "active", at: at("2026-11-05T00:00:00Z") },
          { from: "active", to: "completed", at: at("2026-11-06T00:00:00Z") },
        ],
      }),
    );
    expect(t.status.map((s) => s.state)).toEqual(["done", "done", "done", "current"]);
  });

  it("özellikten önce yaratılmış etkinlik: ilk kaydın öncesi bilinmeyen, uydurulmaz", () => {
    const t = buildStageTimeline(
      base({ status: "active", statusTransitions: [{ from: "published", to: "active", at: at("2026-11-09T00:00:00Z") }] }),
    );
    expect(t.status.map((s) => s.key)).toEqual(["draft", "published", "active", "completed"]);
    expect(t.status[1]).toMatchObject({ state: "done", enteredAt: null, durationMinutes: null, leftAt: "2026-11-09T00:00:00.000Z" });
  });

  it("1 saniyelik parça 0 dakika; 400 günlük parça dakika olarak taşınır", () => {
    const t = buildStageTimeline(
      base({
        now: at("2028-01-01T00:00:00Z"),
        status: "published",
        statusTransitions: [{ from: "draft", to: "published", at: at("2026-11-01T00:00:01Z") }],
      }),
    );
    expect(t.status[0]).toMatchObject({ durationMinutes: 0 });
    expect(t.status[1]!.durationMinutes).toBeGreaterThan(400 * DAY);
  });
});

describe("departmentRows", () => {
  const stalled = () =>
    buildStageTimeline(
      base({
        stage: "layout_ready",
        stageChangedAt: at("2026-11-02T00:00:00Z"),
        planningTransitions: [{ from: "defined", to: "layout_ready", at: at("2026-11-02T00:00:00Z") }],
      }),
    );

  it("gecikmiş departman: mevcut aşama 8 gündür, sıradaki aşamanın sahibi", () => {
    const rows = departmentRows(stalled(), at("2026-11-10T00:00:00Z"));
    const fnb = rows.find((r) => r.department === "fnb")!;
    expect(fnb).toMatchObject({ done: 1, overdue: true, label: "Food & Beverage" });
    expect(fnb.pending.map((s) => s.key)).toEqual(["staffing_ready"]);
    expect(rows.filter((r) => r.overdue).map((r) => r.department)).toEqual(["fnb"]);
    const casino = rows.find((r) => r.department === "casino")!;
    expect(casino).toMatchObject({ done: 0, overdue: false });
  });

  it("eşik aşılmadıysa gecikme yok", () => {
    const rows = departmentRows(stalled(), at("2026-11-08T00:00:00Z"));
    expect(rows.some((r) => r.overdue)).toBe(false);
  });

  it("mevcut aşamanın zamanı bilinmiyorsa gecikme uydurulmaz", () => {
    const t = buildStageTimeline(base({ stage: "layout_ready" }));
    expect(departmentRows(t, at("2027-11-10T00:00:00Z")).some((r) => r.overdue)).toBe(false);
  });
});

describe("fix round 1", () => {
  const NOW = at("2026-12-20T00:00:00Z");
  const stalledOn = (over: Partial<Parameters<typeof buildStageTimeline>[0]>) =>
    departmentRows(
      buildStageTimeline(base({ now: NOW, stageChangedAt: at("2026-11-20T00:00:00Z"), ...over })),
      NOW,
    );

  it("30 gündür satışta: satışı kapatma sahibi gecikmiş sayılmaz", () => {
    const rows = stalledOn({ stage: "on_sale", status: "published" });
    expect(rows.some((r) => r.overdue)).toBe(false);
  });

  it("tamamlanan ve iptal edilen etkinlikte gecikme yok", () => {
    expect(stalledOn({ stage: "layout_ready", status: "completed" }).some((r) => r.overdue)).toBe(false);
    expect(stalledOn({ stage: "layout_ready", status: "cancelled" }).some((r) => r.overdue)).toBe(false);
  });

  it("satıştan önce ve bekliyorsa gecikme sürer", () => {
    expect(stalledOn({ stage: "layout_ready", status: "published" }).some((r) => r.overdue)).toBe(true);
  });

  it("geri alınan aşama yeniden bekliyorsa eski zamanı taşımaz", () => {
    const t = buildStageTimeline(
      base({
        stage: "defined",
        planningTransitions: [
          { from: "defined", to: "layout_ready", at: at("2026-11-02T00:00:00Z") },
          { from: "layout_ready", to: "defined", at: at("2026-11-03T00:00:00Z") },
        ],
      }),
    );
    expect(t.planning[1]).toMatchObject({ state: "pending", enteredAt: null, leftAt: null, durationMinutes: null });
  });

  it("kısmi eski geçmişte taslağın başlangıcı yaratılış anıdır, süresi bilinmez", () => {
    const t = buildStageTimeline(
      base({ status: "active", statusTransitions: [{ from: "published", to: "active", at: at("2026-11-09T00:00:00Z") }] }),
    );
    expect(t.status[0]).toMatchObject({ key: "draft", enteredAt: "2026-11-01T00:00:00.000Z", durationMinutes: null });
  });
});
