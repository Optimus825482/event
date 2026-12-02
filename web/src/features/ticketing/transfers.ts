import { randomUUID } from "node:crypto";
import { and, asc, desc, eq, gt, inArray, ne, sql } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import type { Db } from "@/db/client";
import {
  eventTables,
  events,
  orders,
  tableSeatSlots,
  ticketTransferRequests,
  tickets,
  users,
  type TransferStatus,
} from "@/db/schema";
import { wholeOnlyOf, type SaleCategory, type SaleMode } from "@/domain/seating";
import { ForbiddenError } from "@/features/auth/errors";
import { authorize } from "@/features/auth/policy";
import { inDepartment, isAdmin } from "@/features/auth/scope";
import type { Actor } from "@/features/auth/session";
import { visibleInPanels } from "@/features/demo/flag";
import { getSeatPrices } from "@/features/seating/prices";
import { getSaleSettings } from "@/features/seating/settings-service";
import { DomainError } from "@/lib/action";
import { byLabel } from "@/lib/compare";
import { logError } from "@/lib/log";
import { pgCodeOf } from "@/lib/pg-error";
import { sendOrderEmail } from "./eticket-mail";
import { createHold, payOrder, releaseHold, SalesError, type HoldItem } from "./orders-service";
import type { PaymentProvider } from "./payment/provider";

/**
 * Açık biletlerin başka bir etkinliğe aktarımı. Talebi Entertainment yöneticisi ya da asistanı açar ve koltukları
 * seçer; koltuklar hedef etkinlikte karar verilene dek tutulur. Sistem Yöneticisi onaylayınca hedefte yeni sipariş
 * ve biletler kesilir (yeni PNR ve QR), kaynak biletler `transferred` olur. Fiyat farkı aranmaz: yeni sipariş
 * ödenmiş tutarı taşır, hedefin liste tutarı yalnızca talepte gösterilir.
 */

/** Tutma, karar verilene dek süresi dolmasın diye bu kadar uzatılır. */
const TRANSFER_HOLD_DAYS = 60;

const MSG = {
  orderNotFound: "Sipariş bulunamadı",
  requestNotFound: "Aktarım talebi bulunamadı",
  noOpenTickets: "Bu siparişte aktarılacak açık bilet yok",
  pendingExists: "Bu sipariş için bekleyen bir aktarım talebi var",
  sameEvent: "Bilet iptal edilen etkinliğin kendisine aktarılamaz",
  currencyMismatch: "Hedef etkinliğin para birimi biletin para biriminden farklı",
  alreadyRejected: "Reddedilmiş talep onaylanamaz; yeni talep açın",
  alreadyDecided: "Bu talep için daha önce karar verilmiş",
  holdGone: "Hedef etkinlikte tutulan koltuklar artık geçerli değil; talebi reddedip yeniden açın",
  ticketsChanged: "Siparişin açık biletleri talep açıldıktan sonra değişmiş; talebi reddedip yeniden açın",
} as const;

/** Ödeme daha önce alınmıştır; aktarımda sağlayıcı yalnızca bilet kesimini onaylar. */
const transferProvider: PaymentProvider = {
  id: "transfer",
  isDemo: false,
  async start() {
    return { outcome: "approved", providerRef: `transfer-${randomUUID()}` };
  },
};

type Who = Pick<Actor, "role" | "memberships">;

/** Talebi Entertainment yöneticisi ve asistanı (ve Sistem Yöneticisi) açar. */
export function canRequestTransfer(actor: Who): boolean {
  return isAdmin(actor) || inDepartment(actor, "entertainment", ["manager", "assistant"]);
}

/** Aktarımı yalnızca Sistem Yöneticisi onaylar. */
export function canApproveTransfer(actor: Who): boolean {
  return isAdmin(actor);
}

function assertRequester(actor: Actor): void {
  authorize(actor, "ticketing", "view");
  if (!canRequestTransfer(actor)) throw new ForbiddenError();
}

