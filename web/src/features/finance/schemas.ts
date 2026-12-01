import { z } from "zod";
import {
  CASINO_COST_ITEM_NOTE,
  CASINO_COST_MODES,
  CATEGORIES_BY_DIRECTION,
  FINANCE_BASES,
  FINANCE_CATEGORIES,
  FINANCE_DIRECTIONS,
  FNB_COST_CATEGORIES,
} from "./constants";
import { canonicalRate, RATE_PATTERN } from "./artist-tax";
import { fromMinor, MONEY_PATTERN, toMinor } from "./money";

const CATEGORY_MISMATCH = "Bu kategori seçilen yön için geçerli değil";
const RESERVED_NOTE = "Bu not sistem tarafından kullanılıyor; farklı bir not yazın";

/** Tutar girdisi: en fazla 9 tam basamak, 2 ondalık; çıktı her zaman 2 ondalıklı kanonik dizge. */
export const moneyAmount = z
  .string()
  .trim()
  .regex(MONEY_PATTERN, "Tutar geçersiz")
  .transform((value) => fromMinor(toMinor(value)));

const category = z.enum(FINANCE_CATEGORIES, { error: "Geçersiz kategori" });
const label = z.string().trim().min(1, "Kalem adı gerekli").max(120, "Kalem adı en fazla 120 karakter olabilir");
const note = z
  .string()
  .trim()
  .max(500, "Not en fazla 500 karakter olabilir")
  .nullish()
  .transform((value) => (value ? value : null))
  // Bu metin plandan otomatik oluşan Casino payı kalemini işaretler; elle yazılırsa kalem otomatik sanılır.
  .refine((value) => value !== CASINO_COST_ITEM_NOTE, RESERVED_NOTE);

const UNIT_REQUIRED = "Kişi başı tutar gerekli";

/** Kişi başı, tedarikçi ve ödeme alanları; verilmezse sabit tutarlı, ödenmemiş kalem. */
const itemExtras = {
  basis: z.enum(FINANCE_BASES, { error: "Geçersiz hesap yöntemi" }).default("fixed"),
  unitAmount: moneyAmount.nullable().default(null),
  vendor: z
    .string()
    .trim()
    .max(120, "Tedarikçi en fazla 120 karakter olabilir")
    .nullish()
    .transform((value) => (value ? value : null)),
  dueDate: z.iso
    .date("Vade tarihi geçersiz")
    .nullish()
    .transform((value) => (value ? value : null)),
  paid: z.boolean().default(false),
};

const taxRate = z
  .string()
  .trim()
  .regex(RATE_PATTERN, "Oran 0 ile 99,99 arasında olmalı")
  .transform(canonicalRate)
  .nullable()
  .default(null);

/** Sanatçı ücretinin KDV ve stopaj oranları (yüzde); başka kategoride yok sayılır. */
const artistTaxExtras = { vatRate: taxRate, withholdingRate: taxRate };

function requireUnit(value: { basis: string; unitAmount: string | null }, ctx: z.RefinementCtx) {
  if (value.basis === "per_guest" && value.unitAmount === null) {
    ctx.addIssue({ code: "custom", message: UNIT_REQUIRED, path: ["unitAmount"] });
  }
}

export const createFinanceItemSchema = z
  .object({
    eventId: z.uuid("Geçersiz etkinlik"),
    direction: z.enum(FINANCE_DIRECTIONS, { error: "Geçersiz yön" }),
    category,
    label,
    estimatedAmount: moneyAmount,
    actualAmount: moneyAmount.nullable(),
    note,
    ...itemExtras,
    ...artistTaxExtras,
  })
  .superRefine((value, ctx) => {
    requireUnit(value, ctx);
    if (!CATEGORIES_BY_DIRECTION[value.direction].includes(value.category)) {
      ctx.addIssue({ code: "custom", message: CATEGORY_MISMATCH, path: ["category"] });
    }
  });
type ItemExtraKey = keyof typeof itemExtras | keyof typeof artistTaxExtras;
/** Servis girdisi: ek alanlar isteğe bağlıdır (verilmeyen alan eklemede varsayılan, güncellemede değişmez). */
type WithOptionalExtras<T> = Omit<T, ItemExtraKey> & Partial<Pick<T, Extract<keyof T, ItemExtraKey>>>;
export type CreateFinanceItemInput = WithOptionalExtras<z.infer<typeof createFinanceItemSchema>>;

export const updateFinanceItemSchema = z
  .object({
    id: z.uuid("Geçersiz kalem"),
    category,
    label,
    estimatedAmount: moneyAmount,
    actualAmount: moneyAmount.nullable(),
    note,
    ...itemExtras,
    ...artistTaxExtras,
  })
  .superRefine(requireUnit);
export type UpdateFinanceItemInput = WithOptionalExtras<z.infer<typeof updateFinanceItemSchema>>;

const fnbCategory = z.enum(FNB_COST_CATEGORIES, { error: "F&B yalnızca F&B maliyeti ve Personel kalemi girebilir" });

/** F&B'nin kendi panelinden girdiği gider kalemi: yön her zaman gider, kategori F&B ya da Personel. */
export const createFnbCostSchema = z
  .object({
    eventId: z.uuid("Geçersiz etkinlik"),
    category: fnbCategory,
    label,
    estimatedAmount: moneyAmount,
    actualAmount: moneyAmount.nullable(),
    note,
    ...itemExtras,
  })
  .superRefine(requireUnit);
export type CreateFnbCostInput = z.infer<typeof createFnbCostSchema>;

export const updateFnbCostSchema = z
  .object({
    id: z.uuid("Geçersiz kalem"),
    category: fnbCategory,
    label,
    estimatedAmount: moneyAmount,
    actualAmount: moneyAmount.nullable(),
    note,
    ...itemExtras,
  })
  .superRefine(requireUnit);
export type UpdateFnbCostInput = z.infer<typeof updateFnbCostSchema>;

export const deleteFinanceItemSchema = z.object({ id: z.uuid("Geçersiz kalem") });

export const financePlanSchema = z.object({
  eventId: z.uuid("Geçersiz etkinlik"),
  targetProfit: moneyAmount,
  casinoCostMode: z.enum(CASINO_COST_MODES, { error: "Geçersiz Casino payı seçeneği" }),
  casinoTransferPrice: moneyAmount,
});
export type FinancePlanInput = z.infer<typeof financePlanSchema>;
