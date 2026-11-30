// Finans sözlükleri. Saf modül: veritabanı ya da sunucu bağımlılığı yoktur.
// Veritabanı CHECK listeleri (`src/db/schema/finance.ts`) bu değerlerle aynı tutulur.

export const FINANCE_DIRECTIONS = ["expense", "income"] as const;
export type FinanceDirection = (typeof FINANCE_DIRECTIONS)[number];

export const FINANCE_DIRECTION_LABELS: Record<FinanceDirection, string> = {
  expense: "Gider",
  income: "Gelir",
};

export const FINANCE_CATEGORIES = [
  "artist_fee",
  "production",
  "fnb",
  "staff",
  "marketing",
  "sponsorship",
  "other",
] as const;
export type FinanceCategory = (typeof FINANCE_CATEGORIES)[number];

export const FINANCE_CATEGORY_LABELS: Record<FinanceCategory, string> = {
  artist_fee: "Sanatçı ücreti",
  production: "Prodüksiyon",
  fnb: "F&B maliyeti",
  staff: "Personel",
  marketing: "Pazarlama",
  sponsorship: "Sponsorluk",
  other: "Diğer",
};

/** Yöne göre izin verilen kategoriler; bilet geliri elle girilmez, sanatçı ücreti gelir olamaz. */
export const CATEGORIES_BY_DIRECTION: Record<FinanceDirection, readonly FinanceCategory[]> = {
  expense: ["artist_fee", "production", "fnb", "staff", "marketing", "other"],
  income: ["sponsorship", "other"],
};

/** Tutarın dayanağı: sabit tutar ya da kişi başı birim fiyat. */
export const FINANCE_BASES = ["fixed", "per_guest"] as const;
export type FinanceBasis = (typeof FINANCE_BASES)[number];

export const FINANCE_BASIS_LABELS: Record<FinanceBasis, string> = {
  fixed: "Sabit tutar",
  per_guest: "Kişi başı",
};

/** Kalemi giren departman. */
export const FINANCE_SOURCES = ["entertainment", "fnb"] as const;
export type FinanceSource = (typeof FINANCE_SOURCES)[number];

export const FINANCE_SOURCE_LABELS: Record<FinanceSource, string> = {
  entertainment: "Entertainment",
  fnb: "Food & Beverage",
};

/** F&B'nin kendi panelinden girebildiği gider kategorileri. */
export const FNB_COST_CATEGORIES = ["fnb", "staff"] as const satisfies readonly FinanceCategory[];
export type FnbCostCategory = (typeof FNB_COST_CATEGORIES)[number];

export const CASINO_COST_MODES = ["free", "transfer"] as const;
export type CasinoCostMode = (typeof CASINO_COST_MODES)[number];

export const CASINO_COST_MODE_LABELS: Record<CasinoCostMode, string> = {
  free: "Bedelsiz",
  transfer: "İç transfer fiyatı",
};

/** Transfer kipinde finans planının yönettiği otomatik gider kalemi: sabit etiket ve `note` işareti. */
export const CASINO_COST_ITEM_LABEL = "Casino maliyet payı";
export const CASINO_COST_ITEM_NOTE = "Casino maliyet payı planından otomatik oluşturuldu";

/** Otomatik kalem yalnızca gider yönünde ve işaretli notla tanınır. */
export function isCasinoCostItem(item: { direction: FinanceDirection; note: string | null }): boolean {
  return item.direction === "expense" && item.note === CASINO_COST_ITEM_NOTE;
}