export type TransferSource = {
  orderId: string;
  pnr: string | null;
  buyerName: string;
  buyerEmail: string | null;
  eventId: string;
  eventName: string;
  currency: string;
  ticketCount: number;
  /** Açık biletlerin ödenmiş toplamı. */
  amount: string;
  hasPendingRequest: boolean;
};

async function loadSource(db: Db, orderId: string) {
  const [order] = await db
    .select({
      id: orders.id,
      status: orders.status,
      pnr: orders.pnr,
      eventId: orders.eventId,
      eventName: events.name,
      currency: orders.currency,
      firstName: orders.buyerFirstName,
      lastName: orders.buyerLastName,
      email: orders.buyerEmail,
      phone: orders.buyerPhone,
    })
    .from(orders)
    .innerJoin(events, eq(events.id, orders.eventId))
    .where(eq(orders.id, orderId));
  if (!order || order.status !== "paid") throw new DomainError("not_found", MSG.orderNotFound);
  const open = await db
    .select({ id: tickets.id, unitPrice: tickets.unitPrice })
    .from(tickets)
    .where(and(eq(tickets.orderId, orderId), eq(tickets.status, "open")))
    .orderBy(asc(tickets.id));
  const [sum] = await db
    .select({ amount: sql<string>`coalesce(sum(${tickets.unitPrice}), 0)::numeric(12,2)::text` })
    .from(tickets)
    .where(and(eq(tickets.orderId, orderId), eq(tickets.status, "open")));
  return { order, open, amount: sum?.amount ?? "0.00" };
}

async function hasPending(db: Db, orderId: string): Promise<boolean> {
  const [row] = await db
    .select({ id: ticketTransferRequests.id })
    .from(ticketTransferRequests)
    .where(and(eq(ticketTransferRequests.sourceOrderId, orderId), eq(ticketTransferRequests.status, "pending")));
  return row !== undefined;
}

/** Aktarım ekranının kaynak özeti. */
export async function getTransferSource(db: Db, actor: Actor, orderId: string): Promise<TransferSource> {
  assertRequester(actor);
  const { order, open, amount } = await loadSource(db, orderId);
  return {
    orderId: order.id,
    pnr: order.pnr,
    buyerName: `${order.firstName ?? ""} ${order.lastName ?? ""}`.trim(),
    buyerEmail: order.email,
    eventId: order.eventId,
    eventName: order.eventName,
    currency: order.currency,
    ticketCount: open.length,
    amount,
    hasPendingRequest: await hasPending(db, orderId),
  };
}

export type TransferTarget = { eventId: string; name: string; startsAt: Date };

/** Aktarılabilecek etkinlikler: satışta, yayında ve henüz başlamamış olanlar. */
export async function listTransferTargets(db: Db, actor: Actor, excludeEventId: string): Promise<TransferTarget[]> {
  assertRequester(actor);
  return db
    .select({ eventId: events.id, name: events.name, startsAt: events.startsAt })
    .from(events)
    .where(
      and(
        eq(events.planningStage, "on_sale"),
        inArray(events.status, ["published", "active"]),
        gt(events.startsAt, sql`clock_timestamp()`),
        ne(events.id, excludeEventId),
        visibleInPanels(),
      ),
    )
    .orderBy(asc(events.startsAt), asc(events.name));
}

export type TransferSeatMap = {
  eventId: string;
  saleMode: SaleMode;
  currency: string;
  tables: {
    tableId: string;
    label: string;
    category: SaleCategory;
    /** Liste fiyatı; fiyatı girilmemiş kategoride `null` (satılamaz). */
    price: string | null;
    seats: number;
    freeSeatNos: number[];
    /** Masa yalnızca bütün olarak alınabilir (masa satışı, paylaşımsız masa ya da loca). */
    wholeOnly: boolean;
  }[];
};

