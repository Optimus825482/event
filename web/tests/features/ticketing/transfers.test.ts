import { and, eq } from "drizzle-orm";
import { beforeEach, describe, expect, it } from "vitest";
import { db } from "@/db/client";
import { orders, ticketTransferRequests, tickets } from "@/db/schema";
import { ForbiddenError } from "@/features/auth/errors";
import type { Actor } from "@/features/auth/session";
import { cancelEvent } from "@/features/events/cancellation";
import { listOpenTickets } from "@/features/ticketing/open-tickets";
import {
  approveTransfer,
  canApproveTransfer,
  canRequestTransfer,
  getTransferSeatMap,
  getTransferSource,
  listTransferRequests,
  listTransferTargets,
  rejectTransfer,
  requestTransfer,
} from "@/features/ticketing/transfers";
import { adminActor, assistantActor, managerActor, persistActor } from "../../helpers/actors";
import { truncateAll } from "../../helpers/db";
import { ticketedEvent, type TicketedEvent } from "../../helpers/door";
import { setFinalPrices } from "../../helpers/seating";

type Scenario = { source: TicketedEvent; target: TicketedEvent; assistant: Actor; admin: Actor };

/** İptal edilip biletleri açığa alınmış kaynak etkinlik (3 bilet × 100) ve satışta bir hedef etkinlik. */
async function scenario(): Promise<Scenario> {
  const manager = await persistActor(db, managerActor("entertainment"));
  const assistant = await persistActor(db, assistantActor("entertainment"));
  const admin = await persistActor(db, adminActor());
  const source = await ticketedEvent();
  const target = await ticketedEvent({ buyer: { firstName: "Can", lastName: "Öz", email: "can@example.com" } });
  await cancelEvent(db, manager, { id: source.event.id, sales: "open" });
  return { source, target, assistant, admin };
}

/** Hedefte `B2` masasının üç boş koltuğu (kapasite 4, biri satılmış). */
async function freeItems(s: Scenario) {
  const map = await getTransferSeatMap(db, s.assistant, s.target.event.id);
  const table = map.tables.find((t) => t.label === "B2");
  if (!table) throw new Error("B2 yok");
  expect(table.freeSeatNos).toHaveLength(3);
  return { table, items: [{ tableId: table.tableId, quantity: 3, seatNos: table.freeSeatNos }] };
}

const request = (s: Scenario, items: { tableId: string; quantity: number; seatNos?: number[] }[]) =>
  requestTransfer(db, s.assistant, { orderId: s.source.order.orderId, eventId: s.target.event.id, items });

