// Arşiv gösterim biçimleri (saf). Para dizgeden biçimlenir; `Number`/`parseFloat` kullanılmaz.
import { formatCurrency } from "@/lib/money-format";

export const DEMO_NOTICE = "DEMO - gerçek ödeme alınmadı";

/** "1234567.8", "TRY" → "₺1.234.567,80": ortak biçimlendiriciye devreder (simge başta, Türkçe ayraçlar). */
export function formatMoney(amount: string, currency: string): string {
  return formatCurrency(amount, currency);
}

/** 42.9 → "%42,9"; tam sayıda ondalıksız ("%50"); veri yoksa "—". */
export function formatRate(rate: number | null): string {
  if (rate === null) return "—";
  return `%${String(rate).replace(".", ",")}`;
}

/** İşaretli tutar eksi ile mi başlıyor (negatif net görsel ayrımı için). */
export function isNegativeAmount(amount: string): boolean {
  return amount.startsWith("-") && /[1-9]/.test(amount);
}
