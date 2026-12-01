// Finans ekranının saf görünüm modeli: biçimleme ve form → eylem girdisi dönüşümü.
// Para yalnızca `formatMoney` / `parseMoneyInput` ile işlenir; kayan nokta kullanılmaz.
import { SALE_CATEGORIES, SALE_CATEGORY_LABELS, type SaleCategory } from "@/domain/seating";
// Net negatif olabildiği için işaretli arşiv para/biçim yardımcıları kullanılır.
import { formatMoney as formatSignedMoney, isNegativeAmount } from "@/features/archive/format";
import { subMoney } from "@/features/archive/money";
import { parseRateInput } from "./artist-tax";
import type { FinanceBasis, FinanceCategory, FinanceDirection } from "./constants";
import { formatMoney, parseMoneyInput, toMilli } from "./money";
import type { FinanceOverview } from "./overview";
import type { RecommendationView } from "./recommendation-service";
import type { FinanceRevenue } from "./revenue";

export const AMOUNT_INPUT_ERROR = "Tutarı binlik ayırıcı olmadan yazın (örn. 12500,50)";

export type SummaryCard = {
  key: "estimatedIncome" | "estimatedExpense" | "estimatedNet" | "actualIncome" | "actualExpense" | "actualNet";
  label: string;
  value: string;
  /** Tutarın bileşenleri (bilet, diğer gelir, Casino payı). */
  hint?: string;
  tone: "income" | "expense" | "net";
  /** Net tutar negatifse (kırmızı vurgu). */
  negative?: boolean;
  /** Net kartlarında hedef kârla fark; hedefin altındaysa uyarı rengi. */
  difference?: { text: string; warning: boolean };
};

const PROJECTION_BASIS_TEXT: Record<FinanceRevenue["projectionBasis"], string> = {
  final: "kesin fiyatla",
  recommended: "önerilen fiyatla",
  mixed: "kesin ve önerilen fiyatla",
  none: "fiyat girilmedi",
};

/** Gelir bileşenlerini tek satırda özetler; Casino payı yalnızca varsa yazılır. */
function incomeHint(ticket: string, other: string, casinoShare: string, currency: string, ticketNote: string): string {
  const parts = [
    `Bilet ${formatSignedMoney(ticket, currency)} (${ticketNote})`,
    `Diğer ${formatSignedMoney(other, currency)}`,
  ];
  if (casinoShare !== "0.00") parts.push(`Casino payı ${formatSignedMoney(casinoShare, currency)}`);
  return parts.join(" · ");
}

/** Net tutarın hedef kârla farkı; işaretli ve renk yönüyle birlikte döner. */
function netCard(
  key: "estimatedNet" | "actualNet",
  label: string,
  net: string,
  targetProfit: string,
  currency: string,
): SummaryCard {
  const difference = subMoney(net, targetProfit);
  const belowTarget = isNegativeAmount(difference);
  const amount = belowTarget ? difference.slice(1) : difference;
  return {
    key,
    label,
    tone: "net",
    value: formatSignedMoney(net, currency),
    negative: isNegativeAmount(net),
    difference: {
      text: belowTarget
        ? `Hedefin ${formatSignedMoney(amount, currency)} altında`
        : difference === "0.00"
          ? "Hedefle aynı"
          : `Hedefin ${formatSignedMoney(amount, currency)} üstünde`,
      warning: belowTarget,
    },
  };
}

/**
 * Özet kartları. Gelir bilet gelirini de içerir: tahmini taraf tüm sandalyelerin satılacağı varsayımıyla
 * öngörülür, gerçekleşen taraf kesilmiş biletlerden gelir. Net = gelir − gider.
 */
