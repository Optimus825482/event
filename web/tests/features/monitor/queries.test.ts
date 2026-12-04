import { eq, sql } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import type { Db, Tx } from "@/db/client";
import { eventArchives, eventStageTransitions, events, orders, servicePoints, tickets } from "@/db/schema";
import {
  readDailySales,
  readGateEntries,
  noShowRate,
  readHistoricalNoShowRate,
  readSaleOpenInputs,
  readStaffingReadiness,
  readTableCheckIns,
  readTableGuests,
} from "@/features/monitor/queries";
import { realArchivesOnly } from "@/features/archive/read";
import { toCents } from "@/features/archive/money";
import { getSalesTotals } from "@/features/ticketing/stats";
import { inRollback } from "../../db/isolation";
import { insertArchive, markOrderReal } from "../../helpers/archive";
import {
  createAssignment,
  createCustomer,
  createEvent,
  createReservation,
  createStaff,
  createTable,
} from "../../helpers/factories";
import { setStage } from "../../helpers/planning";
import { openOnline, setFinalPrices } from "../../helpers/seating";
import { createPaidOrder, createPendingHold, expireOrder } from "../../helpers/ticketing";

const asDb = (tx: Tx) => tx as unknown as Db;

async function onlineEvent(tx: Tx, o: Parameters<typeof createEvent>[1] = {}) {
  const event = await createEvent(tx, { status: "active", ...o });
  const table = await createTable(tx, event.id, { label: `O-${event.id.slice(0, 4)}`, capacity: 12, allocation: "pending" });
  await openOnline(tx, event.id, [table.id]);
  await setStage(tx, event.id, "on_sale");
  await setFinalPrices(tx, event.id, { standard: "100.00" });
  return { event, table };
}

async function paidAt(tx: Tx, orderId: string, at: string) {
  await tx.update(orders).set({ paidAt: new Date(at) }).where(eq(orders.id, orderId));
}

