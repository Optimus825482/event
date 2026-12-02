import { eq } from "drizzle-orm";
import { beforeEach, describe, expect, it } from "vitest";
import { db } from "@/db/client";
import { customers, events, orders, reservations, tickets } from "@/db/schema";
import { ForbiddenError } from "@/features/auth/errors";
import type { Actor } from "@/features/auth/session";
import { cancelEvent, canCancelEvents, getCancellationSummary } from "@/features/events/cancellation";
import { changeEventStatus } from "@/features/events/service";
import { getOrderView } from "@/features/ticketing/orders-service";
import { adminActor, assistantActor, managerActor, persistActor } from "../../helpers/actors";
import { truncateAll } from "../../helpers/db";
import { ticketedEvent } from "../../helpers/door";
import * as f from "../../helpers/factories";
import { createPendingHold } from "../../helpers/ticketing";

const manager = (): Promise<Actor> => persistActor(db, managerActor("entertainment"));

/** Etkinliğe yeni bir masada onaylı rezervasyon ekler; müşterinin sayacı 1'dir. */
async function addReservation(eventId: string, guestCount = 4) {
  const table = await f.createTable(db, eventId);
  const customer = await f.createCustomer(db);
  await db.update(customers).set({ totalReservations: 1 }).where(eq(customers.id, customer.id));
  const reservation = await f.createReservation(db, { eventId, tableId: table.id, customerId: customer.id, guestCount });
  return { reservation, customer };
}