export function summaryCards(o: Pick<FinanceOverview, "summary" | "currency" | "revenue">): SummaryCard[] {
  const { summary, currency, revenue } = o;
  return [
    {
      key: "estimatedIncome",
      label: "Öngörülen gelir",
      tone: "income",
      value: formatSignedMoney(revenue.estimatedIncome, currency),
      hint: incomeHint(
        revenue.projectedTicket,
        summary.estimatedOtherIncome,
        revenue.casinoShare,
        currency,
        PROJECTION_BASIS_TEXT[revenue.projectionBasis],
      ),
    },
    {
      key: "estimatedExpense",
      label: "Tahmini gider",
      tone: "expense",
      value: formatSignedMoney(revenue.estimatedExpense, currency),
    },
    netCard("estimatedNet", "Tahmini net", revenue.estimatedNet, summary.targetProfit, currency),
    {
      key: "actualIncome",
      label: "Gerçekleşen gelir",
      tone: "income",
      value: formatSignedMoney(revenue.actualIncome, currency),
      hint: incomeHint(
        revenue.actualTicket,
        summary.actualOtherIncome,
        revenue.casinoShare,
        currency,
        `${revenue.ticketsSold} bilet`,
      ),
    },
    {
      key: "actualExpense",
      label: "Gerçekleşen gider",
      tone: "expense",
      value: formatSignedMoney(revenue.actualExpense, currency),
    },
    netCard("actualNet", "Gerçekleşen net", revenue.actualNet, summary.targetProfit, currency),
  ];
}

export type PriceRow = {
  category: SaleCategory;
  label: string;
  seats: number;
  coefficient: string;
  recommended: string | null;
  finalPrice: string;
  required: boolean;
};

export function priceRows(o: Pick<FinanceOverview, "seats" | "seatPrices" | "missingFinalPrice">): PriceRow[] {
  return SALE_CATEGORIES.map((category) => {
    const price = o.seatPrices[category];
    return {
      category,
      label: SALE_CATEGORY_LABELS[category],
      seats: o.seats[category],
      coefficient: price.coefficient,
      recommended: price.recommendedPrice === null ? null : formatMoney(price.recommendedPrice),
      // Giriş alanı değeri: gruplama yok, ondalık ayırıcı virgül.
      finalPrice: price.finalPrice === null ? "" : price.finalPrice.replace(".", ","),
      required: o.missingFinalPrice.includes(category),
    };
  });
}

export type ItemForm = {
  direction: FinanceDirection;
  category: FinanceCategory;
  label: string;
  /** Sabit tutar ya da kişi başı birim fiyat. */
  basis: FinanceBasis;
  /** Kişi başı birim fiyat (yalnızca `per_guest`). */
  unit: string;
  estimated: string;
  actual: string;
  vendor: string;
  /** `YYYY-AA-GG` ya da boş. */
  dueDate: string;
  paid: boolean;
  note: string;
  /** Sanatçı ücretinde yüzde oranlar; boş metin oran yok demektir. */
  vatRate: string;
  withholdingRate: string;
};

export type ItemInput = {
  direction: FinanceDirection;
  category: FinanceCategory;
  label: string;
  basis: FinanceBasis;
  unitAmount: string | null;
  estimatedAmount: string;
  actualAmount: string | null;
  vendor: string;
  dueDate: string | null;
  paid: boolean;
  note: string;
  vatRate: string | null;
  withholdingRate: string | null;
};

type ItemFormErrors = Partial<Record<"estimated" | "actual" | "unit" | "vatRate" | "withholdingRate", string>>;

const RATE_INPUT_ERROR = "Oran 0 ile 99,99 arasında olmalı";

/**
 * Form → eylem girdisi. Kişi başı kalemde tahmini tutar girilmez (birim × kişi olarak hesaplanır),
 * bu yüzden `0.00` gönderilir; sabit kalemde birim fiyat yoktur.
 */
