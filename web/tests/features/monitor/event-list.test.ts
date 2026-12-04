import { describe, expect, it } from "vitest";
import { ForbiddenError } from "@/features/auth/errors";
import { toArchiveSummary } from "@/features/archive/read";
import { eventCapacity } from "@/features/monitor/capacity";
import { listMonitorEvents, monitorGroupOf } from "@/features/monitor/event-list";
import { adminActor, noAccessActor, ownerActor } from "../../helpers/actors";
import { insertArchive } from "../../helpers/archive";
import { inRollback } from "../../db/isolation";
import { createCustomer, createEvent, createReservation, createTable } from "../../helpers/factories";

describe("monitorGroupOf", () => {
  it("gruplama", () => {
    expect(monitorGroupOf("active")).toBe("live");
    expect(monitorGroupOf("draft")).toBe("upcoming");
    expect(monitorGroupOf("published")).toBe("upcoming");
    expect(monitorGroupOf("completed")).toBe("completed");
    expect(monitorGroupOf("cancelled")).toBe("cancelled");
  });
});

describe("listMonitorEvents", () => {
  it("demo etkinlik görünmez, gerçek etkinlik doğru grupta", () =>
    inRollback(async (tx) => {
      const real = await createEvent(tx, { status: "published" });
      const demo = await createEvent(tx, { status: "published", isDemo: true });
      const g = await listMonitorEvents(tx, ownerActor());
      const ids = Object.values(g).flat().map((c) => c.id);
      expect(ids).toContain(real.id);
      expect(ids).not.toContain(demo.id);
      const card = g.upcoming.find((c) => c.id === real.id);
      expect(card).toMatchObject({ net: { kind: "estimated" }, occupancyRate: null, venueName: null });
      expect(card?.startsAt).toBe(real.startsAt.toISOString());
      expect(typeof card?.net?.amount).toBe("string");
    }));

  it("gruplar durumdan, sıralama yönü gruptan gelir", () =>
    inRollback(async (tx) => {
      const day = (n: number) => new Date(Date.UTC(2031, 0, n, 18));
      const [u2, u1, live, done1, done2, cancelled] = [
        await createEvent(tx, { status: "published", startsAt: day(20) }),
        await createEvent(tx, { status: "draft", startsAt: day(10) }),
        await createEvent(tx, { status: "active", startsAt: day(5) }),
        await createEvent(tx, { status: "completed", startsAt: day(2) }),
        await createEvent(tx, { status: "completed", startsAt: day(3) }),
        await createEvent(tx, { status: "cancelled", startsAt: day(4) }),
      ];
      const g = await listMonitorEvents(tx, adminActor());
      const mine = (ids: string[]) => (cards: { id: string }[]) => cards.map((c) => c.id).filter((id) => ids.includes(id));
      expect(mine([live.id])(g.live)).toEqual([live.id]);
      expect(mine([u1.id, u2.id])(g.upcoming)).toEqual([u1.id, u2.id]); // artan
      expect(mine([done1.id, done2.id])(g.completed)).toEqual([done2.id, done1.id]); // azalan
      expect(mine([cancelled.id])(g.cancelled)).toEqual([cancelled.id]);
    }));

  it("tamamlanan etkinliğin neti arşivden", () =>
    inRollback(async (tx) => {
      const row = await insertArchive(tx, {
        startsAt: new Date("2031-03-01T18:00:00Z"),
        ticketRevenue: "1000.00",
        actualOtherIncome: "200.00",
        casinoShare: "300.00",
        actualExpense: "500.00",
      });
      const g = await listMonitorEvents(tx, ownerActor());
      const card = g.completed.find((c) => c.id === row.eventId);
      expect(card?.net).toEqual({ kind: "actual", amount: toArchiveSummary(row).netActual });
      expect(card?.net?.amount).toBe("1000.00");
      expect(card?.currency).toBe(row.currency);
    }));

  it("tamamlanan ama arşivi olmayan etkinlikte net yok", () =>
    inRollback(async (tx) => {
      const e = await createEvent(tx, { status: "completed", startsAt: new Date("2031-03-02T18:00:00Z") });
      const g = await listMonitorEvents(tx, ownerActor());
      expect(g.completed.find((c) => c.id === e.id)?.net).toBeNull();
    }));

  it("doluluk: (kalan Casino misafiri) / masa kapasitesi toplamı; iptal rezervasyon sayılmaz; kapasite 0 ise null", () =>
    inRollback(async (tx) => {
      const e = await createEvent(tx, { status: "published" });
      const empty = await createEvent(tx, { status: "published" });
      const t1 = await createTable(tx, e.id, { capacity: 6 });
      await createTable(tx, e.id, { capacity: 4 });
      const customer = await createCustomer(tx);
      await createReservation(tx, { eventId: e.id, tableId: t1.id, customerId: customer.id, guestCount: 3, status: "confirmed" });
      const g = await listMonitorEvents(tx, ownerActor());
      expect(await eventCapacity(tx, e.id)).toBe(10);
      expect(await eventCapacity(tx, empty.id)).toBe(0);
      expect(g.upcoming.find((c) => c.id === e.id)?.occupancyRate).toBeCloseTo(0.3, 5);
      expect(g.upcoming.find((c) => c.id === empty.id)?.occupancyRate).toBeNull();
    }));

  it("yanıt JSON-güvenlidir", () =>
    inRollback(async (tx) => {
      await createEvent(tx, { status: "active" });
      const g = await listMonitorEvents(tx, ownerActor());
      expect(JSON.parse(JSON.stringify(g))).toEqual(g);
    }));

  it("yetkisiz aktör reddedilir", () =>
    inRollback(async (tx) => {
      await expect(listMonitorEvents(tx, noAccessActor())).rejects.toBeInstanceOf(ForbiddenError);
    }));
});
