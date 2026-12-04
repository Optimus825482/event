import { eq, sql } from "drizzle-orm";
import type { Db, Tx } from "@/db/client";
import { eventFinanceItems, events } from "@/db/schema";
import { authorize } from "@/features/auth/policy";
import { publish } from "@/features/realtime/publish";
import type { Actor } from "@/features/auth/session";
import { DomainError } from "@/lib/action";
import { CASINO_COST_ITEM_NOTE, CATEGORIES_BY_DIRECTION, type FinanceBasis, type FinanceCategory, type FinanceSource } from "./constants";
import type { CreateFinanceItemInput, UpdateFinanceItemInput } from "./schemas";

export type FinanceItemRow = typeof eventFinanceItems.$inferSelect;

const CATEGORY_MISMATCH = "Bu kategori seçilen yön için geçerli değil";
const ITEM_NOT_FOUND = "Kalem bulunamadı";
const UNIT_REQUIRED = "Kişi başı tutar gerekli";
const RESERVED_NOTE = "Bu not sistem tarafından kullanılıyor; farklı bir not yazın";

/**
 * Otomatik Casino payı kalemi nottaki işaretle tanınır ve yalnızca plan servisi yazar. Bu işareti elle
 * taşıyan bir kalem otomatik sanılıp giderden düşülür ve listeden gizlenirdi; şema atlansa da reddedilir.
 */
function assertNoteAllowed(note: string | null | undefined, current?: FinanceItemRow): void {
  if (note === CASINO_COST_ITEM_NOTE && current?.note !== CASINO_COST_ITEM_NOTE) {
    throw new DomainError("invalid", RESERVED_NOTE);
  }
}

type ItemExtras = {
  basis?: FinanceBasis;
  unitAmount?: string | null;
  vendor?: string | null;
  dueDate?: string | null;
  paid?: boolean;
  vatRate?: string | null;
  withholdingRate?: string | null;
};

/**
 * Ek alanların yazılacak değerleri. Verilmeyen alan `current` değerini korur (eklemede varsayılanı alır).
 * Kişi başı kalemde saklanan tahmini tutar 0'dır; etkin tutar okurken birim × kişi olarak hesaplanır.
 */
function extraValues(
  input: ItemExtras & { estimatedAmount: string; category: FinanceCategory },
  current?: FinanceItemRow,
) {
  // Vergi oranları yalnızca sanatçı ücretinde anlamlıdır; kategori değişirse oranlar düşer.
  const taxable = input.category === "artist_fee";
  const basis = input.basis ?? current?.basis ?? "fixed";
  const unitAmount =
    basis === "per_guest" ? (input.unitAmount !== undefined ? input.unitAmount : (current?.unitAmount ?? null)) : null;
  if (basis === "per_guest" && unitAmount === null) throw new DomainError("invalid", UNIT_REQUIRED);
  const currentPaidAt = current?.paidAt ?? null;
  return {
    basis,
    unitAmount,
    estimatedAmount: basis === "per_guest" ? "0.00" : input.estimatedAmount,
    vendor: input.vendor !== undefined ? input.vendor : (current?.vendor ?? null),
    dueDate: input.dueDate !== undefined ? input.dueDate : (current?.dueDate ?? null),
    // Ödeme anı ilk işaretlendiği zamandır; yeniden kaydetmek tarihi değiştirmez.
    paidAt: input.paid === undefined ? currentPaidAt : input.paid ? (currentPaidAt ?? new Date()) : null,
    vatRate: taxable ? (input.vatRate !== undefined ? input.vatRate : (current?.vatRate ?? null)) : null,
    withholdingRate: taxable
      ? input.withholdingRate !== undefined
        ? input.withholdingRate
        : (current?.withholdingRate ?? null)
      : null,
  };
}

type InsertInput = Pick<
  CreateFinanceItemInput,
  "eventId" | "direction" | "category" | "label" | "estimatedAmount" | "actualAmount" | "note"
> &
  ItemExtras;

/** Kalemi ekler; yetki denetimi çağırana aittir. Etkinlik satırı kilidi eşzamanlı eklemelerin aynı sırayı almasını önler. */
export async function insertFinanceItem(
  tx: Tx,
  actorId: string,
  input: InsertInput,
  source: FinanceSource,
): Promise<FinanceItemRow> {
  assertNoteAllowed(input.note);
  const [event] = await tx.select({ id: events.id }).from(events).where(eq(events.id, input.eventId)).for("update");
  if (!event) throw new DomainError("not_found", "Etkinlik bulunamadı");

  const [last] = await tx
    .select({ max: sql<number>`coalesce(max(${eventFinanceItems.sortOrder}), 0)::int` })
    .from(eventFinanceItems)
    .where(eq(eventFinanceItems.eventId, input.eventId));

  const [row] = await tx
    .insert(eventFinanceItems)
    .values({
      eventId: input.eventId,
      direction: input.direction,
      category: input.category,
      label: input.label,
      actualAmount: input.actualAmount,
      note: input.note,
      ...extraValues(input),
      source,
      sortOrder: (last?.max ?? 0) + 1,
      createdBy: actorId,
    })
    .returning();
  if (!row) throw new Error("finans kalemi eklenemedi");
  await publish(tx, { type: "finance.changed", eventId: input.eventId });
  return row;
}