/** Hedef etkinliğin online masaları ve boş koltukları (anlık; son söz talep açılırken tutmadadır). */
export async function getTransferSeatMap(db: Db, actor: Actor, eventId: string): Promise<TransferSeatMap> {
  assertRequester(actor);
  const settings = await getSaleSettings(db, eventId);
  const prices = await getSeatPrices(db, eventId);
  const tableRows = await db
    .select({
      id: eventTables.id,
      label: eventTables.label,
      category: eventTables.saleCategory,
      isLoca: eventTables.isLoca,
    })
    .from(eventTables)
    .where(and(eq(eventTables.eventId, eventId), eq(eventTables.allocation, "online")));
  const slotRows =
    tableRows.length === 0
      ? []
      : await db
          .select({
            tableId: tableSeatSlots.tableId,
            seatNo: tableSeatSlots.seatNo,
            // Tek tablolu seçimde Drizzle sütunları tablo adı olmadan yazar; alt sorguda belirsiz kalmasın diye adlar açık.
            taken: sql<boolean>`exists (select 1 from tickets t where t.seat_slot_id = "table_seat_slots"."id" and t.status in ('held', 'issued'))`,
          })
          .from(tableSeatSlots)
          .where(
            inArray(
              tableSeatSlots.tableId,
              tableRows.map((t) => t.id),
            ),
          )
          .orderBy(asc(tableSeatSlots.seatNo));
  return {
    eventId,
    saleMode: settings.saleMode,
    currency: settings.currency,
    tables: tableRows
      .map((t) => {
        const slots = slotRows.filter((s) => s.tableId === t.id);
        return {
          tableId: t.id,
          label: t.label,
          category: t.category,
          price: prices[t.category].finalPrice,
          seats: slots.length,
          freeSeatNos: slots.filter((s) => !s.taken).map((s) => s.seatNo),
          wholeOnly: wholeOnlyOf({ saleMode: settings.saleMode, sharedTables: settings.sharedTables, isLoca: t.isLoca }),
        };
      })
      .sort((a, b) => byLabel(a.label, b.label)),
  };
}

export type RequestTransferInput = { orderId: string; eventId: string; items: HoldItem[]; note?: string | undefined };

/**
 * Aktarım talebi açar: siparişin tüm açık biletleri için hedef etkinlikte koltuk tutar. Koltuk kuralları (bütün
 * masa, tek koltuk bırakmama, sipariş sınırı) normal satışla aynı yoldan (`createHold`) denetlenir.
 */
export async function requestTransfer(db: Db, actor: Actor, input: RequestTransferInput): Promise<{ id: string }> {
  assertRequester(actor);
  const { order, open, amount } = await loadSource(db, input.orderId);
  if (open.length === 0) throw new DomainError("conflict", MSG.noOpenTickets);
  if (order.eventId === input.eventId) throw new DomainError("conflict", MSG.sameEvent);
  if (await hasPending(db, order.id)) throw new DomainError("conflict", MSG.pendingExists);
  const seatCount = input.items.reduce((sum, item) => sum + item.quantity, 0);
  if (seatCount !== open.length) {
    throw new DomainError("invalid", `Siparişteki ${open.length} açık bilet için ${open.length} koltuk seçilmelidir`);
  }
  const settings = await getSaleSettings(db, input.eventId);
  if (settings.currency !== order.currency) throw new DomainError("conflict", MSG.currencyMismatch);

  const hold = await createHold(
    db,
    { eventId: input.eventId, items: input.items, clientKey: randomUUID() },
    { provider: transferProvider, skipPendingCap: true },
  );
  try {
    return await db.transaction(async (tx) => {
      await tx
        .update(orders)
        .set({
          holdExpiresAt: sql`clock_timestamp() + make_interval(days => ${TRANSFER_HOLD_DAYS})`,
          // Fark aranmaz: yeni sipariş, aktarılan biletlerin ödenmiş tutarını taşır.
          totalAmount: amount,
        })
        .where(eq(orders.id, hold.orderId));
      const held = await tx
        .select({ id: tickets.id })
        .from(tickets)
        .where(and(eq(tickets.orderId, hold.orderId), eq(tickets.status, "held")))
        .orderBy(asc(tickets.id));
      for (const [i, ticket] of held.entries()) {
        const source = open[i];
        if (source) await tx.update(tickets).set({ unitPrice: source.unitPrice }).where(eq(tickets.id, ticket.id));
      }
      const [row] = await tx
        .insert(ticketTransferRequests)
        .values({
          sourceOrderId: order.id,
          targetOrderId: hold.orderId,
          targetEventId: input.eventId,
          ticketCount: open.length,
          sourceAmount: amount,
          targetAmount: hold.total,
          currency: order.currency,
          note: input.note?.trim() || null,
          requestedBy: actor.id,
        })
        .returning({ id: ticketTransferRequests.id });
      if (!row) throw new Error("Aktarım talebi yazılamadı");
      return row;
    });
  } catch (error) {
    // Talep yazılamadıysa tutulan koltuklar hemen bırakılır.
    await releaseHold(db, hold.orderId).catch((e: unknown) => logError("ticketing.transfer.release", e));
    if (pgCodeOf(error) === "23505") throw new DomainError("conflict", MSG.pendingExists);
    throw error;
  }
}

