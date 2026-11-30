import { asc, eq, notInArray, sql, type SQL } from "drizzle-orm";
import type { Db } from "@/db/client";
import { eventFinanceItems, eventSaleSettings, events } from "@/db/schema";
import type { EventStatus } from "@/domain/event-status";
import { authorize } from "@/features/auth/policy";
import type { Actor } from "@/features/auth/session";

export type FinanceHubRow = {
  eventId: string;
  name: string;
  startsAt: string;
  status: EventStatus;
  currency: string;
  estimatedExpense: string;
  actualExpense: string;
  estimatedIncome: string;
  actualIncome: string;
  itemCount: number;
};

const money = (expr: SQL) => sql<string>`coalesce(${expr}, 0)::numeric(15,2)::text`;

/** Finans menüsü: etkinlik başına gider/gelir toplamları (tek sorgu, etkinlik bazında gruplu). */
export async function listFinanceHub(db: Db, actor: Actor): Promise<FinanceHubRow[]> {
  authorize(actor, "finance", "view");

  const rows = await db
    .select({
      eventId: events.id,
      name: events.name,
      startsAt: events.startsAt,
      status: events.status,
      currency: eventSaleSettings.currency,
      estimatedExpense: money(sql`sum(${eventFinanceItems.estimatedAmount}) filter (where ${eventFinanceItems.direction} = 'expense')`),
      actualExpense: money(sql`sum(${eventFinanceItems.actualAmount}) filter (where ${eventFinanceItems.direction} = 'expense')`),
      estimatedIncome: money(sql`sum(${eventFinanceItems.estimatedAmount}) filter (where ${eventFinanceItems.direction} = 'income')`),
      actualIncome: money(sql`sum(${eventFinanceItems.actualAmount}) filter (where ${eventFinanceItems.direction} = 'income')`),
      itemCount: sql<number>`count(${eventFinanceItems.id})::int`,
    })
    .from(events)
    .leftJoin(eventSaleSettings, eq(eventSaleSettings.eventId, events.id))
    .leftJoin(eventFinanceItems, eq(eventFinanceItems.eventId, events.id))
    .where(notInArray(events.status, ["cancelled"]))
    .groupBy(events.id, events.name, events.startsAt, events.status, eventSaleSettings.currency)
    .orderBy(sql`case when ${events.startsAt} >= now() then 0 else 1 end`, asc(events.startsAt));

  return rows.map((row) => ({
    eventId: row.eventId,
    name: row.name,
    startsAt: row.startsAt.toISOString(),
    status: row.status,
    currency: row.currency ?? "TRY",
    estimatedExpense: row.estimatedExpense,
    actualExpense: row.actualExpense,
    estimatedIncome: row.estimatedIncome,
    actualIncome: row.actualIncome,
    itemCount: row.itemCount,
  }));
}