type PatchInput = Pick<
  UpdateFinanceItemInput,
  "id" | "category" | "label" | "estimatedAmount" | "actualAmount" | "note"
> &
  ItemExtras;

/**
 * Kalemi günceller; yön ve kaynak değişmez. Yetki denetimi çağırana aittir. `onlySource` verilirse başka
 * departmanın kalemi bulunamadı sayılır (varlığı sızdırılmaz).
 */
export async function patchFinanceItem(tx: Tx, input: PatchInput, onlySource?: FinanceSource): Promise<FinanceItemRow> {
  const [found] = await tx
    .select({ eventId: eventFinanceItems.eventId, source: eventFinanceItems.source })
    .from(eventFinanceItems)
    .where(eq(eventFinanceItems.id, input.id));
  if (!found || (onlySource !== undefined && found.source !== onlySource)) {
    throw new DomainError("not_found", ITEM_NOT_FOUND);
  }
  // Etkinlik kilidi önce (tüm yazıcılarla aynı sıra); `computeRecommendation` tutarlı okuma için buna dayanır.
  await tx.select({ id: events.id }).from(events).where(eq(events.id, found.eventId)).for("update");
  const [item] = await tx.select().from(eventFinanceItems).where(eq(eventFinanceItems.id, input.id)).for("update");
  if (!item) throw new DomainError("not_found", ITEM_NOT_FOUND);
  assertNoteAllowed(input.note, item);
  if (!CATEGORIES_BY_DIRECTION[item.direction].includes(input.category)) {
    throw new DomainError("invalid", CATEGORY_MISMATCH);
  }

  const [row] = await tx
    .update(eventFinanceItems)
    .set({
      category: input.category,
      label: input.label,
      actualAmount: input.actualAmount,
      note: input.note,
      ...extraValues(input, item),
      updatedAt: new Date(),
    })
    .where(eq(eventFinanceItems.id, input.id))
    .returning();
  if (!row) throw new DomainError("not_found", ITEM_NOT_FOUND);
  await publish(tx, { type: "finance.changed", eventId: found.eventId });
  return row;
}

/** Kalemi siler; yetki denetimi çağırana aittir. */
export async function removeFinanceItem(
  tx: Tx,
  id: string,
  onlySource?: FinanceSource,
): Promise<{ id: string; eventId: string }> {
  const [found] = await tx
    .select({ eventId: eventFinanceItems.eventId, source: eventFinanceItems.source })
    .from(eventFinanceItems)
    .where(eq(eventFinanceItems.id, id));
  if (!found || (onlySource !== undefined && found.source !== onlySource)) {
    throw new DomainError("not_found", ITEM_NOT_FOUND);
  }
  // Etkinlik kilidi: eşzamanlı tavsiye hesabı silinen kalemi yarım görmesin.
  await tx.select({ id: events.id }).from(events).where(eq(events.id, found.eventId)).for("update");
  const [row] = await tx
    .delete(eventFinanceItems)
    .where(eq(eventFinanceItems.id, id))
    .returning({ id: eventFinanceItems.id, eventId: eventFinanceItems.eventId });
  if (!row) throw new DomainError("not_found", ITEM_NOT_FOUND);
  await publish(tx, { type: "finance.changed", eventId: found.eventId });
  return row;
}

/** Kalem ekler (`finance` oluşturma izni); sıra etkinlikteki en büyük + 1'dir. */
export async function createFinanceItem(db: Db, actor: Actor, input: CreateFinanceItemInput): Promise<FinanceItemRow> {
  authorize(actor, "finance", "create");
  return db.transaction((tx) => insertFinanceItem(tx, actor.id, input, "entertainment"));
}

/** Kalemi günceller; yön değişmez. Etkinlik durumuna bakılmaz (gerçekleşen tutarlar sonradan girilir). */
export async function updateFinanceItem(db: Db, actor: Actor, input: UpdateFinanceItemInput): Promise<FinanceItemRow> {
  authorize(actor, "finance", "edit");
  return db.transaction((tx) => patchFinanceItem(tx, input));
}

export async function deleteFinanceItem(
  db: Db,
  actor: Actor,
  input: { id: string },
): Promise<{ id: string; eventId: string }> {
  authorize(actor, "finance", "delete");
  return db.transaction((tx) => removeFinanceItem(tx, input.id));
}
