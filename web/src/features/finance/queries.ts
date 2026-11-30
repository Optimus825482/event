import { asc, eq } from "drizzle-orm";
import type { Db, Tx } from "@/db/client";
import { eventFinanceItems } from "@/db/schema";
import { getSaleSettings } from "@/features/seating/settings-service";
import type { CasinoCostMode } from "./constants";
import { type EffectiveAmounts, effectiveAmounts } from "./effective";
import { type FinanceHeadcount, getFinanceHeadcount } from "./headcount";
import type { FinanceItemRow } from "./items-service";
import { addMoney } from "./money";
import { getFinancePlan } from "./plan-service";

/** Sözleşme §4.2 biçimi; Faz 9 arşivi tüketir. */
export type FinanceSummary = {
  currency: string;
  estimatedExpense: string;
  actualExpense: string;
  estimatedOtherIncome: string;
  actualOtherIncome: string;
  artistFee: string | null;
  targetProfit: string;
  casinoCostMode: CasinoCostMode;
  casinoTransferPrice: string;
  items: {
    id: string;
    direction: "expense" | "income";
    category: string;
    label: string;
    estimatedAmount: string;
    actualAmount: string | null;
    note: string | null;
  }[];
};

/** Etkinliğin kalemleri, `sort_order` sonra `created_at` sırasıyla (düzenleme ekranı için, not dahil). */
export async function getFinanceItems(ex: Db | Tx, eventId: string): Promise<FinanceItemRow[]> {
  return ex
    .select()
    .from(eventFinanceItems)
    .where(eq(eventFinanceItems.eventId, eventId))
    .orderBy(asc(eventFinanceItems.sortOrder), asc(eventFinanceItems.createdAt));
}

export type ResolvedFinanceItem = FinanceItemRow & EffectiveAmounts;

/** Kalemler, etkin tutarlarıyla: kişi başı kalemler kişi sayısıyla çarpılmış gelir. */
export async function getResolvedFinanceItems(
  ex: Db | Tx,
  eventId: string,
  headcount: Pick<FinanceHeadcount, "expected" | "attended">,
): Promise<ResolvedFinanceItem[]> {
  const rows = await getFinanceItems(ex, eventId);
  return rows.map((row) => ({ ...row, ...effectiveAmounts(row, headcount) }));
}

const sum = (amounts: string[]) => addMoney(...amounts);

/**
 * Finans özeti. Yetki denetimi yoktur; çağıran yapar. Tutarlar etkin tutardır (kişi başı kalemler kişi
 * sayısıyla çarpılır) ve `bigint` ile toplanır.
 */
export async function getFinanceSummary(
  ex: Db | Tx,
  eventId: string,
  /** Çağıranın aynı görüntüden zaten okuduğu veriler; verilirse yeniden okunmaz. */
  preloaded: { headcount?: FinanceHeadcount; items?: ResolvedFinanceItem[] } = {},
): Promise<FinanceSummary> {
  // Sıralı okuma: işlem (tek bağlantı) içinde eşzamanlı sorgu pg'de kullanımdan kaldırılmış bir kullanımdır.
  const headcount = preloaded.headcount ?? (await getFinanceHeadcount(ex, eventId));
  const items = preloaded.items ?? (await getResolvedFinanceItems(ex, eventId, headcount));
  const plan = await getFinancePlan(ex, eventId);
  const settings = await getSaleSettings(ex, eventId);

  const expenses = items.filter((item) => item.direction === "expense");
  const incomes = items.filter((item) => item.direction === "income");
  const actuals = (rows: ResolvedFinanceItem[]) => rows.flatMap((row) => (row.actualAmount === null ? [] : [row.actualAmount]));
  const artistFees = expenses.filter((item) => item.category === "artist_fee");
  const totals = {
    estimatedExpense: sum(expenses.map((item) => item.estimatedAmount)),
    actualExpense: sum(actuals(expenses)),
    estimatedOtherIncome: sum(incomes.map((item) => item.estimatedAmount)),
    actualOtherIncome: sum(actuals(incomes)),
    artistFee: artistFees.length === 0 ? null : sum(artistFees.map((item) => item.actualAmount ?? item.estimatedAmount)),
  };

  return {
    currency: settings.currency,
    estimatedExpense: totals.estimatedExpense,
    actualExpense: totals.actualExpense,
    estimatedOtherIncome: totals.estimatedOtherIncome,
    actualOtherIncome: totals.actualOtherIncome,
    artistFee: totals.artistFee,
    targetProfit: plan.targetProfit,
    casinoCostMode: plan.casinoCostMode,
    casinoTransferPrice: plan.casinoTransferPrice,
    items: items.map((row) => ({
      id: row.id,
      direction: row.direction,
      category: row.category,
      label: row.label,
      estimatedAmount: row.estimatedAmount,
      actualAmount: row.actualAmount,
      note: row.note,
    })),
  };
}
