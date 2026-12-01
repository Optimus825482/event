import { visibleInPanels } from "@/features/demo/flag";
import { and, desc, eq, ilike, inArray, isNotNull, or, sql, type SQL } from "drizzle-orm";
import { foldedLike } from "@/db/folded-like";
import type { Db, Tx } from "@/db/client";
import { events, orders, tickets } from "@/db/schema";
import { authorize } from "@/features/auth/policy";
import type { Actor } from "@/features/auth/session";
import { escapeLike } from "@/lib/identifiers";

type Executor = Db | Tx;

/** Varsayılan ve azami alıcı sayısı; aşılırsa `truncated` bildirilir. */
export const BUYER_LIST_LIMIT = 200;

export type BuyerRow = {
  /** Küçük harfe çevrilmiş e-posta; alıcının kimliğidir. */
  email: string;
  /** Son siparişteki ad soyad. */
  name: string;
  /** En son bildirilen telefon; hiç verilmediyse `null`. */
  phone: string | null;
  orderCount: number;
  /** Kesilmiş bilet (kişi) sayısı. */
  ticketCount: number;
  /** Para birimine göre toplam ödeme. */
  totals: { currency: string; amount: string }[];
  lastOrder: { orderId: string; eventId: string; eventName: string; pnr: string; paidAt: Date };
};

export type BuyerList = { rows: BuyerRow[]; truncated: boolean };

/** Ad, soyad, "ad soyad", e-posta ya da PNR; `XXXX-XXXX` biçimindeki PNR tiresiz de eşleşir. */
function searchCondition(term: string): SQL | undefined {
  const pattern = `%${escapeLike(term)}%`;
  const conditions: (SQL | undefined)[] = [
    ilike(orders.pnr, pattern),
    ilike(orders.buyerEmail, pattern),
    foldedLike(sql`concat_ws(' ', ${orders.buyerFirstName}, ${orders.buyerLastName})`, pattern),
  ];
  const compact = term.replace(/[^0-9a-z]/gi, "");
  if (compact !== "" && compact !== term) conditions.push(ilike(orders.pnr, `%${escapeLike(compact)}%`));
  return or(...conditions);
}

/**
 * Satış sitesinden bilet alan kişiler: ödenmiş siparişler alıcı e-postasına (küçük harf) göre toplanır,
 * son siparişi en yeni olan önce gelir. Arama alıcının herhangi bir siparişiyle eşleşirse alıcı tüm
 * siparişleriyle listelenir. Demo etkinliklerin siparişleri yalnızca demo anahtarı açıkken listelenir. `ticketing:view` ister.
 * Casino'nun `customers` tablosuyla ilgisi yoktur.
 */
export async function listBuyers(
  db: Executor,
  actor: Actor,
  options: { search?: string; limit?: number } = {},
): Promise<BuyerList> {
  authorize(actor, "ticketing", "view");
  const limit = Math.min(Math.max(1, options.limit ?? BUYER_LIST_LIMIT), BUYER_LIST_LIMIT);
  const term = options.search?.trim() ?? "";

  const emailKey = sql<string>`lower(${orders.buyerEmail})`;
  const newest = sql`${orders.paidAt} desc, ${orders.id} desc`;
  const lastPaidAt = sql<Date>`max(${orders.paidAt})`.mapWith(orders.paidAt);
  const ticketCount = sql<number>`coalesce(sum((select count(*) from ${tickets} where ${tickets.orderId} = "orders"."id" and ${tickets.status} = 'issued')), 0)::int`;
  const paid = and(eq(orders.status, "paid"), isNotNull(orders.buyerEmail), isNotNull(orders.paidAt), visibleInPanels());
  const match = term === "" ? undefined : searchCondition(term);

  const grouped = await db
    .select({
      email: emailKey,
      name: sql<string>`(array_agg(concat_ws(' ', ${orders.buyerFirstName}, ${orders.buyerLastName}) order by ${newest}))[1]`,
      phone: sql<string | null>`(array_agg(${orders.buyerPhone} order by ${newest}) filter (where nullif(btrim(${orders.buyerPhone}), '') is not null))[1]`,
      orderCount: sql<number>`count(*)::int`,
      ticketCount,
      lastOrderId: sql<string>`(array_agg(${orders.id} order by ${newest}))[1]`,
      lastEventId: sql<string>`(array_agg(${orders.eventId} order by ${newest}))[1]`,
      lastEventName: sql<string>`(array_agg(${events.name} order by ${newest}))[1]`,
      lastPnr: sql<string>`(array_agg(${orders.pnr} order by ${newest}))[1]`,
      lastPaidAt,
    })
    .from(orders)
    .innerJoin(events, eq(events.id, orders.eventId))
    .where(paid)
    .groupBy(emailKey)
    .having(match ? sql`bool_or(${match})` : undefined)
    .orderBy(desc(lastPaidAt), emailKey)
    .limit(limit + 1);

  const page = grouped.slice(0, limit);
  const totals = new Map<string, { currency: string; amount: string }[]>();
  if (page.length > 0) {
    const sums = await db
      .select({ email: emailKey, currency: orders.currency, amount: sql<string>`sum(${orders.totalAmount})::numeric(14,2)::text` })
      .from(orders)
      .innerJoin(events, eq(events.id, orders.eventId))
      .where(and(paid, inArray(emailKey, page.map((r) => r.email))))
      .groupBy(emailKey, orders.currency)
      .orderBy(orders.currency);
    for (const s of sums) totals.set(s.email, [...(totals.get(s.email) ?? []), { currency: s.currency, amount: s.amount }]);
  }

  return {
    rows: page.map((r) => ({
      email: r.email,
      name: r.name.trim(),
      phone: r.phone,
      orderCount: r.orderCount,
      ticketCount: r.ticketCount,
      totals: totals.get(r.email) ?? [],
      lastOrder: { orderId: r.lastOrderId, eventId: r.lastEventId, eventName: r.lastEventName, pnr: r.lastPnr, paidAt: r.lastPaidAt },
    })),
    truncated: grouped.length > limit,
  };
}
