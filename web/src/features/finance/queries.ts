import { asc, eq } from "drizzle-orm";
import type { Db, Tx } from "@/db/client";
import { eventFinanceItems } from "@/db/schema";
import { getSaleSettings } from "@/features/seating/settings-service";
import { ARTIST_TAX_KINDS, ARTIST_TAX_LABELS, type ArtistTaxKind, artistTaxes, formatRatePercent } from "./artist-tax";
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

export type ResolvedFinanceItem = FinanceItemRow &
  EffectiveAmounts & {
    /** Sanatçı ücretinden türetilen vergi satırı; saklanmaz, elle düzenlenmez. */
    tax: { kind: ArtistTaxKind; rate: string; parentId: string } | null;
  };

/**
 * Sanatçı ücretinin KDV ve stopaj satırları. Tutarlar net ücretin etkin tahmini ve gerçekleşen tutarından
 * hesaplanır; ödeme durumu ve vade ana kalemi izler.
 */
function artistTaxRows(parent: ResolvedFinanceItem): ResolvedFinanceItem[] {
  if (parent.direction !== "expense" || parent.category !== "artist_fee") return [];
  const rates = { withholdingRate: parent.withholdingRate, vatRate: parent.vatRate };
  const estimated = artistTaxes(parent.estimatedAmount, rates);
  const actual = parent.actualAmount === null ? null : artistTaxes(parent.actualAmount, rates);
  return ARTIST_TAX_KINDS.flatMap((kind) => {
    const rate = kind === "vat" ? parent.vatRate : parent.withholdingRate;
    // Sıfır oran vergi doğurmaz; boş satır üretilmez.
    if (rate === null || Number(rate) === 0) return [];
    return [
      {
        ...parent,
        id: `${parent.id}:${kind}`,
        label: `${parent.label} — ${ARTIST_TAX_LABELS[kind]} (${formatRatePercent(rate)})`,
        estimatedAmount: estimated[kind],
        actualAmount: actual === null ? null : actual[kind],
        basis: "fixed" as const,
        unitAmount: null,
        vatRate: null,
        withholdingRate: null,
        note: null,
        tax: { kind, rate, parentId: parent.id },
      },
    ];
  });
}

/**
 * Kalemler, etkin tutarlarıyla: kişi başı kalemler kişi sayısıyla çarpılmış gelir; sanatçı ücretinin vergi
 * satırları ana kalemin hemen ardına eklenir. Tüm toplamlar (özet, metrik, arşiv) bu listeden beslenir.
 */
export async function getResolvedFinanceItems(
  ex: Db | Tx,
  eventId: string,
  headcount: Pick<FinanceHeadcount, "expected" | "attended">,
): Promise<ResolvedFinanceItem[]> {
  const rows = await getFinanceItems(ex, eventId);
  return rows.flatMap((row) => {
    const item: ResolvedFinanceItem = { ...row, ...effectiveAmounts(row, headcount), tax: null };
    return [item, ...artistTaxRows(item)];
  });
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
