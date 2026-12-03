/** Etkinlik Finans sayfasının sekmeleri; `?sekme=` arama parametresiyle derin bağlantı verilir. */
export const FINANCE_TABS = ["grafikler", "fiyatlandirma", "gelir-gider"] as const;

export type FinanceTab = (typeof FINANCE_TABS)[number];

export const DEFAULT_FINANCE_TAB: FinanceTab = "grafikler";

/** URL parametresi adı (`?sekme=fiyatlandirma`). */
export const FINANCE_TAB_PARAM = "sekme";

/** Bilinmeyen, boş ya da dizi gelen değerler varsayılan sekmeye (Grafikler) düşer. */
export function parseFinanceTab(value: string | string[] | null | undefined): FinanceTab {
  const raw = Array.isArray(value) ? value[0] : value;
  return FINANCE_TABS.find((tab) => tab === raw) ?? DEFAULT_FINANCE_TAB;
}
