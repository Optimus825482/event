import { eq } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import { db, type Db } from "@/db/client";
import { eventStageTransitions, events } from "@/db/schema";
import { ForbiddenError } from "@/features/auth/errors";
import { recordStatusTransition } from "@/features/events/status-history";
import { eventStats } from "@/features/check-in/read-service";
import { getFinanceOverview } from "@/features/finance/overview";
import { evaluateAttention } from "@/features/monitor/attention";
import { eventCapacity } from "@/features/monitor/capacity";
import { listMonitorEvents } from "@/features/monitor/event-list";
import { entryRate } from "@/features/monitor/gate-flow";
import { readStaffingReadiness } from "@/features/monitor/queries";
import { planningProgress } from "@/features/monitor/readiness";
import { getEventMonitor } from "@/features/monitor/snapshot";
import { getSeatingOverview } from "@/features/seating/queries";
import { getSeatOccupancy } from "@/features/ticketing/occupancy";
import { getSalesTotals } from "@/features/ticketing/stats";
import { DomainError } from "@/lib/action";
import { adminActor, managerActor, noAccessActor, ownerActor } from "../../helpers/actors";
import { seedScenario } from "../../helpers/archive";
import { createCustomer, createEvent, createReservation, createTable, createUser } from "../../helpers/factories";
import { inRollback } from "../../db/isolation";

const SCENARIO_NOW = new Date("2027-01-09T10:00:00Z");

