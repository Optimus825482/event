import { describe, expect, it } from "vitest";
import { parseFinanceTab } from "@/features/finance/tabs";

describe("parseFinanceTab", () => {
  it("bilinen sekmeleri olduğu gibi döndürür", () => {
    expect(parseFinanceTab("grafikler")).toBe("grafikler");
    expect(parseFinanceTab("fiyatlandirma")).toBe("fiyatlandirma");
    expect(parseFinanceTab("gelir-gider")).toBe("gelir-gider");
  });

  it("bilinmeyen, boş ve eksik değerlerde Grafikler'e düşer", () => {
    expect(parseFinanceTab("bilinmeyen")).toBe("grafikler");
    expect(parseFinanceTab("Fiyatlandirma")).toBe("grafikler");
    expect(parseFinanceTab("")).toBe("grafikler");
    expect(parseFinanceTab(undefined)).toBe("grafikler");
    expect(parseFinanceTab(null)).toBe("grafikler");
  });

  it("yinelenen parametrede ilk değeri kullanır", () => {
    expect(parseFinanceTab(["gelir-gider", "fiyatlandirma"])).toBe("gelir-gider");
    expect(parseFinanceTab([])).toBe("grafikler");
  });
});
