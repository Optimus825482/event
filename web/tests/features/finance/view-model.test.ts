import { describe, expect, it } from "vitest";
import type { RecommendationView } from "@/features/finance/recommendation-service";
import {
  coefficientsDirty,
  finalPricesFromForm,
  itemFormToInput,
  priceRows,
  recommendationStamp,
  recommendationNote,
  summaryCards,
  type ItemForm,
} from "@/features/finance/view-model";
import { buildFinanceRevenue } from "@/features/finance/revenue";

const AMOUNT_ERROR = "Tutarı binlik ayırıcı olmadan yazın (örn. 12500,50)";

const baseForm: ItemForm = {
  direction: "expense",
  category: "production",
  label: "Ses sistemi",
  basis: "fixed",
  unit: "",
  estimated: "12500,5",
  actual: "",
  vendor: "",
  dueDate: "",
  paid: false,
  note: "Not",
  vatRate: "",
  withholdingRate: "",
};

function view(partial: Partial<RecommendationView> & { distributable?: string }): RecommendationView {
  const { distributable = "1000.00", ...rest } = partial;
  return {
    reason: "ok",
    prices: { standard: null, premium: null, vip: null },
    base: "0.00",
    assumptions: {
      estimatedExpense: "0.00",
      targetProfit: "0.00",
      estimatedOtherIncome: "0.00",
      casinoCostMode: "free",
      casinoCapacity: 0,
      casinoShare: "0.00",
      distributable,
      locaOnline: false,
      seats: { standard: 1, premium: 0, vip: 0 },
      coefficients: { standard: "1.000", premium: "1.000", vip: "1.000" },
    },
    ...rest,
  };
}

describe("summaryCards", () => {
  const revenue = buildFinanceRevenue({
    seats: { standard: 100, premium: 20, vip: 0 },
    prices: {
      standard: { finalPrice: "500.00", recommendedPrice: "450.00" },
      premium: { finalPrice: "1000.00", recommendedPrice: null },
      vip: { finalPrice: null, recommendedPrice: null },
    },
    sales: {
      standard: { issued: 10, revenue: "5000.00" },
      premium: { issued: 1, revenue: "1000.00" },
      vip: { issued: 0, revenue: "0.00" },
    },
    estimatedExpense: "60000.00",
    actualExpense: "5.00",
    estimatedOtherIncome: "2000.00",
    actualOtherIncome: "1234.50",
    casinoShare: "0.00",
    autoCasinoItem: null,
  });

  it("gelire bilet gelirini katar ve neti hedefle karşılaştırır", () => {
    const cards = summaryCards({
      currency: "TRY",
      revenue,
      summary: { estimatedOtherIncome: "2000.00", actualOtherIncome: "1234.50", targetProfit: "10000.00" },
    } as Parameters<typeof summaryCards>[0]);
    expect(cards.map((card) => [card.key, card.value])).toEqual([
      ["estimatedIncome", "72.000,00 TRY"],
      ["estimatedExpense", "60.000,00 TRY"],
      ["estimatedNet", "12.000,00 TRY"],
      ["actualIncome", "7.234,50 TRY"],
      ["actualExpense", "5,00 TRY"],
      ["actualNet", "7.229,50 TRY"],
    ]);
    expect(cards[0]?.hint).toBe("Bilet 70.000,00 TRY (kesin fiyatla) · Diğer 2.000,00 TRY");
    expect(cards[3]?.hint).toBe("Bilet 6.000,00 TRY (11 bilet) · Diğer 1.234,50 TRY");
    expect(cards[2]?.difference).toEqual({ text: "Hedefin 2.000,00 TRY üstünde", warning: false });
    expect(cards[5]?.difference).toEqual({ text: "Hedefin 2.770,50 TRY altında", warning: true });
    expect(cards[5]?.negative).toBe(false);
  });
});

describe("priceRows", () => {
  it("sıra, biçim ve zorunluluk", () =>
    expect(
      priceRows({
        seats: { standard: 8, premium: 2, vip: 0 },
        missingFinalPrice: ["premium"],
        seatPrices: {
          standard: { finalPrice: "9000.00", recommendedPrice: "8334.00", coefficient: "1.000" },
          premium: { finalPrice: null, recommendedPrice: "16667.00", coefficient: "2.000" },
          vip: { finalPrice: null, recommendedPrice: null, coefficient: "1.000" },
        },
      }),
    ).toEqual([
      { category: "standard", label: "Standart", seats: 8, coefficient: "1.000", recommended: "8.334,00", finalPrice: "9000,00", required: false },
      { category: "premium", label: "Premium", seats: 2, coefficient: "2.000", recommended: "16.667,00", finalPrice: "", required: true },
      { category: "vip", label: "VIP", seats: 0, coefficient: "1.000", recommended: null, finalPrice: "", required: false },
    ]));
});

