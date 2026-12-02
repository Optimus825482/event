import { visibleInPanels } from "@/features/demo/flag";
import { and, desc, eq, ilike, or, sql, type SQL } from "drizzle-orm";
import { foldedLike } from "@/db/folded-like";
import type { Db, Tx } from "@/db/client";
import { events, orders, tickets } from "@/db/schema";
import { authorize } from "@/features/auth/policy";
import type { Actor } from "@/features/auth/session";
import { escapeLike } from "@/lib/identifiers";

type Executor = Db | Tx;

/** Varsayılan ve azami sipariş sayısı; aşılırsa `truncated` bildirilir. */
export const OPEN_TICKET_LIST_LIMIT = 200;

export type OpenTicketRow = {
  orderId: string;
  pnr: string;
  buyerName: string;
  buyerEmail: string;
  buyerPhone: string | null;
  /** İptal edilen (biletin özgün) etkinliği. */
  eventId: string;
  eventName: string;
  eventStartsAt: Date;
  /** Yalnızca açık biletler. */
  ticketCount: number;
  /** Açık biletlerin birim fiyat toplamı (ondalık metin). */
  amount: string;
  currency: string;
  /** Biletlerin en son açığa alındığı an. */
  openedAt: Date;
};

export type OpenTicketList = {
  rows: OpenTicketRow[];
  truncated: boolean;
  /** Eşleşen tüm açık biletlerin para birimine göre değeri. */
  totals: { currency: string; amount: string }[];
  ticketCount: number;
};

/** PNR, e-posta, ad soyad ya da özgün etkinlik adı; `XXXX-XXXX` biçimindeki PNR tiresiz de eşleşir. */
function searchCondition(term: string): SQL | undefined {
  const pattern = `%${escapeLike(term)}%`;
  const conditions: (SQL | undefined)[] = [
    ilike(orders.pnr, pattern),
    ilike(orders.buyerEmail, pattern),
    foldedLike(sql`concat_ws(' ', ${orders.buyerFirstName}, ${orders.buyerLastName})`, pattern),
    foldedLike(events.name, pattern),
  ];
  const compact = term.replace(/[^0-9a-z]/gi, "");
  if (compact !== "" && compact !== term) conditions.push(ilike(orders.pnr, `%${escapeLike(compact)}%`));
  return or(...conditions);
}

/**
 * Açık biletler: etkinliği iptal edilmiş, ödenmiş siparişlerin başka etkinliğe aktarılmayı bekleyen biletleri.
 * Açık bileti olan her sipariş tek satırdır; en son açığa alınan önce gelir. Tutarlar SQL'de `numeric`
 * olarak toplanır. Demo etkinlikler yalnızca demo anahtarı açıkken listelenir. `ticketing:view` ister.
 */
export async function listOpenTickets(
  db: Executor,
  actor: Actor,
  options: { search?: string; limit?: number } = {},
): Promise<OpenTicketList> {
  authorize(actor, "ticketing", "view");
  const limit = Math.min(Math.max(1, options.limit ?? OPEN_TICKET_LIST_LIMIT), OPEN_TICKET_LIST_LIMIT);
  const term = options.search?.trim() ?? "";

  const match = term === "" ? undefined : searchCondition(term);
  const where = and(eq(tickets.status, "open"), eq(orders.status, "paid"), visibleInPanels(), match);
  const openedAt = sql<Date>`max(${tickets.updatedAt})`.mapWith(tickets.updatedAt);

  const grouped = await db
    .select({
      orderId: orders.id,
      pnr: sql<string>`coalesce(${orders.pnr}, '')`,
      buyerName: sql<string>`concat_ws(' ', ${orders.buyerFirstName}, ${orders.buyerLastName})`,
      buyerEmail: sql<string>`coalesce(${orders.buyerEmail}, '')`,
      buyerPhone: sql<string | null>`nullif(btrim(${orders.buyerPhone}), '')`,
      eventId: events.id,
      eventName: events.name,
      eventStartsAt: events.startsAt,
      ticketCount: sql<number>`count(*)::int`,
      amount: sql<string>`sum(${tickets.unitPrice})::numeric(14,2)::text`,
      currency: orders.currency,
      openedAt,
    })
    .from(tickets)
    .innerJoin(orders, eq(orders.id, tickets.orderId))
    .innerJoin(events, eq(events.id, orders.eventId))
    .where(where)
    .groupBy(orders.id, events.id)
    .orderBy(desc(openedAt), orders.id)
    .limit(limit + 1);

  const sums = await db
    .select({
      currency: orders.currency,
      amount: sql<string>`sum(${tickets.unitPrice})::numeric(14,2)::text`,
      ticketCount: sql<number>`count(*)::int`,
    })
    .from(tickets)
    .innerJoin(orders, eq(orders.id, tickets.orderId))
    .innerJoin(events, eq(events.id, orders.eventId))
    .where(where)
    .groupBy(orders.currency)
    .orderBy(orders.currency);

  return {
    rows: grouped.slice(0, limit).map((r) => ({ ...r, buyerName: r.buyerName.trim() })),
    truncated: grouped.length > limit,
    totals: sums.map((s) => ({ currency: s.currency, amount: s.amount })),
    ticketCount: sums.reduce((n, s) => n + s.ticketCount, 0),
  };
}
