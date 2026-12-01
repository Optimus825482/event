import { beforeEach, describe, expect, it } from "vitest";
import { db } from "@/db/client";
import { artistTaxes, formatRatePercent, parseRateInput } from "@/features/finance/artist-tax";
import { createFinanceItem, updateFinanceItem } from "@/features/finance/items-service";
import { getFinanceOverview } from "@/features/finance/overview";
import { getFinanceSummary } from "@/features/finance/queries";
import { createFinanceItemSchema, updateFinanceItemSchema } from "@/features/finance/schemas";
import { itemFormToInput, type ItemForm } from "@/features/finance/view-model";
import { managerActor, persistActor } from "../../helpers/actors";
import { truncateAll } from "../../helpers/db";
import * as f from "../../helpers/factories";

describe("artistTaxes (saf)", () => {
  it("stopaj net ücretten brütleştirilir, KDV brüt üzerinden hesaplanır", () => {
    expect(artistTaxes("100000.00", { withholdingRate: "10.00", vatRate: "20.00" })).toEqual({
      gross: "111111.11",
      withholding: "11111.11",
      vat: "22222.22",
    });
  });

  it("stopaj yoksa brüt nete eşittir; KDV yoksa 0'dır", () => {
    expect(artistTaxes("50000.00", { withholdingRate: null, vatRate: "16.00" })).toEqual({
      gross: "50000.00",
      withholding: "0.00",
      vat: "8000.00",
    });
    expect(artistTaxes("90.00", { withholdingRate: "10.00", vatRate: null })).toEqual({
      gross: "100.00",
      withholding: "10.00",
      vat: "0.00",
    });
  });

  it("yarım kuruş yukarı yuvarlanır; sıfır ücrette vergi yoktur", () => {
    // 0,05 × %10 = 0,005 → 0,01
    expect(artistTaxes("0.05", { withholdingRate: null, vatRate: "10.00" }).vat).toBe("0.01");
    expect(artistTaxes("0.00", { withholdingRate: "15.00", vatRate: "20.00" })).toEqual({
      gross: "0.00",
      withholding: "0.00",
      vat: "0.00",
    });
  });

  it("oran girdisi: virgül kabul edilir, boş metin oran yok demektir, geçersiz reddedilir", () => {
    expect(parseRateInput("10")).toBe("10.00");
    expect(parseRateInput(" 12,5 ")).toBe("12.50");
    expect(parseRateInput("")).toBeNull();
    expect(parseRateInput("100")).toBeUndefined();
    expect(parseRateInput("-5")).toBeUndefined();
    expect(parseRateInput("abc")).toBeUndefined();
    expect(formatRatePercent("10.00")).toBe("%10");
    expect(formatRatePercent("12.50")).toBe("%12,5");
  });
});

const form: ItemForm = {
  direction: "expense",
  category: "artist_fee",
  label: "Sanatçı",
  basis: "fixed",
  unit: "",
  estimated: "1000",
  actual: "",
  vendor: "",
  dueDate: "",
  paid: false,
  note: "",
  vatRate: "20",
  withholdingRate: "10",
};

describe("form ve şema", () => {
  it("sanatçı ücretinde oranlar gönderilir; başka kategoride yok sayılır", () => {
    expect(itemFormToInput(form)).toMatchObject({ ok: true, value: { vatRate: "20.00", withholdingRate: "10.00" } });
    expect(itemFormToInput({ ...form, category: "production" })).toMatchObject({
      ok: true,
      value: { vatRate: null, withholdingRate: null },
    });
    expect(itemFormToInput({ ...form, vatRate: "120" })).toMatchObject({
      ok: false,
      errors: { vatRate: "Oran 0 ile 99,99 arasında olmalı" },
    });
  });

  it("şema oranı kanonikleştirir; %100 ve üstünü reddeder", () => {
    const input = {
      eventId: "00000000-0000-4000-8000-000000000001",
      direction: "expense",
      category: "artist_fee",
      label: "Sanatçı",
      estimatedAmount: "1000",
      actualAmount: null,
      note: "",
    };
    expect(createFinanceItemSchema.parse({ ...input, vatRate: "16", withholdingRate: "10.5" })).toMatchObject({
      vatRate: "16.00",
      withholdingRate: "10.50",
    });
    expect(createFinanceItemSchema.parse(input)).toMatchObject({ vatRate: null, withholdingRate: null });
    expect(createFinanceItemSchema.safeParse({ ...input, withholdingRate: "100" }).success).toBe(false);
  });
});

