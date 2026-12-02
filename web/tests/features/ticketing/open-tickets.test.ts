import { eq } from "drizzle-orm";
import { beforeEach, describe, expect, it } from "vitest";
import { db } from "@/db/client";
import { tickets } from "@/db/schema";
import { ForbiddenError } from "@/features/auth/errors";
import { listOpenTickets } from "@/features/ticketing/open-tickets";
import { managerActor, noAccessActor } from "../../helpers/actors";
import { truncateAll } from "../../helpers/db";
import { ticketedEvent } from "../../helpers/door";

const actor = managerActor("entertainment");
const ece = { firstName: "Ece", lastName: "Aksoy", email: "ece@example.com" };

async function openAll(orderId: string) {
  await db.update(tickets).set({ status: "open", seatSlotId: null }).where(eq(tickets.orderId, orderId));
}

describe("listOpenTickets", () => {
  beforeEach(async () => {
    await truncateAll();
  });

  it("açık bileti olan siparişi bilet sayısı, tutar ve etkinlik adıyla listeler", async () => {
    const { event, order, buyer } = await ticketedEvent();
    await openAll(order.orderId);

    const list = await listOpenTickets(db, actor);

    expect(list.truncated).toBe(false);
    expect(list.rows).toHaveLength(1);
    expect(list.rows[0]).toMatchObject({
      orderId: order.orderId,
      pnr: order.pnr,
      buyerEmail: buyer.email,
      eventId: event.id,
      eventName: event.name,
      ticketCount: 3,
      amount: "300.00",
      currency: "TRY",
    });
    expect(list.rows[0]?.openedAt).toBeInstanceOf(Date);
    expect(list.rows[0]?.eventStartsAt).toBeInstanceOf(Date);
    expect(list.ticketCount).toBe(3);
    expect(list.totals).toEqual([{ currency: "TRY", amount: "300.00" }]);
  });

  it("açık bileti olmayan sipariş listelenmez; yalnızca açık biletler sayılır", async () => {
    const plain = await ticketedEvent();
    expect((await listOpenTickets(db, actor)).rows).toHaveLength(0);

    const partial = await ticketedEvent({ buyer: ece });
    await db
      .update(tickets)
      .set({ status: "open", seatSlotId: null })
      .where(eq(tickets.id, partial.tickets[0]!.ticketId));

    const list = await listOpenTickets(db, actor);
    expect(list.rows.map((r) => r.orderId)).toEqual([partial.order.orderId]);
    expect(list.rows.map((r) => r.orderId)).not.toContain(plain.order.orderId);
    expect(list.rows[0]).toMatchObject({ ticketCount: 1, amount: "100.00" });
    expect(list.ticketCount).toBe(1);
  });

  it("PNR ve etkinlik adıyla aranır", async () => {
    const a = await ticketedEvent();
    await openAll(a.order.orderId);
    const b = await ticketedEvent({ buyer: ece });
    await openAll(b.order.orderId);
    expect((await listOpenTickets(db, actor)).rows).toHaveLength(2);

    const byPnr = await listOpenTickets(db, actor, { search: a.order.pnr! });
    expect(byPnr.rows.map((r) => r.orderId)).toEqual([a.order.orderId]);
    expect(byPnr.ticketCount).toBe(3);

    const byEvent = await listOpenTickets(db, actor, { search: b.event.name });
    expect(byEvent.rows.map((r) => r.orderId)).toContain(b.order.orderId);

    const none = await listOpenTickets(db, actor, { search: "yok-boyle-bir-sey" });
    expect(none.rows).toEqual([]);
    expect(none.totals).toEqual([]);
  });

  it("ticketing:view izni olmayan aktör için ForbiddenError fırlatır", async () => {
    await expect(listOpenTickets(db, noAccessActor())).rejects.toBeInstanceOf(ForbiddenError);
  });
});