describe("itemFormToInput", () => {
  it("virgüllü tutar kanonikleşir, boş gerçekleşen null olur", () => {
    expect(itemFormToInput(baseForm)).toEqual({
      ok: true,
      value: {
        direction: "expense",
        category: "production",
        label: "Ses sistemi",
        basis: "fixed",
        unitAmount: null,
        estimatedAmount: "12500.50",
        actualAmount: null,
        vendor: "",
        dueDate: null,
        paid: false,
        note: "Not",
        vatRate: null,
        withholdingRate: null,
      },
    });
  });

  it("kişi başı kalemde birim fiyat zorunludur; tahmini tutar 0 gönderilir", () => {
    const perGuest = { ...baseForm, basis: "per_guest" as const, estimated: "", unit: "850,5", dueDate: "2027-02-01", paid: true };
    const result = itemFormToInput(perGuest);
    expect(result.ok && result.value).toMatchObject({
      basis: "per_guest",
      unitAmount: "850.50",
      estimatedAmount: "0.00",
      dueDate: "2027-02-01",
      paid: true,
    });
    expect(itemFormToInput({ ...perGuest, unit: "" })).toEqual({ ok: false, errors: { unit: AMOUNT_ERROR } });
  });

  it("dolu gerçekleşen kanonikleşir", () => {
    const result = itemFormToInput({ ...baseForm, actual: "10,5" });
    expect(result.ok && result.value.actualAmount).toBe("10.50");
  });

  it("binlik ayırıcılı tutar alan hatasıdır", () => {
    expect(itemFormToInput({ ...baseForm, estimated: "12.500,50" })).toEqual({
      ok: false,
      errors: { estimated: AMOUNT_ERROR },
    });
  });

  it("gerçekleşen için de hata verir", () => {
    expect(itemFormToInput({ ...baseForm, actual: "1.000,00" })).toEqual({
      ok: false,
      errors: { actual: AMOUNT_ERROR },
    });
  });
});

describe("finalPricesFromForm", () => {
  it("hatalı alan adlandırılır; boş alanlar fiyatı kaldırmak için null olur", () => {
    expect(finalPricesFromForm({ standard: "9000", premium: "", vip: "x" })).toEqual({
      ok: false,
      errors: { vip: AMOUNT_ERROR },
    });
    expect(finalPricesFromForm({ standard: "9000", premium: "", vip: "" })).toEqual({
      ok: true,
      prices: { standard: "9000.00", premium: null, vip: null },
    });
  });

  it("hepsi boşsa tüm fiyatlar null döner", () => {
    expect(finalPricesFromForm({ standard: " ", premium: "", vip: "" })).toEqual({
      ok: true,
      prices: { standard: null, premium: null, vip: null },
    });
  });
});

describe("recommendationNote", () => {
  it("üç durumu ayırır", () => {
    expect(recommendationNote(view({ reason: "no_seats" }))).toBe("Satılabilir sandalye yok");
    expect(recommendationNote(view({ distributable: "0.00" }))).toBe(
      "Gelirler gideri ve hedef kârı karşılıyor; önerilen fiyat 0",
    );
    expect(recommendationNote(view({ distributable: "5000.00" }))).toBeNull();
  });
});

describe("coefficientsDirty", () => {
  const saved = { standard: "1.000", premium: "2.000", vip: "1.500" };
  it("sayısal olarak eşit girdi kirli değildir", () => {
    expect(coefficientsDirty({ standard: "1", premium: "2,0", vip: "1.5" }, saved)).toBe(false);
  });
  it("farklı ya da geçersiz girdi kirlidir", () => {
    expect(coefficientsDirty({ ...saved, premium: "2.5" }, saved)).toBe(true);
    expect(coefficientsDirty({ ...saved, vip: "x" }, saved)).toBe(true);
    expect(coefficientsDirty({ ...saved, vip: "" }, saved)).toBe(true);
  });
});

describe("recommendationStamp", () => {
  const base = {
    summary: { estimatedExpense: "1.00" },
    plan: { targetProfit: "0.00", casinoCostMode: "free", casinoTransferPrice: "0.00" },
    seats: { standard: 1, premium: 0, vip: 0 },
    seatPrices: {
      standard: { finalPrice: null, recommendedPrice: null, coefficient: "1.000" },
      premium: { finalPrice: null, recommendedPrice: null, coefficient: "1.000" },
      vip: { finalPrice: null, recommendedPrice: null, coefficient: "1.000" },
    },
  } as unknown as Parameters<typeof recommendationStamp>[0];

  it("katsayı değişince değişir", () => {
    const changed = {
      ...base,
      seatPrices: { ...base.seatPrices, premium: { ...base.seatPrices.premium, coefficient: "2.000" } },
    };
    expect(recommendationStamp(changed)).not.toBe(recommendationStamp(base));
  });
  it("tavsiye ve kesin fiyat değişince değişmez", () => {
    const changed = {
      ...base,
      seatPrices: { ...base.seatPrices, standard: { finalPrice: "5.00", recommendedPrice: "4.00", coefficient: "1.000" } },
    };
    expect(recommendationStamp(changed)).toBe(recommendationStamp(base));
  });
});