describe("vergi satırları (veritabanı)", () => {
  beforeEach(async () => {
    await truncateAll();
  });

  function parseCreate(eventId: string, patch: Record<string, unknown> = {}) {
    return createFinanceItemSchema.parse({
      eventId,
      direction: "expense",
      category: "artist_fee",
      label: "Sanatçı ücreti",
      estimatedAmount: "100000",
      actualAmount: null,
      note: "",
      vatRate: "20",
      withholdingRate: "10",
      ...patch,
    });
  }

  it("stopaj ve KDV ayrı gider satırıdır; toplam gidere ve sanatçı ücretine eklenir", async () => {
    const event = await f.createEvent(db);
    const ent = await persistActor(db, managerActor("entertainment"));
    const item = await createFinanceItem(db, ent, parseCreate(event.id));
    expect(item).toMatchObject({ estimatedAmount: "100000.00", vatRate: "20.00", withholdingRate: "10.00" });

    const summary = await getFinanceSummary(db, event.id);
    expect(summary.items.map((i) => [i.label, i.estimatedAmount, i.actualAmount])).toEqual([
      ["Sanatçı ücreti", "100000.00", null],
      ["Sanatçı ücreti — Stopaj (%10)", "11111.11", null],
      ["Sanatçı ücreti — KDV (%20)", "22222.22", null],
    ]);
    expect(summary).toMatchObject({ estimatedExpense: "133333.33", actualExpense: "0.00", artistFee: "133333.33" });

    const overview = await getFinanceOverview(db, ent, event.id);
    expect(overview.items.map((i) => [i.id, i.tax, i.vatRate, i.withholdingRate])).toEqual([
      [item.id, null, "20.00", "10.00"],
      [`${item.id}:withholding`, "withholding", null, null],
      [`${item.id}:vat`, "vat", null, null],
    ]);
  });

  it("gerçekleşen tutar girilince vergi satırları da gerçekleşen üzerinden hesaplanır", async () => {
    const event = await f.createEvent(db);
    const ent = await persistActor(db, managerActor("entertainment"));
    await createFinanceItem(db, ent, parseCreate(event.id, { actualAmount: "90000" }));
    const summary = await getFinanceSummary(db, event.id);
    expect(summary.items.map((i) => i.actualAmount)).toEqual(["90000.00", "10000.00", "20000.00"]);
    expect(summary.actualExpense).toBe("120000.00");
  });

  it("oran kaldırılınca ya da kategori değişince vergi satırı düşer; sıfır oran satır üretmez", async () => {
    const event = await f.createEvent(db);
    const ent = await persistActor(db, managerActor("entertainment"));
    const item = await createFinanceItem(db, ent, parseCreate(event.id, { vatRate: "0" }));
    expect((await getFinanceSummary(db, event.id)).items.map((i) => i.label)).toEqual([
      "Sanatçı ücreti",
      "Sanatçı ücreti — Stopaj (%10)",
    ]);

    const patch = { id: item.id, label: "Sanatçı ücreti", estimatedAmount: "100000", actualAmount: null, note: "" };
    const moved = await updateFinanceItem(
      db,
      ent,
      updateFinanceItemSchema.parse({ ...patch, category: "production", vatRate: "20", withholdingRate: "10" }),
    );
    expect(moved).toMatchObject({ category: "production", vatRate: null, withholdingRate: null });
    expect((await getFinanceSummary(db, event.id)).estimatedExpense).toBe("100000.00");
  });
});
