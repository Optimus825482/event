import { currencySymbol } from "@/lib/money-format";

const COMPACT = new Intl.NumberFormat("tr-TR", { notation: "compact", maximumFractionDigits: 2 });
const AMOUNT = /^(-?)(\d+)(?:\.(\d+))?$/;

/**
 * "1840000.00", "TRY" → "₺1,84 Mn"; "-612000.00" → "-₺612 B". Tutar dizgeden (kesin ondalık) biçimlenir, en çok
 * 2 ondalık; simge başta, bilinmeyen para biriminde kod sonda. Geçersiz tutar bozulmadan, kodla döner.
 */
export function formatCompactMoney(amount: string, currency: string): string {
  const match = AMOUNT.exec(amount);
  if (!match) return `${amount} ${currency}`;
  const [, sign = "", whole = "0", fraction = ""] = match;
  const magnitude = `${whole}${fraction ? `.${fraction}` : ""}`;
  const text = COMPACT.format(magnitude as unknown as number);
  const negative = sign === "-" && /[1-9]/.test(magnitude) && text !== "0";
  const symbol = currencySymbol(currency);
  if (symbol === null) return `${negative ? "-" : ""}${text} ${currency}`;
  return `${negative ? "-" : ""}${symbol}${text}`;
}
