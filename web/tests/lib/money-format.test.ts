import { describe, expect, it } from "vitest";
import { currencySymbol, formatAmount, formatCurrency, withCurrency } from "@/lib/money-format";

describe("para biçimi", () => {
  it.each([
    ["0.00", "TRY", "₺0,00"],
    ["1234567.8", "TRY", "₺1.234.567,80"],
    ["1000", "USD", "$1.000,00"],
    ["-879.25", "EUR", "-€879,25"],
    ["9999999999.99", "GBP", "£9.999.999.999,99"],
    ["1234.5", "CHF", "1.234,50 CHF"],
    ["bozuk", "TRY", "bozuk TRY"],
  ])("formatCurrency(%s, %s) = %s", (amount, currency, text) => {
    expect(formatCurrency(amount, currency)).toBe(text);
  });

  it("simge, tutar ve önceden biçimlenmiş değer", () => {
    expect(currencySymbol("try")).toBe("₺");
    expect(currencySymbol("XXX")).toBeNull();
    expect(formatAmount("12500.5")).toBe("12.500,50");
    expect(withCurrency("12.500,00", "TRY")).toBe("₺12.500,00");
    expect(withCurrency("-5,00", "USD")).toBe("-$5,00");
    expect(withCurrency("5,00", "CHF")).toBe("5,00 CHF");
  });
});