describe("readDailySales", () => {
  it("Asia/Famagusta gününe göre gruplar; iptal ve bekleyen hariç, demo bayraklı sipariş dahil (getSalesTotals ile aynı)", () =>
    inRollback(async (tx) => {
      const { event, table } = await onlineEvent(tx);
      const items = (quantity: number) => [{ tableId: table.id, quantity }];
      const a = await createPaidOrder(asDb(tx), { eventId: event.id, items: items(2) });
      const b = await createPaidOrder(asDb(tx), { eventId: event.id, items: items(1) });
      const demo = await createPaidOrder(asDb(tx), { eventId: event.id, items: items(1) });
      const cancelled = await createPaidOrder(asDb(tx), { eventId: event.id, items: items(1) });
      const pending = await createPendingHold(asDb(tx), { eventId: event.id, items: items(1) });
      await expireOrder(tx, pending.orderId);
      await markOrderReal(tx, a.orderId);
      await markOrderReal(tx, b.orderId);
      await markOrderReal(tx, cancelled.orderId);
      // demo siparişi is_demo=true kalır
      await tx.update(orders).set({ isDemo: true }).where(eq(orders.id, demo.orderId));
      await tx
        .update(tickets)
        .set({ status: "cancelled", seatSlotId: null, qrToken: null })
        .where(eq(tickets.orderId, cancelled.orderId));
      await paidAt(tx, a.orderId, "2026-12-04T22:30:00Z"); // 00:30 yerel -> 2026-12-05
      await paidAt(tx, b.orderId, "2026-12-05T08:00:00Z");
      await paidAt(tx, demo.orderId, "2026-12-05T09:00:00Z");
      await paidAt(tx, cancelled.orderId, "2026-12-05T10:00:00Z");

      expect(await readDailySales(tx, event.id)).toEqual([{ day: "2026-12-05", tickets: 4, revenue: "400.00" }]);
    }));

  it("getSalesTotals ile aynı bilet kümesi ve gelir (iptal, demo bayraklı sipariş dahil)", () =>
    inRollback(async (tx) => {
      const { event, table } = await onlineEvent(tx);
      const items = (quantity: number) => [{ tableId: table.id, quantity }];
      const paid = await createPaidOrder(asDb(tx), { eventId: event.id, items: items(2) });
      const flaggedDemo = await createPaidOrder(asDb(tx), { eventId: event.id, items: items(2) });
      const cancelled = await createPaidOrder(asDb(tx), { eventId: event.id, items: items(1) });
      await tx.update(orders).set({ isDemo: true }).where(eq(orders.id, flaggedDemo.orderId));
      await markOrderReal(tx, paid.orderId);
      await tx
        .update(tickets)
        .set({ status: "cancelled", seatSlotId: null, qrToken: null })
        .where(eq(tickets.orderId, cancelled.orderId));
      await paidAt(tx, paid.orderId, "2026-12-04T22:30:00Z");
      await paidAt(tx, flaggedDemo.orderId, "2026-12-06T10:00:00Z");

      const totals = await getSalesTotals(tx, event.id);
      const daily = await readDailySales(tx, event.id);
      expect(totals.issued).toBe(4);
      expect(daily.reduce((n, d) => n + d.tickets, 0)).toBe(totals.issued);
      expect(daily.reduce((n, d) => n + toCents(d.revenue), BigInt(0))).toBe(toCents(totals.revenue));
      const first = (await readSaleOpenInputs(tx, event.id)).firstPaidAt;
      expect(first?.toISOString()).toBe("2026-12-04T22:30:00.000Z");
    }));

  it("farklı yerel günler artan sırada, UTC günü yerel güne taşınmaz", () =>
    inRollback(async (tx) => {
      const { event, table } = await onlineEvent(tx);
      const a = await createPaidOrder(asDb(tx), { eventId: event.id, items: [{ tableId: table.id, quantity: 1 }] });
      const b = await createPaidOrder(asDb(tx), { eventId: event.id, items: [{ tableId: table.id, quantity: 2 }] });
      await markOrderReal(tx, a.orderId);
      await markOrderReal(tx, b.orderId);
      await paidAt(tx, a.orderId, "2026-12-05T21:30:00Z"); // 23:30 yerel -> 2026-12-05
      await paidAt(tx, b.orderId, "2026-12-03T10:00:00Z");
      const rows = await readDailySales(tx, event.id);
      expect(rows.map((r) => [r.day, r.tickets])).toEqual([
        ["2026-12-03", 2],
        ["2026-12-05", 1],
      ]);
    }));

  it("satış yoksa boş dizi", () =>
    inRollback(async (tx) => {
      const event = await createEvent(tx);
      expect(await readDailySales(tx, event.id)).toEqual([]);
    }));
});

describe("readSaleOpenInputs", () => {
  it("onSaleAt on_sale geçişlerinin en erkeni; ilk ödeme ve oluşturma zamanı", () =>
    inRollback(async (tx) => {
      const { event, table } = await onlineEvent(tx);
      const order = await createPaidOrder(asDb(tx), { eventId: event.id, items: [{ tableId: table.id, quantity: 1 }] });
      await markOrderReal(tx, order.orderId);
      await paidAt(tx, order.orderId, "2026-12-02T10:00:00Z");
      await tx.insert(eventStageTransitions).values([
        { eventId: event.id, fromStage: "priced", toStage: "on_sale", kind: "advance", createdAt: new Date("2026-12-03T09:00:00Z") },
        { eventId: event.id, fromStage: "on_sale", toStage: "priced", kind: "revert", createdAt: new Date("2026-12-03T10:00:00Z") },
        { eventId: event.id, fromStage: "priced", toStage: "on_sale", kind: "advance", createdAt: new Date("2026-12-01T09:00:00Z") },
      ]);
      const r = await readSaleOpenInputs(tx, event.id);
      expect(r.onSaleAt?.toISOString()).toBe("2026-12-01T09:00:00.000Z");
      expect(r.firstPaidAt?.toISOString()).toBe("2026-12-02T10:00:00.000Z");
      expect(r.createdAt.toISOString()).toBe(event.createdAt.toISOString());
    }));

  it("geçiş ve ödeme yoksa null", () =>
    inRollback(async (tx) => {
      const event = await createEvent(tx);
      expect(await readSaleOpenInputs(tx, event.id)).toMatchObject({ onSaleAt: null, firstPaidAt: null });
    }));

  it("demo etkinlikte ilk ödeme ve günlük satış boş", () =>
    inRollback(async (tx) => {
      const { event, table } = await onlineEvent(tx);
      const order = await createPaidOrder(asDb(tx), { eventId: event.id, items: [{ tableId: table.id, quantity: 1 }] });
      await tx.update(events).set({ isDemo: true }).where(eq(events.id, event.id));
      await paidAt(tx, order.orderId, "2026-12-01T00:00:00Z");
      expect((await readSaleOpenInputs(tx, event.id)).firstPaidAt).toBeNull();
      expect(await readDailySales(tx, event.id)).toEqual([]);
    }));
});