describe("etkinlik iptali", () => {
  beforeEach(async () => {
    await truncateAll();
  });

  it("yalnızca Entertainment yöneticisi ve Sistem Yöneticisi iptal edebilir", async () => {
    expect(canCancelEvents(managerActor("entertainment"))).toBe(true);
    expect(canCancelEvents(adminActor())).toBe(true);
    expect(canCancelEvents(assistantActor("entertainment"))).toBe(false);
    expect(canCancelEvents(managerActor("casino"))).toBe(false);

    const assistant = await persistActor(db, assistantActor("entertainment"));
    const ev = await f.createEvent(db, { status: "published" });
    await expect(cancelEvent(db, assistant, { id: ev.id })).rejects.toBeInstanceOf(ForbiddenError);
    await expect(getCancellationSummary(db, assistant, ev.id)).rejects.toBeInstanceOf(ForbiddenError);
    await expect(changeEventStatus(db, assistant, { id: ev.id, status: "cancelled" })).rejects.toBeInstanceOf(
      ForbiddenError,
    );
    const [row] = await db.select({ status: events.status }).from(events).where(eq(events.id, ev.id));
    expect(row?.status).toBe("published");
  });

  it("özet aktif rezervasyonları, satılan biletleri ve tutarı sayar", async () => {
    const actor = await manager();
    const sold = await ticketedEvent();
    await addReservation(sold.event.id, 4);
    await addReservation(sold.event.id, 2);

    const summary = await getCancellationSummary(db, actor, sold.event.id);
    expect(summary).toMatchObject({
      cancellable: true,
      reservations: { count: 2, guests: 6 },
      sales: { orders: 1, tickets: 3, totals: [{ amount: "300.00" }] },
      holds: 0,
      decisionRequired: true,
    });
  });

  it("satışı kapanmış ama satışsız etkinlik karar istemeden iptal edilir", async () => {
    const actor = await manager();
    const ev = await f.createEvent(db, { status: "published", planningStage: "sales_closed" });
    expect((await getCancellationSummary(db, actor, ev.id)).decisionRequired).toBe(false);
    const row = await changeEventStatus(db, actor, { id: ev.id, status: "cancelled" });
    expect(row.status).toBe("cancelled");
  });

  it("aktif rezervasyonları iptal eder ve müşteri sayacını düşürür; kapanmış rezervasyona dokunmaz", async () => {
    const actor = await manager();
    const ev = await f.createEvent(db, { status: "published" });
    const { reservation, customer } = await addReservation(ev.id);
    const other = await f.createTable(db, ev.id);
    const noShow = await f.createReservation(db, {
      eventId: ev.id,
      tableId: other.id,
      customerId: customer.id,
      status: "no_show",
    });

    await cancelEvent(db, actor, { id: ev.id });

    const rows = await db.select({ id: reservations.id, status: reservations.status }).from(reservations);
    expect(rows.find((r) => r.id === reservation.id)?.status).toBe("cancelled");
    expect(rows.find((r) => r.id === noShow.id)?.status).toBe("no_show");
    const [c] = await db.select({ n: customers.totalReservations }).from(customers).where(eq(customers.id, customer.id));
    expect(c?.n).toBe(0);
  });

  it("satılmış bilet varken karar verilmezse hiçbir şey değişmez", async () => {
    const actor = await manager();
    const sold = await ticketedEvent();
    await addReservation(sold.event.id);

    await expect(cancelEvent(db, actor, { id: sold.event.id })).rejects.toMatchObject({
      code: "conflict",
      message: "Satışı yapılmış etkinlikte biletler için karar verilmelidir",
    });
    const [ev] = await db.select({ status: events.status }).from(events).where(eq(events.id, sold.event.id));
    expect(ev?.status).toBe("active");
    expect(await db.select().from(reservations).where(eq(reservations.status, "confirmed"))).toHaveLength(1);
  });

  it("satışları iptal kararı siparişi ve biletleri iptal eder, yuvaları bırakır", async () => {
    const actor = await manager();
    const sold = await ticketedEvent();
    await addReservation(sold.event.id);

    const row = await changeEventStatus(db, actor, { id: sold.event.id, status: "cancelled", sales: "cancel" });
    expect(row.status).toBe("cancelled");

    const [order] = await db.select({ status: orders.status }).from(orders).where(eq(orders.id, sold.order.orderId));
    expect(order?.status).toBe("cancelled");
    const ticketRows = await db.select().from(tickets).where(eq(tickets.orderId, sold.order.orderId));
    expect(ticketRows).toHaveLength(3);
    expect(ticketRows.every((t) => t.status === "cancelled" && t.seatSlotId === null)).toBe(true);
    expect(await db.select().from(reservations).where(eq(reservations.status, "confirmed"))).toHaveLength(0);
    // Satış yüzeyinde iptal edilen sipariş bilet döndürmez.
    expect(await getOrderView(db, sold.order.orderId)).toMatchObject({ status: "expired", tickets: [] });
  });

  it("açık bilet kararı siparişi ödenmiş bırakır, biletleri açık bilete çevirir", async () => {
    const actor = await manager();
    const sold = await ticketedEvent();

    await cancelEvent(db, actor, { id: sold.event.id, sales: "open" });

    const [order] = await db.select({ status: orders.status }).from(orders).where(eq(orders.id, sold.order.orderId));
    expect(order?.status).toBe("paid");
    const ticketRows = await db.select().from(tickets).where(eq(tickets.orderId, sold.order.orderId));
    expect(ticketRows.every((t) => t.status === "open" && t.seatSlotId === null && t.qrToken !== null)).toBe(true);
    // Açık bilet satış yüzeyinde geçerli bilet olarak dönmez.
    expect((await getOrderView(db, sold.order.orderId))?.tickets).toEqual([]);
  });

  it("ödenmemiş tutmaları bırakır", async () => {
    const actor = await manager();
    const sold = await ticketedEvent({ seats: [1, 3] });
    const free = sold.tables.find((t) => t.label === "B2");
    if (!free) throw new Error("masa yok");
    // B2'nin 3 biletini bırakıp aynı masada yeni bir tutma açılır.
    await db.update(tickets).set({ status: "expired", seatSlotId: null }).where(eq(tickets.tableId, free.id));
    const hold = await createPendingHold(db, { eventId: sold.event.id, items: [{ tableId: free.id, quantity: 2 }] });

    expect((await getCancellationSummary(db, actor, sold.event.id)).holds).toBe(1);
    await cancelEvent(db, actor, { id: sold.event.id, sales: "open" });

    const [order] = await db.select({ status: orders.status }).from(orders).where(eq(orders.id, hold.orderId));
    expect(order?.status).toBe("expired");
    const held = await db.select().from(tickets).where(eq(tickets.orderId, hold.orderId));
    expect(held).toHaveLength(2);
    expect(held.every((t) => t.status === "expired" && t.seatSlotId === null)).toBe(true);
  });

  it("tamamlanmış ya da zaten iptal edilmiş etkinlik iptal edilemez", async () => {
    const actor = await manager();
    for (const status of ["completed", "cancelled"] as const) {
      const ev = await f.createEvent(db, { status });
      await expect(cancelEvent(db, actor, { id: ev.id })).rejects.toMatchObject({ code: "conflict" });
    }
  });
});
