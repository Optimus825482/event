// Para gösterimi (saf): uygulamadaki tek biçimlendirici. Tutar dizgeden biçimlenir; `Number`/`parseFloat` yok,
// bu yüzden büyük tutarlarda kuruş kaybı olmaz. Simge başta, Türkçe ayraçlarla: "₺1.234,50".

const SYMBOLS: Record<string, string> = { TRY: "₺", USD: "$", EUR: "€", GBP: "£" };

const AMOUNT_PATTERN = /^(-?)(\d+)(?:\.(\d{1,2}))?$/;

/** Para birimi kodunun simgesi; bilinmeyen kodda `null`. */
export function currencySymbol(currency: string): string | null {
  return SYMBOLS[currency.trim().toUpperCase()] ?? null;
}

/** "1234567.8" → "1.234.567,80": binlik nokta, ondalık virgül, her zaman iki ondalık. Geçersiz girdi aynen döner. */
export function formatAmount(amount: string): string {
  const match = AMOUNT_PATTERN.exec(amount);
  if (!match) return amount;
  const [, sign = "", whole = "0", fraction = ""] = match;
  return `${sign}${whole.replace(/\B(?=(\d{3})+(?!\d))/g, ".")},${fraction.padEnd(2, "0")}`;
}

/**
 * "1234.5", "TRY" → "₺1.234,50"; negatifte "-₺1.234,50". Simgesi bilinmeyen para biriminde kod sonda kalır
 * ("1.234,50 CHF"). Geçersiz tutar dizgesi bozulmadan, kodla birlikte döner.
 */
export function formatCurrency(amount: string, currency: string): string {
  const symbol = currencySymbol(currency);
  const match = AMOUNT_PATTERN.exec(amount);
  if (!match || symbol === null) return `${formatAmount(amount)} ${currency}`;
  const negative = match[1] === "-";
  return `${negative ? "-" : ""}${symbol}${formatAmount(negative ? amount.slice(1) : amount)}`;
}

/** Önceden biçimlenmiş tutara ("12.500,00") simge ekler: "₺12.500,00"; simge yoksa kod sonda kalır. */
export function withCurrency(formatted: string, currency: string): string {
  const symbol = currencySymbol(currency);
  if (symbol === null) return `${formatted} ${currency}`;
  return formatted.startsWith("-") ? `-${symbol}${formatted.slice(1)}` : `${symbol}${formatted}`;
}