describe("readGateEntries", () => {
  it("bilet 1 kişi, rezervasyon guestCount; zaman sırasıyla", () =>
    inRollback(async (tx) => {
      const { event, table } = await onlineEvent(tx);
      const order = await createPaidOrder(asDb(tx), { eventId: event.id, items: [{ tableId: table.id, quantity: 2 }] });
      const [t1, t2] = order.tickets;
      if (!t1 || !t2) throw new Error("bilet yok");
      await tx.update(tickets).set({ checkedInAt: new Date("2026-12-04T20:00:00Z") }).where(eq(tickets.id, t1.ticketId));
      // t2 girmemiş
      const casino = await createTable(tx, event.id, { label: "C-1", allocation: "casino" });
      const customer = await createCustomer(tx);
      await createReservation(tx, {
        eventId: event.id,
        tableId: casino.id,
        customerId: customer.id,
        status: "checked_in",
        guestCount: 3,
        checkedInAt: new Date("2026-12-04T19:00:00Z"),
      });
      const entries = await readGateEntries(tx, event.id);
      expect(entries).toEqual([
        { at: "2026-12-04T19:00:00.000Z", people: 3 },
        { at: "2026-12-04T20:00:00.000Z", people: 1 },
      ]);
    }));

  it("iptal edilmiş bilet sayılmaz", () =>
    inRollback(async (tx) => {
      const { event, table } = await onlineEvent(tx);
      const order = await createPaidOrder(asDb(tx), { eventId: event.id, items: [{ tableId: table.id, quantity: 1 }] });
      const [t1] = order.tickets;
      if (!t1) throw new Error("bilet yok");
      await tx
        .update(tickets)
        .set({ checkedInAt: new Date(), status: "cancelled", seatSlotId: null, qrToken: null })
        .where(eq(tickets.id, t1.ticketId));
      expect(await readGateEntries(tx, event.id)).toEqual([]);
    }));
});

describe("masa başına girişler ve misafirler", () => {
  it("giriş yapanlar ve aktif rezervasyon misafirleri masa kimliğine göre", () =>
    inRollback(async (tx) => {
      const { event, table } = await onlineEvent(tx);
      const c1 = await createTable(tx, event.id, { label: "C-1", allocation: "casino" });
      const c2 = await createTable(tx, event.id, { label: "C-2", allocation: "casino" });
      const c3 = await createTable(tx, event.id, { label: "C-3", allocation: "casino" });
      const customer = await createCustomer(tx);
      await createReservation(tx, { eventId: event.id, tableId: c1.id, customerId: customer.id, status: "checked_in", guestCount: 4, checkedInAt: new Date() });
      await createReservation(tx, { eventId: event.id, tableId: c2.id, customerId: customer.id, status: "confirmed", guestCount: 5 });
      await createReservation(tx, { eventId: event.id, tableId: c3.id, customerId: customer.id, status: "cancelled", guestCount: 7 });
      const order = await createPaidOrder(asDb(tx), { eventId: event.id, items: [{ tableId: table.id, quantity: 2 }] });
      const [t1] = order.tickets;
      if (!t1) throw new Error("bilet yok");
      await tx.update(tickets).set({ checkedInAt: new Date() }).where(eq(tickets.id, t1.ticketId));

      expect(await readTableGuests(tx, event.id)).toEqual({ [c1.id]: 4, [c2.id]: 5 });
      expect(await readTableCheckIns(tx, event.id)).toEqual({ [c1.id]: 4, [table.id]: 1 });
    }));
});