/**
 * Talebi onaylar: hedef siparişin biletlerini keser, kaynak biletleri `transferred` yapar ve müşteriye yeni
 * e-bileti gönderir. Yinelenen onay aynı sonucu döner. E-posta gönderilemezse aktarım yine tamamlanır.
 */
export async function approveTransfer(
  db: Db,
  actor: Actor,
  input: { id: string },
): Promise<{ id: string; orderId: string; eventId: string; emailSent: boolean }> {
  authorize(actor, "ticketing", "view");
  if (!canApproveTransfer(actor)) throw new ForbiddenError();
  const [request] = await db.select().from(ticketTransferRequests).where(eq(ticketTransferRequests.id, input.id));
  if (!request) throw new DomainError("not_found", MSG.requestNotFound);
  if (request.status === "rejected") throw new DomainError("conflict", MSG.alreadyRejected);
  const done = { id: request.id, orderId: request.targetOrderId, eventId: request.targetEventId };
  const targetPaid = async () => {
    const [target] = await db.select({ status: orders.status }).from(orders).where(eq(orders.id, request.targetOrderId));
    return target?.status === "paid";
  };
  // Yinelenen onay yeni bilet kesmez. Onaylanmış ama hedefi kesilmemiş talep (yarıda kalmış onay) aşağıda tamamlanır.
  if (request.status === "approved" && (await targetPaid())) return { ...done, emailSent: false };

  const { order } = await loadSource(db, request.sourceOrderId);
  const email = order.email;
  if (!email) throw new DomainError("conflict", MSG.orderNotFound);

  // Önce karar sahiplenilir: talep satırı kilitliyken "onaylandı" yazılır ve kaynak biletler aktarıldı yapılır.
  // Böylece eşzamanlı ret ya da ikinci onay hedef biletler kesilmeden önce durur; aynı müşteride hem açık hem
  // yeni bilet kalamaz.
  const claimed = await db.transaction(async (tx) => {
    const [locked] = await tx
      .select({ status: ticketTransferRequests.status })
      .from(ticketTransferRequests)
      .where(eq(ticketTransferRequests.id, request.id))
      .for("update");
    if (!locked) throw new DomainError("not_found", MSG.requestNotFound);
    if (locked.status === "rejected") throw new DomainError("conflict", MSG.alreadyRejected);
    if (locked.status === "approved") return false;
    const moved = await tx
      .update(tickets)
      .set({ status: "transferred" })
      .where(and(eq(tickets.orderId, request.sourceOrderId), eq(tickets.status, "open")))
      .returning({ id: tickets.id });
    if (moved.length !== request.ticketCount) throw new DomainError("conflict", MSG.ticketsChanged);
    await tx
      .update(ticketTransferRequests)
      .set({ status: "approved", decidedBy: actor.id, decidedAt: new Date() })
      .where(eq(ticketTransferRequests.id, request.id));
    return true;
  });
  // Başka bir onay aynı anda sahiplendiyse ve hedefi kestiyse yapılacak iş kalmadı.
  if (!claimed && (await targetPaid())) return { ...done, emailSent: false };

  try {
    await payOrder(
      db,
      request.targetOrderId,
      {
        buyer: {
          firstName: order.firstName ?? "",
          lastName: order.lastName ?? "",
          email,
          ...(order.phone ? { phone: order.phone } : {}),
        },
        acceptTerms: true,
        payment: { provider: "transfer" },
      },
      { provider: transferProvider },
    );
  } catch (error) {
    // Hedef kesilemedi (tutma düşmüş, etkinlik iptal): sahiplenme geri alınır, biletler yeniden açık bilettir.
    if (claimed) {
      await db.transaction(async (tx) => {
        const [locked] = await tx
          .select({ status: ticketTransferRequests.status })
          .from(ticketTransferRequests)
          .where(eq(ticketTransferRequests.id, request.id))
          .for("update");
        if (locked?.status !== "approved") return;
        await tx
          .update(tickets)
          .set({ status: "open" })
          .where(and(eq(tickets.orderId, request.sourceOrderId), eq(tickets.status, "transferred")));
        await tx
          .update(ticketTransferRequests)
          .set({ status: "pending", decidedBy: null, decidedAt: null })
          .where(eq(ticketTransferRequests.id, request.id));
      });
    }
    if (error instanceof SalesError) throw new DomainError("conflict", MSG.holdGone);
    throw error;
  }

  let emailSent = false;
  try {
    await sendOrderEmail(db, request.targetOrderId);
    emailSent = true;
  } catch (error) {
    logError("ticketing.transfer.eticket", error);
  }
  return { ...done, emailSent };
}

