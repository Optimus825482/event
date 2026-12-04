import { describe, expect, it } from "vitest";
import { formatCompactMoney } from "@/features/monitor/format";

// Intl sonucu dar/bölünmez boşluk içerebilir; karşılaştırma için normal boşluğa çevrilir.
const nb = (s: string) => s.replace(/[  ]/g, " ");

describe("formatCompactMoney", () => {
  it("milyon", () => expect(nb(formatCompactMoney("1840000.00", "TRY"))).toBe("₺1,84 Mn"));
  it("bin", () => expect(nb(formatCompactMoney("612000.00", "TRY"))).toBe("₺612 B"));
  it("negatif", () => expect(nb(formatCompactMoney("-612000.00", "TRY"))).toBe("-₺612 B"));
  it("küçük tutar kısaltılmaz, en çok 2 ondalık", () => {
    expect(nb(formatCompactMoney("612.50", "TRY"))).toBe("₺612,5");
    expect(nb(formatCompactMoney("0.00", "TRY"))).toBe("₺0");
  });
  it("sıfıra yuvarlanan eksi tutar eksi işareti taşımaz", () => {
    expect(nb(formatCompactMoney("-0.00", "TRY"))).toBe("₺0");
  });
  it("bilinmeyen para biriminde kod sonda kalır", () => {
    expect(nb(formatCompactMoney("1500000.00", "CHF"))).toBe("1,5 Mn CHF");
  });
  it("milyar", () => expect(nb(formatCompactMoney("2500000000.00", "USD"))).toBe("$2,5 Mr"));
  it("geçersiz tutar bozulmadan döner", () => expect(formatCompactMoney("abc", "TRY")).toBe("abc TRY"));
});