describe("readStaffingReadiness", () => {
  it("yalnızca aktif noktalar ve atamalar sayılır", () =>
    inRollback(async (tx) => {
      const event = await createEvent(tx);
      const [a, b, c, z] = await tx
        .insert(servicePoints)
        .values([
          { eventId: event.id, name: "A", requiredStaffCount: 2 },
          { eventId: event.id, name: "B", requiredStaffCount: 1 },
          { eventId: event.id, name: "C", requiredStaffCount: 3, isActive: false },
          { eventId: event.id, name: "Z", requiredStaffCount: 0 },
        ])
        .returning();
      if (!a || !b || !c || !z) throw new Error("nokta yok");
      const [s1, s2, s3, s4] = [await createStaff(tx), await createStaff(tx), await createStaff(tx), await createStaff(tx)];
      await createAssignment(tx, { eventId: event.id, staffId: s1.id, assignmentType: "service_point", servicePointId: a.id });
      await createAssignment(tx, { eventId: event.id, staffId: s2.id, assignmentType: "service_point", servicePointId: b.id });
      await createAssignment(tx, { eventId: event.id, staffId: s3.id, assignmentType: "service_point", servicePointId: c.id });
      await createAssignment(tx, { eventId: event.id, staffId: s4.id, assignmentType: "service_point", servicePointId: a.id, isActive: false });
      expect(await readStaffingReadiness(tx, event.id)).toEqual({
        servicePoints: 3, // Z (gereken 0) aktif nokta sayılır ve karşılanmış kabul edilir
        staffedPoints: 2,
        unassignedPoints: 1,
        requiredStaff: 3,
        assignedStaff: 2,
      });
    }));

  it("nokta yoksa hepsi sıfır", () =>
    inRollback(async (tx) => {
      const event = await createEvent(tx);
      expect(await readStaffingReadiness(tx, event.id)).toEqual({
        servicePoints: 0, staffedPoints: 0, unassignedPoints: 0, requiredStaff: 0, assignedStaff: 0,
      });
    }));
});

describe("noShowRate", () => {
  it("saf aritmetik", () => {
    expect(noShowRate(0, 0)).toBeNull();
    expect(noShowRate(200, 160)).toBeCloseTo(0.2, 10);
    expect(noShowRate(100, 100)).toBe(0);
  });
});

async function realArchiveSums(tx: Tx) {
  const [row] = await tx
    .select({
      e: sql<string>`coalesce(sum(${eventArchives.guestsExpected} + ${eventArchives.ticketsSold}), 0)::text`,
      a: sql<string>`coalesce(sum(${eventArchives.guestsCheckedIn} + ${eventArchives.ticketsCheckedIn}), 0)::text`,
    })
    .from(eventArchives)
    .where(realArchivesOnly());
  return { e: Number(row?.e ?? 0), a: Number(row?.a ?? 0) };
}

describe("readHistoricalNoShowRate", () => {
  it("demo etkinliğin arşivi orana girmez", () =>
    inRollback(async (tx) => {
      const base = await realArchiveSums(tx);
      const demo = await createEvent(tx, { status: "completed", isDemo: true });
      await insertArchive(tx, { startsAt: new Date("2026-01-01T00:00:00Z"), eventId: demo.id, guestsExpected: 100, ticketsSold: 100, guestsCheckedIn: 0, ticketsCheckedIn: 0 });
      expect(await readHistoricalNoShowRate(tx)).toBe(noShowRate(base.e, base.a));
    }));

  it("gerçek arşivlerden ağırlıklı oran", () =>
    inRollback(async (tx) => {
      const base = await realArchiveSums(tx);
      await insertArchive(tx, { startsAt: new Date("2026-01-01T00:00:00Z"), guestsExpected: 60, ticketsSold: 40, guestsCheckedIn: 50, ticketsCheckedIn: 30 });
      await insertArchive(tx, { startsAt: new Date("2026-02-01T00:00:00Z"), guestsExpected: 0, ticketsSold: 100, guestsCheckedIn: 0, ticketsCheckedIn: 80 });
      const rate = await readHistoricalNoShowRate(tx);
      expect(rate).toBeCloseTo((base.e + 200 - (base.a + 160)) / (base.e + 200), 10);
    }));

  it("sorgu sonucu tabanın noShowRate değerine eşit", () =>
    inRollback(async (tx) => {
      const base = await realArchiveSums(tx);
      expect(await readHistoricalNoShowRate(tx)).toBe(noShowRate(base.e, base.a));
    }));
});