/**
 * Talebi reddeder ya da geri çeker: tutulan koltuklar bırakılır, biletler açık kalır. Sistem Yöneticisi reddeder;
 * talebi açabilenler de geri çekebilir.
 */
export async function rejectTransfer(db: Db, actor: Actor, input: { id: string; note?: string | undefined }): Promise<{ id: string }> {
  assertRequester(actor);
  const targetOrderId = await db.transaction(async (tx) => {
    const [locked] = await tx
      .select({ status: ticketTransferRequests.status, targetOrderId: ticketTransferRequests.targetOrderId })
      .from(ticketTransferRequests)
      .where(eq(ticketTransferRequests.id, input.id))
      .for("update");
    if (!locked) throw new DomainError("not_found", MSG.requestNotFound);
    if (locked.status !== "pending") throw new DomainError("conflict", MSG.alreadyDecided);
    await tx
      .update(ticketTransferRequests)
      .set({ status: "rejected", decidedBy: actor.id, decidedAt: new Date(), decisionNote: input.note?.trim() || null })
      .where(eq(ticketTransferRequests.id, input.id));
    return locked.targetOrderId;
  });
  // Onay kararı talep satırı kilitliyken sahiplenildiğinden reddedilen talebin hedefi kesilmiş olamaz; yine de
  // kesilmişse sessizce geçilmez, tutarsızlık hata olarak görünür.
  await releaseHold(db, targetOrderId).catch((error: unknown) => {
    if (error instanceof SalesError && error.salesCode !== "already_paid") return;
    throw error;
  });
  return { id: input.id };
}

export type TransferRequestRow = {
  id: string;
  status: TransferStatus;
  ticketCount: number;
  sourceAmount: string;
  targetAmount: string;
  currency: string;
  note: string | null;
  decisionNote: string | null;
  buyerName: string;
  sourcePnr: string | null;
  sourceEventName: string;
  targetEventId: string;
  targetEventName: string;
  targetStartsAt: Date;
  targetOrderId: string;
  /** Onaylanınca kesilen yeni siparişin PNR'ı. */
  targetPnr: string | null;
  /** Seçilen koltuklar: "B1 · 3, 4" biçiminde masa başına. */
  seats: string[];
  requestedBy: string | null;
  decidedBy: string | null;
  createdAt: Date;
  decidedAt: Date | null;
};

