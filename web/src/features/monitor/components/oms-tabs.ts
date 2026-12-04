import type { NavIconName } from "@/features/auth/nav";
import type { OmsTab } from "../constants";

/** Sekme simgeleri: uygulamanın simge arşivindeki menü simgeleri (yeni simge eklenmez). */
export const OMS_TAB_ICONS: Record<OmsTab, NavIconName> = {
  ozet: "layout-dashboard",
  salon: "table",
  finans: "wallet",
  satis: "ticket",
  asamalar: "activity",
  rapor: "bar-chart",
};