describe("getEventMonitor: operasyon fonksiyonlarıyla birebir", () => {
  it("finans, satış ve kapı rakamları operasyon ekranlarının fonksiyonlarından gelir", () =>
    inRollback(async (tx) => {
      const s = await seedScenario(tx as unknown as Db);
      const admin = adminActor();
      const m = await getEventMonitor(tx, ownerActor(), s.event.id, SCENARIO_NOW);
      const fin = await getFinanceOverview(tx, admin, s.event.id);
      const totals = await getSalesTotals(tx, s.event.id);
      const stats = await eventStats(tx, admin, s.event.id);

      expect(m.finance.revenue).toEqual(fin.revenue);
      expect(m.finance.metrics).toEqual(fin.metrics);
      expect(m.finance.expenseByCategory).toEqual(fin.metrics.expenseByCategory);
      expect(m.finance.targetProfit).toBe(fin.plan.targetProfit);
      expect(m.currency).toBe(fin.currency);
      expect(m.sales.totals).toEqual(totals);
      expect(m.gate.stats).toEqual(stats);

      expect(m.occupancy.sold).toBe(m.sales.totals.issued);
      expect(m.occupancy.sellable).toBe(fin.revenue.sellableSeats);
      expect(m.occupancy.casinoSeats).toBe(fin.headcount.casinoCapacity);
      expect(m.occupancy.casinoGuests).toBe(stats.expectedGuests);
      expect(m.occupancy.checkedIn).toBe(stats.ticketsCheckedIn + stats.checkedInGuests);
    }));

  it("kapasite ve doluluk oranı OMS listesiyle aynı", () =>
    inRollback(async (tx) => {
      const s = await seedScenario(tx as unknown as Db);
      const m = await getEventMonitor(tx, ownerActor(), s.event.id, SCENARIO_NOW);
      const groups = await listMonitorEvents(tx, ownerActor());
      const card = groups.live.find((c) => c.id === s.event.id);

      expect(m.occupancy.capacity).toBe(await eventCapacity(tx, s.event.id));
      expect(m.occupancy.capacity).toBe(40);
      expect(card?.occupancyRate).not.toBeNull();
      expect(m.occupancy.rate).toBe(card?.occupancyRate);
      // 6 kesilmiş bilet + 10 Casino misafiri (6 giriş yaptı + 4 onaylı) / 40.
      expect(m.occupancy).toMatchObject({ sold: 6, casinoGuests: 10, casinoSeats: 20, checkedIn: 8, rate: 0.4 });
    }));

  it("masalar oturma düzeni okumasının sırası ve doluluk okumasının sayılarıyla", () =>
    inRollback(async (tx) => {
      const s = await seedScenario(tx as unknown as Db);
      const admin = adminActor();
      const m = await getEventMonitor(tx, ownerActor(), s.event.id, SCENARIO_NOW);
      const seating = await getSeatingOverview(tx, admin, s.event.id);
      const occupancy = await getSeatOccupancy(tx, s.event.id);

      expect(m.tables.map((t) => t.id)).toEqual(seating.tables.map((t) => t.id));
      expect(m.plan).toEqual(seating.plan);
      for (const t of m.tables) {
        const st = seating.tables.find((x) => x.id === t.id);
        expect(t).toMatchObject({
          label: st?.label,
          capacity: st?.capacity,
          category: st?.category,
          allocation: st?.allocation,
          isLoca: st?.isLoca,
          sold: occupancy.get(t.id)?.issued ?? 0,
          held: occupancy.get(t.id)?.held ?? 0,
        });
        expect(t.fill).toBeGreaterThanOrEqual(0);
        expect(t.fill).toBeLessThanOrEqual(1);
      }
      const byLabel = Object.fromEntries(m.tables.map((t) => [t.label, t]));
      expect(byLabel.C1).toMatchObject({ casinoGuests: 6, checkedIn: 6, sold: 0, fill: 0.6 });
      expect(byLabel.C2).toMatchObject({ casinoGuests: 4, checkedIn: 0, fill: 0.4 });
      expect(byLabel.O1).toMatchObject({ sold: 3, checkedIn: 2, casinoGuests: 0 });
      expect(byLabel.O2).toMatchObject({ sold: 3, checkedIn: 0 });
      expect(byLabel.P1).toMatchObject({ sold: 0, held: 0, casinoGuests: 0, checkedIn: 0, fill: 0 });
      // Masaların toplamı başlık rakamlarıyla tutarlı.
      expect(m.tables.reduce((n, t) => n + t.sold, 0)).toBe(m.occupancy.sold);
      expect(m.tables.reduce((n, t) => n + t.casinoGuests, 0)).toBe(m.occupancy.casinoGuests);
      expect(m.tables.reduce((n, t) => n + t.held, 0)).toBe(m.occupancy.held);
      expect(m.tables.reduce((n, t) => n + t.checkedIn, 0)).toBe(m.occupancy.checkedIn);
    }));

  it("etkinlik başlığı, gelir kategorileri, hazırlık, kapı ve dikkat alanları", () =>
    inRollback(async (tx) => {
      const s = await seedScenario(tx as unknown as Db);
      const m = await getEventMonitor(tx, ownerActor(), s.event.id, SCENARIO_NOW);

      expect(m.generatedAt).toBe(SCENARIO_NOW.toISOString());
      expect(m.event).toEqual({
        id: s.event.id,
        name: "Gala",
        startsAt: "2027-01-10T18:00:00.000Z",
        endsAt: null,
        status: "active",
        stage: "on_sale",
        stageChangedAt: s.event.stageChangedAt ? s.event.stageChangedAt.toISOString() : null,
        venueName: null,
        isLive: true,
      });
      expect(m.finance.incomeByCategory).toEqual([{ category: "sponsorship", estimated: "300.00", actual: "250.25" }]);
      expect(m.readiness.stage).toEqual(planningProgress("on_sale"));
      expect(m.readiness.staffing).toEqual(await readStaffingReadiness(tx, s.event.id));

      const entry = {
        arrived: m.gate.stats.ticketsCheckedIn + m.gate.stats.checkedInGuests,
        expected: m.gate.stats.ticketsIssued + m.gate.stats.expectedGuests,
      };
      expect(entry).toEqual({ arrived: 8, expected: 16 });
      expect(m.gate.entryRate).toBe(entryRate(entry));
      expect(m.gate.noShow.notArrived).toBe(8);
      // Şimdi, kapı penceresinin (başlangıç − 60 dk) öncesinde: dilim yok.
      expect(m.gate.flow).toEqual([]);

      expect(m.sales.curve.sellableSeats).toBe(m.occupancy.sellable);
      expect(m.sales.curve.eventDay).toBe("2027-01-10");
      expect(m.attention).toEqual(
        evaluateAttention({
          now: SCENARIO_NOW,
          startsAt: new Date(m.event.startsAt),
          status: m.event.status,
          stage: m.event.stage,
          stageChangedAt: m.event.stageChangedAt ? new Date(m.event.stageChangedAt) : null,
          salesPace: m.sales.curve.pace,
          estimatedNet: m.finance.revenue.estimatedNet,
          targetProfit: m.finance.targetProfit,
          expenseByCategory: m.finance.expenseByCategory,
          unassignedPoints: m.readiness.staffing.unassignedPoints,
          entry,
        }),
      );
    }));
});

