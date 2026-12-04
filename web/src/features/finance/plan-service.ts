import { and, asc, eq, sql } from "drizzle-orm";
import type { Db, Tx } from "@/db/client";
import { eventFinanceItems, eventFinancePlans, events } from "@/db/schema";
import { authorize } from "@/features/auth/policy";
import type { Actor } from "@/features/auth/session";
import { publish } from "@/features/realtime/publish";
import { DomainError } from "@/lib/action";
import { CASINO_COST_ITEM_LABEL, CASINO_COST_ITEM_NOTE, type CasinoCostMode } from "./constants";
import { casinoShare } from "./recommend";
import type { FinancePlanInput } from "./schemas";
import { casinoCapacity } from "./seats";

export type FinancePlan = {
  eventId: string;
  targetProfit: string;
  casinoCostMode: CasinoCostMode;
  casinoTransferPrice: string;
  recommendedAt: Date | null;
};

/** Finans planını okur; satır yoksa varsayılanlar döner. Yetki denetimi çağırana aittir. */
export async function getFinancePlan(ex: Db | Tx, eventId: string): Promise<FinancePlan> {
  const [row] = await ex.select().from(eventFinancePlans).where(eq(eventFinancePlans.eventId, eventId));
  if (!row) {
    return { eventId, targetProfit: "0.00", casinoCostMode: "free", casinoTransferPrice: "0.00", recommendedAt: null };
  }
  return {
    eventId,
    targetProfit: row.targetProfit,
    casinoCostMode: row.casinoCostMode,
    casinoTransferPrice: row.casinoTransferPrice,
    recommendedAt: row.recommendedAt,
  };
}

/**
 * Planın türettiği "Casino maliyet payı" gider kalemini eşitler: tutar sıfırsa işaretli satırları siler,
 * değilse tek satırı ekler ya da günceller. Elle girilmiş aynı etiketli gider kalemi varsa çift satır
 * oluşmaması için o satır devralınır (not işareti yazılır) ve bundan sonra plan tarafından yönetilir.
 */
async function syncCasinoCostItem(tx: Tx, eventId: string, actorId: string, amount: string): Promise<void> {
  if (amount === "0.00") {
    await tx
      .delete(eventFinanceItems)
      .where(and(eq(eventFinanceItems.eventId, eventId), eq(eventFinanceItems.note, CASINO_COST_ITEM_NOTE)));
    return;
  }

  const [marked] = await tx
    .select({ id: eventFinanceItems.id })
    .from(eventFinanceItems)
    .where(
      and(
        eq(eventFinanceItems.eventId, eventId),
        eq(eventFinanceItems.direction, "expense"),
        eq(eventFinanceItems.note, CASINO_COST_ITEM_NOTE),
      ),
    )
    .limit(1);
  let targetId = marked?.id;
  if (targetId === undefined) {
    const [manual] = await tx
      .select({ id: eventFinanceItems.id })
      .from(eventFinanceItems)
      .where(
        and(
          eq(eventFinanceItems.eventId, eventId),
          eq(eventFinanceItems.direction, "expense"),
          eq(eventFinanceItems.label, CASINO_COST_ITEM_LABEL),
        ),
      )
      .orderBy(asc(eventFinanceItems.sortOrder))
      .limit(1);
    targetId = manual?.id;
  }

  if (targetId !== undefined) {
    await tx
      .update(eventFinanceItems)
      .set({
        label: CASINO_COST_ITEM_LABEL,
        estimatedAmount: amount,
        note: CASINO_COST_ITEM_NOTE,
        updatedAt: new Date(),
      })
      .where(eq(eventFinanceItems.id, targetId));
    return;
  }

  const [last] = await tx
    .select({ max: sql<number>`coalesce(max(${eventFinanceItems.sortOrder}), 0)::int` })
    .from(eventFinanceItems)
    .where(eq(eventFinanceItems.eventId, eventId));
  await tx.insert(eventFinanceItems).values({
    eventId,
    direction: "expense",
    category: "other",
    label: CASINO_COST_ITEM_LABEL,
    estimatedAmount: amount,
    note: CASINO_COST_ITEM_NOTE,
    sortOrder: (last?.max ?? 0) + 1,
    createdBy: actorId,
  });
}

/** Hedef kâr ve Casino payı kipini kaydeder; tavsiye zamanına dokunmaz. Etkinlik durumuna bakılmaz. */
export async function saveFinancePlan(db: Db, actor: Actor, input: FinancePlanInput): Promise<FinancePlan> {
  authorize(actor, "finance", "edit");

  return db.transaction(async (tx) => {
    const [event] = await tx.select({ id: events.id }).from(events).where(eq(events.id, input.eventId)).for("update");
    if (!event) throw new DomainError("not_found", "Etkinlik bulunamadı");

    const values = {
      targetProfit: input.targetProfit,
      casinoCostMode: input.casinoCostMode,
      casinoTransferPrice: input.casinoTransferPrice,
      updatedBy: actor.id,
    };
    await tx
      .insert(eventFinancePlans)
      .values({ eventId: input.eventId, ...values })
      .onConflictDoUpdate({ target: eventFinancePlans.eventId, set: { ...values, updatedAt: new Date() } });

    const capacity = await casinoCapacity(tx, input.eventId);
    await syncCasinoCostItem(
      tx,
      input.eventId,
      actor.id,
      casinoShare({ mode: input.casinoCostMode, transferPrice: input.casinoTransferPrice, casinoCapacity: capacity }),
    );
    await publish(tx, { type: "finance.changed", eventId: input.eventId });
    return getFinancePlan(tx, input.eventId);
  });
}
