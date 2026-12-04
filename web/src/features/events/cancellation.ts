import { and, asc, eq, inArray, sql } from "drizzle-orm";
import type { Db, Tx } from "@/db/client";
import { events, orders, reservations, tickets } from "@/db/schema";
import type { CancellationSummary, SalesDecision } from "@/domain/event-cancellation";
import { canTransitionEvent } from "@/domain/event-status";
import { ACTIVE_RESERVATION_STATUSES } from "@/domain/reservation-status";
import { ForbiddenError } from "@/features/auth/errors";
import { authorize } from "@/features/auth/policy";
import { inDepartment, isAdmin } from "@/features/auth/scope";
import type { Actor } from "@/features/auth/session";
import { publish } from "@/features/realtime/publish";
import { bumpTotalReservations, publishReservationChange } from "@/features/reservations/internal";
import { DomainError } from "@/lib/action";
import { EVENT_STATUS_LABELS } from "./labels";
import { recordStatusTransition } from "./status-history";
import type { EventRow } from "./service";

const NOT_FOUND = "Etkinlik bulunamadı";
const liveHold = sql`${orders.status} = 'pending' and ${orders.holdExpiresAt} > clock_timestamp()`;

/** Etkinlik iptali Entertainment yöneticisinin (ve Sistem Yöneticisinin) kararıdır; asistan ve üye iptal edemez. */
export function canCancelEvents(actor: Pick<Actor, "role" | "memberships">): boolean {
  return isAdmin(actor) || inDepartment(actor, "entertainment", ["manager"]);
}

function assertCanCancel(actor: Actor): void {
  authorize(actor, "events", "edit");
  if (!canCancelEvents(actor)) throw new ForbiddenError();
}

async function summarize(ex: Db | Tx, event: Pick<EventRow, "id" | "name" | "status">): Promise<CancellationSummary> {
  const [res] = await ex
    .select({
      count: sql<number>`count(*)::int`,
      guests: sql<number>`coalesce(sum(${reservations.guestCount}), 0)::int`,
    })
    .from(reservations)
    .where(and(eq(reservations.eventId, event.id), inArray(reservations.status, [...ACTIVE_RESERVATION_STATUSES])));

  const totals = await ex
    .select({
      currency: orders.currency,
      amount: sql<string>`sum(${orders.totalAmount})::text`,
      orders: sql<number>`count(*)::int`,
    })
    .from(orders)
    .where(and(eq(orders.eventId, event.id), eq(orders.status, "paid")))
    .groupBy(orders.currency)
    .orderBy(asc(orders.currency));

  const [issued] = await ex
    .select({ n: sql<number>`count(*)::int` })
    .from(tickets)
    .where(and(eq(tickets.eventId, event.id), eq(tickets.status, "issued")));

  const [held] = await ex
    .select({ n: sql<number>`count(*)::int` })
    .from(orders)
    .where(and(eq(orders.eventId, event.id), liveHold));

  const ticketCount = issued?.n ?? 0;
  return {
    eventId: event.id,
    eventName: event.name,
    cancellable: canTransitionEvent(event.status, "cancelled"),
    reservations: { count: res?.count ?? 0, guests: res?.guests ?? 0 },
    sales: {
      orders: totals.reduce((sum, row) => sum + row.orders, 0),
      tickets: ticketCount,
      totals: totals.map(({ currency, amount }) => ({ currency, amount })),
    },
    holds: held?.n ?? 0,
    decisionRequired: ticketCount > 0,
  };
}

/** İptal öncesi yöneticiye gösterilen özet: etkilenecek rezervasyonlar, satışlar ve tutmalar. */
export async function getCancellationSummary(db: Db, actor: Actor, eventId: string): Promise<CancellationSummary> {
  assertCanCancel(actor);
  const [event] = await db
    .select({ id: events.id, name: events.name, status: events.status })
    .from(events)
    .where(eq(events.id, eventId));
  if (!event) throw new DomainError("not_found", NOT_FOUND);
  return summarize(db, event);
}

/**
 * Etkinliği iptal eder. Aktif rezervasyonlar iptal edilir, ödenmemiş tutmalar bırakılır; satılmış bilet varsa
 * `sales` kararı zorunludur. Hepsi tek işlemdir: herhangi bir adım başarısızsa etkinlik de iptal edilmez.
 * Kilit sırası sistem geneliyle aynıdır: etkinlik → sipariş → bilet, ardından rezervasyonlar.
 */
export async function cancelEvent(
  db: Db,
  actor: Actor,
  input: { id: string; sales?: SalesDecision },
): Promise<EventRow> {
  assertCanCancel(actor);
  return db.transaction(async (tx) => {
    const [locked] = await tx.select().from(events).where(eq(events.id, input.id)).for("update");
    if (!locked) throw new DomainError("not_found", NOT_FOUND);
    if (!canTransitionEvent(locked.status, "cancelled")) {
      throw new DomainError("conflict", `"${EVENT_STATUS_LABELS[locked.status]}" durumundaki etkinlik iptal edilemez`);
    }

    const eventOrders = await tx
      .select({ id: orders.id, status: orders.status })
      .from(orders)
      .where(and(eq(orders.eventId, locked.id), inArray(orders.status, ["pending", "paid"])))
      .orderBy(asc(orders.id))
      .for("update");
    const pendingIds = eventOrders.filter((o) => o.status === "pending").map((o) => o.id);
    const paidIds = eventOrders.filter((o) => o.status === "paid").map((o) => o.id);

    if (paidIds.length > 0 && input.sales === undefined) {
      throw new DomainError("conflict", "Satışı yapılmış etkinlikte biletler için karar verilmelidir");
    }

    if (pendingIds.length > 0) {
      await tx.update(orders).set({ status: "expired" }).where(inArray(orders.id, pendingIds));
      await tx
        .update(tickets)
        .set({ status: "expired", seatSlotId: null })
        .where(and(inArray(tickets.orderId, pendingIds), eq(tickets.status, "held")));
    }

    if (paidIds.length > 0) {
      if (input.sales === "cancel") {
        await tx.update(orders).set({ status: "cancelled" }).where(inArray(orders.id, paidIds));
      }
      await tx
        .update(tickets)
        .set({ status: input.sales === "cancel" ? "cancelled" : "open", seatSlotId: null })
        .where(and(inArray(tickets.orderId, paidIds), eq(tickets.status, "issued")));
    }

    const cancelledReservations = await tx
      .update(reservations)
      .set({ status: "cancelled" })
      .where(and(eq(reservations.eventId, locked.id), inArray(reservations.status, [...ACTIVE_RESERVATION_STATUSES])))
      .returning({ customerId: reservations.customerId });
    for (const row of cancelledReservations) await bumpTotalReservations(tx, row.customerId, -1);
    if (cancelledReservations.length > 0) await publishReservationChange(tx, locked.id);

    const [row] = await tx
      .update(events)
      .set({ status: "cancelled", updatedAt: new Date() })
      .where(eq(events.id, locked.id))
      .returning();
    if (!row) throw new DomainError("not_found", NOT_FOUND);
    await recordStatusTransition(tx, { eventId: row.id, from: locked.status, to: "cancelled", actorId: actor.id });
    await publish(tx, { type: "stage.changed", eventId: row.id });
    return row;
  });
}