describe("açık bilet aktarımı", () => {
  beforeEach(async () => {
    await truncateAll();
  });

  it("talebi Entertainment yöneticisi ve asistanı açar; yalnızca Sistem Yöneticisi onaylar", async () => {
    expect(canRequestTransfer(assistantActor("entertainment"))).toBe(true);
    expect(canRequestTransfer(managerActor("entertainment"))).toBe(true);
    expect(canRequestTransfer(managerActor("casino"))).toBe(false);
    expect(canApproveTransfer(managerActor("entertainment"))).toBe(false);
    expect(canApproveTransfer(adminActor())).toBe(true);

    const s = await scenario();
    const casino = await persistActor(db, managerActor("casino"));
    const { items } = await freeItems(s);
    await expect(
      requestTransfer(db, casino, { orderId: s.source.order.orderId, eventId: s.target.event.id, items }),
    ).rejects.toBeInstanceOf(ForbiddenError);
    const { id } = await request(s, items);
    await expect(approveTransfer(db, s.assistant, { id })).rejects.toBeInstanceOf(ForbiddenError);
  });

  it("kaynak özeti ve hedef listesi: iptal edilen etkinlik hedef olamaz", async () => {
    const s = await scenario();
    const source = await getTransferSource(db, s.assistant, s.source.order.orderId);
    expect(source).toMatchObject({ ticketCount: 3, amount: "300.00", hasPendingRequest: false });
    const targets = await listTransferTargets(db, s.assistant, s.source.event.id);
    expect(targets.map((t) => t.eventId)).toEqual([s.target.event.id]);
  });

  it("talep hedefte koltukları tutar; ikinci talep ve yanlış koltuk sayısı reddedilir", async () => {
    const s = await scenario();
    const { table, items } = await freeItems(s);

    await expect(request(s, [{ tableId: table.tableId, quantity: 2, seatNos: table.freeSeatNos.slice(0, 2) }])).rejects.toMatchObject({
      code: "invalid",
    });
    await expect(
      requestTransfer(db, s.assistant, { orderId: s.source.order.orderId, eventId: s.source.event.id, items }),
    ).rejects.toMatchObject({ code: "conflict" });

    const { id } = await request(s, items);
    const [row] = await db.select().from(ticketTransferRequests).where(eq(ticketTransferRequests.id, id));
    expect(row).toMatchObject({ status: "pending", ticketCount: 3, sourceAmount: "300.00", targetAmount: "300.00" });
    const [hold] = await db.select().from(orders).where(eq(orders.id, row!.targetOrderId));
    expect(hold).toMatchObject({ status: "pending", eventId: s.target.event.id, totalAmount: "300.00" });
    // Koltuklar tutuldu: masada boş yer kalmadı.
    const after = await getTransferSeatMap(db, s.assistant, s.target.event.id);
    expect(after.tables.find((t) => t.label === "B2")?.freeSeatNos).toEqual([]);

    await expect(request(s, items)).rejects.toMatchObject({ code: "conflict" });
    expect((await getTransferSource(db, s.assistant, s.source.order.orderId)).hasPendingRequest).toBe(true);
  });

  it("onay hedefte yeni sipariş ve biletleri keser, kaynak biletleri aktarıldı yapar", async () => {
    const s = await scenario();
    const { items } = await freeItems(s);
    const { id } = await request(s, items);

    const result = await approveTransfer(db, s.admin, { id });
    expect(result.eventId).toBe(s.target.event.id);

    const [order] = await db.select().from(orders).where(eq(orders.id, result.orderId));
    expect(order).toMatchObject({
      status: "paid",
      eventId: s.target.event.id,
      totalAmount: "300.00",
      paymentProvider: "transfer",
      buyerEmail: s.source.buyer.email,
      buyerFirstName: s.source.buyer.firstName,
    });
    expect(order?.pnr).toBeTruthy();
    expect(order?.pnr).not.toBe(s.source.order.pnr);

    const issued = await db.select().from(tickets).where(eq(tickets.orderId, result.orderId));
    expect(issued).toHaveLength(3);
    expect(issued.every((t) => t.status === "issued" && t.qrToken !== null && t.seatSlotId !== null)).toBe(true);
    expect(issued.every((t) => t.eventId === s.target.event.id && t.unitPrice === "100.00")).toBe(true);

    const old = await db.select().from(tickets).where(eq(tickets.orderId, s.source.order.orderId));
    expect(old.every((t) => t.status === "transferred")).toBe(true);
    expect((await listOpenTickets(db, s.admin)).rows).toEqual([]);

    const [row] = await listTransferRequests(db, s.admin);
    expect(row).toMatchObject({ status: "approved", targetPnr: order?.pnr, ticketCount: 3 });
    expect(row?.seats).toHaveLength(1);
    expect(row?.seats[0]).toMatch(/^B2 · /);

    // Yinelenen onay yeni bilet kesmez.
    await approveTransfer(db, s.admin, { id });
    expect(await db.select().from(tickets).where(eq(tickets.eventId, s.target.event.id))).toHaveLength(6);
  });

  it("fiyat farkı aranmaz: yeni sipariş ödenmiş tutarı taşır, liste tutarı talepte görünür", async () => {
    const s = await scenario();
    await setFinalPrices(db, s.target.event.id, { standard: "250.00" });
    const { items } = await freeItems(s);
    const { id } = await request(s, items);
    const [row] = await db.select().from(ticketTransferRequests).where(eq(ticketTransferRequests.id, id));
    expect(row).toMatchObject({ sourceAmount: "300.00", targetAmount: "750.00" });

    const result = await approveTransfer(db, s.admin, { id });
    const [order] = await db.select().from(orders).where(eq(orders.id, result.orderId));
    expect(order?.totalAmount).toBe("300.00");
    const issued = await db.select().from(tickets).where(eq(tickets.orderId, result.orderId));
    expect(issued.map((t) => t.unitPrice)).toEqual(["100.00", "100.00", "100.00"]);
  });

  it("ret koltukları bırakır, biletler açık kalır ve yeni talep açılabilir", async () => {
    const s = await scenario();
    const { items } = await freeItems(s);
    const { id } = await request(s, items);

    await rejectTransfer(db, s.assistant, { id, note: "Talep geri çekildi" });

    const [row] = await db.select().from(ticketTransferRequests).where(eq(ticketTransferRequests.id, id));
    expect(row).toMatchObject({ status: "rejected", decisionNote: "Talep geri çekildi" });
    const [hold] = await db.select().from(orders).where(eq(orders.id, row!.targetOrderId));
    expect(hold?.status).toBe("expired");
    const open = await db
      .select()
      .from(tickets)
      .where(and(eq(tickets.orderId, s.source.order.orderId), eq(tickets.status, "open")));
    expect(open).toHaveLength(3);
    expect((await getTransferSeatMap(db, s.assistant, s.target.event.id)).tables.find((t) => t.label === "B2")?.freeSeatNos).toHaveLength(3);

    await expect(approveTransfer(db, s.admin, { id })).rejects.toMatchObject({ code: "conflict" });
    await expect(rejectTransfer(db, s.admin, { id })).rejects.toMatchObject({ code: "conflict" });
    await expect(request(s, items)).resolves.toMatchObject({ id: expect.any(String) });
  });

  it("eşzamanlı onay ve ret: müşteride hem açık hem yeni bilet kalmaz", async () => {
    const s = await scenario();
    const { items } = await freeItems(s);
    const { id } = await request(s, items);

    const [approved, rejected] = await Promise.allSettled([
      approveTransfer(db, s.admin, { id }),
      rejectTransfer(db, s.admin, { id }),
    ]);
    // Tam olarak biri kazanır.
    expect([approved.status, rejected.status].filter((x) => x === "fulfilled")).toHaveLength(1);

    const [row] = await db.select().from(ticketTransferRequests).where(eq(ticketTransferRequests.id, id));
    const source = await db.select().from(tickets).where(eq(tickets.orderId, s.source.order.orderId));
    const target = await db.select().from(tickets).where(eq(tickets.orderId, row!.targetOrderId));
    if (row!.status === "approved") {
      expect(source.every((t) => t.status === "transferred")).toBe(true);
      expect(target.every((t) => t.status === "issued")).toBe(true);
    } else {
      expect(row!.status).toBe("rejected");
      expect(source.every((t) => t.status === "open")).toBe(true);
      expect(target.some((t) => t.status === "issued")).toBe(false);
    }
  });

  it("yarıda kalmış onay (onaylandı ama hedef kesilmemiş) yeniden onayla tamamlanır", async () => {
    const s = await scenario();
    const { items } = await freeItems(s);
    const { id } = await request(s, items);
    await db.update(tickets).set({ status: "transferred" }).where(eq(tickets.orderId, s.source.order.orderId));
    await db.update(ticketTransferRequests).set({ status: "approved" }).where(eq(ticketTransferRequests.id, id));

    const result = await approveTransfer(db, s.admin, { id });
    const issued = await db.select().from(tickets).where(eq(tickets.orderId, result.orderId));
    expect(issued).toHaveLength(3);
    expect(issued.every((t) => t.status === "issued")).toBe(true);
  });

  it("hedef etkinlik iptal edilirse bekleyen talep onaylanamaz", async () => {
    const s = await scenario();
    const { items } = await freeItems(s);
    const { id } = await request(s, items);
    await cancelEvent(db, s.admin, { id: s.target.event.id, sales: "cancel" });

    await expect(approveTransfer(db, s.admin, { id })).rejects.toMatchObject({ code: "conflict" });
    const old = await db.select().from(tickets).where(eq(tickets.orderId, s.source.order.orderId));
    expect(old.every((t) => t.status === "open")).toBe(true);
  });
});