describe("getEventMonitor: kapı akışı penceresi", () => {
  const startsAt = new Date("2027-01-10T18:00:00Z");

  async function eventWithEntry(tx: Parameters<Parameters<typeof inRollback>[0]>[0], endsAt: Date | null) {
    const event = await createEvent(tx, { status: "active", startsAt, endsAt });
    const table = await createTable(tx, event.id, { capacity: 10 });
    const customer = await createCustomer(tx);
    await createReservation(tx, {
      eventId: event.id,
      tableId: table.id,
      customerId: customer.id,
      status: "checked_in",
      guestCount: 3,
      checkedInAt: new Date("2027-01-10T17:20:00Z"),
    });
    return event;
  }

  it("başlangıç − 60 dk'dan şimdiye kadar, 15 dk dilimler", () =>
    inRollback(async (tx) => {
      const event = await eventWithEntry(tx, null);
      const m = await getEventMonitor(tx, ownerActor(), event.id, new Date("2027-01-10T18:10:00Z"));
      expect(m.gate.flow.map((b) => b.start)).toEqual([
        "2027-01-10T17:00:00.000Z",
        "2027-01-10T17:15:00.000Z",
        "2027-01-10T17:30:00.000Z",
        "2027-01-10T17:45:00.000Z",
        "2027-01-10T18:00:00.000Z",
      ]);
      expect(m.gate.flow.map((b) => b.people)).toEqual([0, 3, 0, 0, 0]);
    }));

  it("bitiş yoksa pencere başlangıç + 6 sa'te kapanır", () =>
    inRollback(async (tx) => {
      const event = await eventWithEntry(tx, null);
      const m = await getEventMonitor(tx, ownerActor(), event.id, new Date("2027-01-12T00:00:00Z"));
      expect(m.gate.flow).toHaveLength(28); // 17:00 → 24:00
      expect(m.gate.flow.at(-1)?.start).toBe("2027-01-10T23:45:00.000Z");
    }));

  it("bitiş varsa pencere bitişte kapanır", () =>
    inRollback(async (tx) => {
      const event = await eventWithEntry(tx, new Date("2027-01-10T20:00:00Z"));
      const m = await getEventMonitor(tx, ownerActor(), event.id, new Date("2027-01-12T00:00:00Z"));
      expect(m.gate.flow).toHaveLength(12); // 17:00 → 20:00
      expect(m.event.endsAt).toBe("2027-01-10T20:00:00.000Z");
    }));
});

describe("getEventMonitor: kenar durumları", () => {
  it("JSON-güvenli (dolu senaryo ve boş etkinlik)", () =>
    inRollback(async (tx) => {
      const s = await seedScenario(tx as unknown as Db);
      const full = await getEventMonitor(tx, ownerActor(), s.event.id, SCENARIO_NOW);
      expect(JSON.parse(JSON.stringify(full))).toEqual(full);
      const empty = await getEventMonitor(tx, ownerActor(), (await createEvent(tx)).id);
      expect(JSON.parse(JSON.stringify(empty))).toEqual(empty);
    }));

  it("boş etkinlik: sayılar 0, oranlar null, diziler boş, dikkat yok", () =>
    inRollback(async (tx) => {
      const event = await createEvent(tx, { status: "published" });
      const m = await getEventMonitor(tx, ownerActor(), event.id, new Date("2026-12-04T10:00:00Z"));
      expect(m.occupancy).toEqual({
        capacity: 0,
        sellable: 0,
        sold: 0,
        held: 0,
        casinoSeats: 0,
        casinoGuests: 0,
        free: 0,
        checkedIn: 0,
        rate: null,
      });
      expect(m.gate.entryRate).toBeNull();
      expect(m.gate.flow).toEqual([]);
      expect(m.gate.noShow.notArrived).toBe(0);
      expect(m.sales.curve.pace).toBeNull();
      expect(m.tables).toEqual([]);
      expect(m.finance.incomeByCategory).toEqual([]);
      expect(m.readiness.staffing).toEqual({
        servicePoints: 0,
        staffedPoints: 0,
        unassignedPoints: 0,
        requiredStaff: 0,
        assignedStaff: 0,
      });
      expect(m.event).toMatchObject({ stageChangedAt: null, isLive: false, status: "published" });
      expect(m.attention).toEqual([]);
    }));

  it("iptal edilen etkinlikte dikkat listesi boş", () =>
    inRollback(async (tx) => {
      const now = new Date("2027-01-05T10:00:00Z");
      // Aynı koşullarda yayında bir etkinlik "satış açılmadı" uyarısı alır; iptal edilen almaz.
      const published = await createEvent(tx, { status: "published" });
      const cancelled = await createEvent(tx, { status: "cancelled" });
      const open = await getEventMonitor(tx, ownerActor(), published.id, now);
      expect(open.attention.map((a) => a.code)).toContain("on_sale_late");
      const m = await getEventMonitor(tx, ownerActor(), cancelled.id, now);
      expect(m.event.status).toBe("cancelled");
      expect(m.attention).toEqual([]);
    }));

  it("aşama değişim zamanı sütundan aynen gelir; boşsa null kalır", () =>
    inRollback(async (tx) => {
      const now = new Date("2026-12-04T10:00:00Z");
      const changed = new Date("2026-11-20T08:00:00Z");
      const stalled = await createEvent(tx, { status: "published", stageChangedAt: changed });
      const m = await getEventMonitor(tx, ownerActor(), stalled.id, now);
      expect(m.event.stageChangedAt).toBe(changed.toISOString());
      expect(m.attention.map((a) => a.code)).toContain("stage_stalled");

      const fresh = await createEvent(tx, { status: "published" });
      await tx.update(events).set({ stageChangedAt: null }).where(eq(events.id, fresh.id));
      const n = await getEventMonitor(tx, ownerActor(), fresh.id, now);
      expect(n.event.stageChangedAt).toBeNull();
      expect(n.attention.map((a) => a.code)).not.toContain("stage_stalled");
    }));

  it("demo etkinlik bulunamaz", () =>
    inRollback(async (tx) => {
      const demo = await createEvent(tx, { isDemo: true });
      const err = await getEventMonitor(tx, ownerActor(), demo.id).catch((e: unknown) => e);
      expect(err).toBeInstanceOf(DomainError);
      expect(err).toMatchObject({ code: "not_found" });
    }));

  it("olmayan etkinlik bulunamaz (işlem içi ve Db ile)", async () => {
    const missing = "6f1c2d3e-4a5b-4c6d-8e7f-0a1b2c3d4e5f";
    await inRollback(async (tx) => {
      await expect(getEventMonitor(tx, ownerActor(), missing)).rejects.toMatchObject({ code: "not_found" });
    });
    // `Db` verilince kendi salt okunur işlemini açar.
    await expect(getEventMonitor(db, ownerActor(), missing)).rejects.toMatchObject({ code: "not_found" });
  });

  it("departman yöneticisi ve yetkisiz kullanıcı OMS okuyamaz; yönetici okur", () =>
    inRollback(async (tx) => {
      const event = await createEvent(tx);
      await expect(getEventMonitor(tx, managerActor("entertainment"), event.id)).rejects.toBeInstanceOf(ForbiddenError);
      await expect(getEventMonitor(tx, noAccessActor(), event.id)).rejects.toBeInstanceOf(ForbiddenError);
      const m = await getEventMonitor(tx, adminActor(), event.id);
      expect(m.event.id).toBe(event.id);
    }));

  it("yetki etkinlik okunmadan önce denetlenir", async () => {
    // Olmayan etkinlikte bile 404 değil yetki hatası: okuma yapılmadan reddedilir.
    await expect(getEventMonitor(db, managerActor("fnb"), "6f1c2d3e-4a5b-4c6d-8e7f-0a1b2c3d4e5f")).rejects.toBeInstanceOf(
      ForbiddenError,
    );
  });
});