export function itemFormToInput(form: ItemForm): { ok: true; value: ItemInput } | { ok: false; errors: ItemFormErrors } {
  const errors: ItemFormErrors = {};
  const perGuest = form.basis === "per_guest";
  const unitAmount = perGuest ? parseMoneyInput(form.unit) : null;
  if (perGuest && unitAmount === null) errors.unit = AMOUNT_INPUT_ERROR;
  const estimatedAmount = perGuest ? "0.00" : parseMoneyInput(form.estimated);
  if (estimatedAmount === null) errors.estimated = AMOUNT_INPUT_ERROR;
  let actualAmount: string | null = null;
  if (form.actual.trim() !== "") {
    actualAmount = parseMoneyInput(form.actual);
    if (actualAmount === null) errors.actual = AMOUNT_INPUT_ERROR;
  }
  // Oranlar yalnızca sanatçı ücreti giderinde gönderilir; başka kategoride alanlar gizlidir.
  const taxable = form.direction === "expense" && form.category === "artist_fee";
  const vatRate = taxable ? parseRateInput(form.vatRate) : null;
  if (vatRate === undefined) errors.vatRate = RATE_INPUT_ERROR;
  const withholdingRate = taxable ? parseRateInput(form.withholdingRate) : null;
  if (withholdingRate === undefined) errors.withholdingRate = RATE_INPUT_ERROR;
  if (estimatedAmount === null || vatRate === undefined || withholdingRate === undefined || Object.keys(errors).length > 0) {
    return { ok: false, errors };
  }
  return {
    ok: true,
    value: {
      direction: form.direction,
      category: form.category,
      label: form.label,
      basis: form.basis,
      unitAmount,
      estimatedAmount,
      actualAmount,
      vendor: form.vendor,
      dueDate: form.dueDate.trim() === "" ? null : form.dueDate,
      paid: form.paid,
      note: form.note,
      vatRate,
      withholdingRate,
    },
  };
}

export type FinalPricesForm =
  | { ok: true; prices: Partial<Record<SaleCategory, string | null>> }
  | { ok: false; errors: Partial<Record<SaleCategory, string>> };

/** Boş alan `null` üretir: kaydedince o kategorinin kesin fiyatı kaldırılır. */
export function finalPricesFromForm(values: Record<SaleCategory, string>): FinalPricesForm {
  const prices: Partial<Record<SaleCategory, string | null>> = {};
  const errors: Partial<Record<SaleCategory, string>> = {};
  for (const category of SALE_CATEGORIES) {
    const text = values[category].trim();
    if (text === "") {
      prices[category] = null;
      continue;
    }
    const parsed = parseMoneyInput(text);
    if (parsed === null) errors[category] = AMOUNT_INPUT_ERROR;
    else prices[category] = parsed;
  }
  if (Object.keys(errors).length > 0) return { ok: false, errors };
  return { ok: true, prices };
}

export function recommendationNote(view: RecommendationView): string | null {
  if (view.reason === "no_seats") return "Satılabilir sandalye yok";
  if (view.assumptions.distributable === "0.00") {
    return "Gelirler gideri ve hedef kârı karşılıyor; önerilen fiyat 0";
  }
  return null;
}

/** Katsayı girdisi: virgül de kabul edilir; doğrulama sunucudadır. */
export const coefficientValue = (text: string) => text.trim().replace(",", ".");

/**
 * Girilen katsayılar kayıtlılardan farklı mı? Sayısal karşılaştırılır ("1" ile "1.000" aynıdır);
 * ayrıştırılamayan girdi kirli sayılır.
 */
export function coefficientsDirty(
  texts: Record<SaleCategory, string>,
  saved: Record<SaleCategory, string>,
): boolean {
  return SALE_CATEGORIES.some((category) => {
    try {
      return toMilli(coefficientValue(texts[category])) !== toMilli(saved[category]);
    } catch {
      return true;
    }
  });
}

/** Tavsiyenin dayandığı verinin parmak izi (kayıtlı katsayılar dahil); değişince eski varsayımlar gösterilmez. */
export function recommendationStamp(
  o: Pick<FinanceOverview, "summary" | "plan" | "seats" | "seatPrices">,
): string {
  return JSON.stringify([
    o.summary,
    o.plan.targetProfit,
    o.plan.casinoCostMode,
    o.plan.casinoTransferPrice,
    o.seats,
    SALE_CATEGORIES.map((c) => o.seatPrices[c].coefficient),
  ]);
}