/** Aktarım talepleri: bekleyenler önce, sonra en yeni karar. En çok 100 satır. */
export async function listTransferRequests(db: Db, actor: Actor): Promise<TransferRequestRow[]> {
  assertRequester(actor);
  const source = alias(orders, "source_order");
  const target = alias(orders, "target_order");
  const sourceEvent = alias(events, "source_event");
  const targetEvent = alias(events, "target_event");
  const requester = alias(users, "requester");
  const decider = alias(users, "decider");
  const rows = await db
    .select({
      id: ticketTransferRequests.id,
      status: ticketTransferRequests.status,
      ticketCount: ticketTransferRequests.ticketCount,
      sourceAmount: ticketTransferRequests.sourceAmount,
      targetAmount: ticketTransferRequests.targetAmount,
      currency: ticketTransferRequests.currency,
      note: ticketTransferRequests.note,
      decisionNote: ticketTransferRequests.decisionNote,
      firstName: source.buyerFirstName,
      lastName: source.buyerLastName,
      sourcePnr: source.pnr,
      sourceEventName: sourceEvent.name,
      targetEventId: ticketTransferRequests.targetEventId,
      targetEventName: targetEvent.name,
      targetStartsAt: targetEvent.startsAt,
      targetOrderId: ticketTransferRequests.targetOrderId,
      targetPnr: target.pnr,
      requestedBy: requester.username,
      decidedBy: decider.username,
      createdAt: ticketTransferRequests.createdAt,
      decidedAt: ticketTransferRequests.decidedAt,
    })
    .from(ticketTransferRequests)
    .innerJoin(source, eq(source.id, ticketTransferRequests.sourceOrderId))
    .innerJoin(target, eq(target.id, ticketTransferRequests.targetOrderId))
    .innerJoin(sourceEvent, eq(sourceEvent.id, source.eventId))
    .innerJoin(targetEvent, eq(targetEvent.id, ticketTransferRequests.targetEventId))
    .leftJoin(requester, eq(requester.id, ticketTransferRequests.requestedBy))
    .leftJoin(decider, eq(decider.id, ticketTransferRequests.decidedBy))
    .orderBy(sql`(${ticketTransferRequests.status} = 'pending') desc`, desc(ticketTransferRequests.createdAt))
    .limit(100);
  if (rows.length === 0) return [];

  const seatRows = await db
    .select({ orderId: tickets.orderId, label: eventTables.label, seatNo: tableSeatSlots.seatNo })
    .from(tickets)
    .innerJoin(eventTables, eq(eventTables.id, tickets.tableId))
    .leftJoin(tableSeatSlots, eq(tableSeatSlots.id, tickets.seatSlotId))
    .where(
      inArray(
        tickets.orderId,
        rows.map((r) => r.targetOrderId),
      ),
    )
    .orderBy(asc(tableSeatSlots.seatNo));
  const seatsByOrder = new Map<string, Map<string, number[]>>();
  for (const s of seatRows) {
    const tables = seatsByOrder.get(s.orderId) ?? new Map<string, number[]>();
    const nos = tables.get(s.label) ?? [];
    if (s.seatNo !== null) nos.push(s.seatNo);
    tables.set(s.label, nos);
    seatsByOrder.set(s.orderId, tables);
  }

  return rows.map(({ firstName, lastName, ...row }) => ({
    ...row,
    buyerName: `${firstName ?? ""} ${lastName ?? ""}`.trim(),
    seats: [...(seatsByOrder.get(row.targetOrderId) ?? new Map<string, number[]>()).entries()]
      .sort(([a], [b]) => byLabel(a, b))
      .map(([label, nos]) => (nos.length > 0 ? `${label} · ${nos.join(", ")}` : label)),
  }));
}