describe("getEventMonitor: aşama zaman çizgisi", () => {
  it("planlama ve durum geçmişinden, geçişi yapan adıyla kurulur", () =>
    inRollback(async (tx) => {
      const organizer = await createUser(tx, { name: "Zeynep Arslan" });
      const event = await createEvent(tx, { organizerId: organizer.id, status: "published", planningStage: "layout_ready" });
      const now = new Date(event.createdAt.getTime() + 3 * 24 * 60 * 60_000);
      await tx.insert(eventStageTransitions).values({
        eventId: event.id,
        fromStage: "defined",
        toStage: "layout_ready",
        kind: "advance",
        actorId: organizer.id,
        createdAt: new Date(event.createdAt.getTime() + 60 * 60_000),
      });
      await recordStatusTransition(tx, { eventId: event.id, from: "draft", to: "published", actorId: organizer.id });

      const m = await getEventMonitor(tx, ownerActor(), event.id, now);

      expect(m.timeline.planning).toHaveLength(8);
      expect(m.timeline.planning.map((s) => s.state).slice(0, 3)).toEqual(["done", "current", "pending"]);
      expect(m.timeline.planning[1]).toMatchObject({ key: "layout_ready", actorName: "Zeynep Arslan", department: "fnb" });
      expect(m.timeline.planning[0]!.durationMinutes).toBe(60);
      expect(m.timeline.status.map((s) => [s.key, s.state])).toEqual([
        ["draft", "done"],
        ["published", "current"],
        ["active", "pending"],
        ["completed", "pending"],
      ]);
      expect(m.timeline.status[1]!.actorName).toBe("Zeynep Arslan");
      expect(JSON.parse(JSON.stringify(m.timeline))).toEqual(m.timeline);
    }));

  it("geçmişi olmayan etkinlik çökmeden, süre uydurmadan döner", () =>
    inRollback(async (tx) => {
      const event = await createEvent(tx, { status: "published", planningStage: "priced" });
      const m = await getEventMonitor(tx, ownerActor(), event.id, new Date(event.createdAt.getTime() + 86_400_000));
      expect(m.timeline.planning).toHaveLength(8);
      expect(m.timeline.planning[1]).toMatchObject({ state: "done", enteredAt: null, durationMinutes: null });
      expect(m.timeline.status[1]).toMatchObject({ key: "published", state: "current", enteredAt: null, durationMinutes: null });
    }));
});
