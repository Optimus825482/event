// Kalemin etkin tutarı (saf). Sabit kalemde girilen tutardır; kişi başı kalemde birim fiyat × kişi sayısıdır.
import type { FinanceBasis } from "./constants";
import { multiplyMoney } from "./money";

export type AmountSource = {
  basis: FinanceBasis;
  unitAmount: string | null;
  estimatedAmount: string;
  actualAmount: string | null;
};

export type EffectiveAmounts = {
  estimatedAmount: string;
  actualAmount: string | null;
  /** Gerçekleşen tutar elle girilmedi, gelen kişi sayısından hesaplandı. */
  actualIsAuto: boolean;
};

/**
 * Kişi başı kalemde tahmini = birim × beklenen kişi. Gerçekleşen elle girildiyse o geçerlidir (fatura
 * kesinleşince); girilmediyse ve kapıdan giren varsa birim × gelen kişi, kimse girmediyse henüz yoktur.
 */
export function effectiveAmounts(item: AmountSource, people: { expected: number; attended: number }): EffectiveAmounts {
  if (item.basis !== "per_guest" || item.unitAmount === null) {
    return { estimatedAmount: item.estimatedAmount, actualAmount: item.actualAmount, actualIsAuto: false };
  }
  const estimatedAmount = multiplyMoney(item.unitAmount, people.expected);
  if (item.actualAmount !== null) return { estimatedAmount, actualAmount: item.actualAmount, actualIsAuto: false };
  if (people.attended === 0) return { estimatedAmount, actualAmount: null, actualIsAuto: false };
  return { estimatedAmount, actualAmount: multiplyMoney(item.unitAmount, people.attended), actualIsAuto: true };
}
