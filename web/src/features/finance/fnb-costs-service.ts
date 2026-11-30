// F&B'nin kendi panelinden yönettiği gider kalemleri. F&B yalnızca kendi girdiği (kaynağı `fnb`) kalemleri
// görür ve değiştirir; finans tablosunun geri kalanı (gelir, sanatçı ücreti, kâr) bu servisten okunmaz.
// Kalemler Entertainment'ın finans ekranına kendiliğinden akar (aynı tablo).
import type { Db, Tx } from "@/db/client";
import { ForbiddenError } from "@/features/auth/errors";
import { can } from "@/features/auth/policy";
import { inDepartment, isAdmin } from "@/features/auth/scope";
import type { Actor } from "@/features/auth/session";
import { getEventOrThrow } from "@/features/events/service";
import { getSaleSettings } from "@/features/seating/settings-service";
import type { FinanceBasis, FnbCostCategory } from "./constants";
import { todayInAppZone } from "./core";
import { type FinanceHeadcount, getFinanceHeadcount } from "./headcount";
import { type FinanceItemRow, insertFinanceItem, patchFinanceItem, removeFinanceItem } from "./items-service";
import { addMoney } from "./money";
import { getResolvedFinanceItems } from "./queries";
import type { CreateFnbCostInput, UpdateFnbCostInput } from "./schemas";

/**
 * F&B gider kalemlerini yönetebilir mi: Sistem Yöneticisi ya da etkinlikleri görebilen F&B yöneticisi/asistanı.
 * Maliyet verisi kaptan ve personele açılmaz.
 */
export function canManageFnbCosts(actor: Actor): boolean {
  return isAdmin(actor) || (inDepartment(actor, "fnb", ["manager", "assistant"]) && can(actor, "events", "view"));
}

function authorizeFnbCosts(actor: Actor): void {
  if (!canManageFnbCosts(actor)) throw new ForbiddenError();
}

export type FnbCostItem = {
  id: string;
  category: FnbCostCategory;
  label: string;
  basis: FinanceBasis;
  unitAmount: string | null;
  /** Etkin tutarlar: kişi başı kalemde birim × kişi. */
  estimatedAmount: string;
  actualAmount: string | null;
  actualIsAuto: boolean;
  /** Elle girilmiş gerçekleşen tutar (kişi başı kalemde hesaplanan değil). */
  enteredActual: string | null;
  /** Sabit kalemde girilen tahmini tutar. */
  enteredEstimated: string;
  vendor: string | null;
  dueDate: string | null;
  paidAt: string | null;
  note: string | null;
};

export type FnbCostOverview = {
  event: { id: string; name: string; startsAt: string };
  currency: string;
  today: string;
  people: Pick<FinanceHeadcount, "expected" | "attended" | "sellableSeats" | "casinoCapacity">;
  items: FnbCostItem[];
  totals: { estimated: string; actual: string };
};

async function readFnbCosts(tx: Db | Tx, eventId: string): Promise<FnbCostOverview> {
  const event = await getEventOrThrow(tx, eventId);
  const headcount = await getFinanceHeadcount(tx, eventId);
  const settings = await getSaleSettings(tx, eventId);
  const rows = (await getResolvedFinanceItems(tx, eventId, headcount)).filter((row) => row.source === "fnb");
  const items = rows.map(
    (row): FnbCostItem => ({
      id: row.id,
      category: row.category as FnbCostCategory,
      label: row.label,
      basis: row.basis,
      unitAmount: row.unitAmount,
      estimatedAmount: row.estimatedAmount,
      actualAmount: row.actualAmount,
      actualIsAuto: row.actualIsAuto,
      enteredActual: row.actualIsAuto ? null : row.actualAmount,
      enteredEstimated: row.basis === "per_guest" ? "0.00" : row.estimatedAmount,
      vendor: row.vendor,
      dueDate: row.dueDate,
      paidAt: row.paidAt ? row.paidAt.toISOString() : null,
      note: row.note,
    }),
  );
  return {
    event: { id: event.id, name: event.name, startsAt: event.startsAt.toISOString() },
    currency: settings.currency,
    today: todayInAppZone(),
    people: {
      expected: headcount.expected,
      attended: headcount.attended,
      sellableSeats: headcount.sellableSeats,
      casinoCapacity: headcount.casinoCapacity,
    },
    items,
    totals: {
      estimated: addMoney(...items.map((item) => item.estimatedAmount)),
      actual: addMoney(...items.flatMap((item) => (item.actualAmount === null ? [] : [item.actualAmount]))),
    },
  };
}

/** F&B gider ekranı verisi: yalnızca F&B kaynaklı kalemler ve kişi sayıları. */
export async function getFnbCosts(db: Db, actor: Actor, eventId: string): Promise<FnbCostOverview> {
  authorizeFnbCosts(actor);
  return db.transaction((tx) => readFnbCosts(tx, eventId), { isolationLevel: "repeatable read", accessMode: "read only" });
}

export async function createFnbCost(db: Db, actor: Actor, input: CreateFnbCostInput): Promise<FinanceItemRow> {
  authorizeFnbCosts(actor);
  return db.transaction((tx) => insertFinanceItem(tx, actor.id, { ...input, direction: "expense" }, "fnb"));
}

/** Yalnızca F&B kaynaklı kalem güncellenir; başka departmanın kalemi "bulunamadı" döner. */
export async function updateFnbCost(db: Db, actor: Actor, input: UpdateFnbCostInput): Promise<FinanceItemRow> {
  authorizeFnbCosts(actor);
  return db.transaction((tx) => patchFinanceItem(tx, input, "fnb"));
}

export async function deleteFnbCost(db: Db, actor: Actor, input: { id: string }): Promise<{ id: string; eventId: string }> {
  authorizeFnbCosts(actor);
  return db.transaction((tx) => removeFinanceItem(tx, input.id, "fnb"));
}
