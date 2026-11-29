export const SITE_TABS = ["icerik", "bilet", "siparisler"] as const;
export type SiteTab = (typeof SITE_TABS)[number];

export function parseSiteTab(raw: string | readonly string[] | undefined, canSeeOrders: boolean): SiteTab {
  if (raw === "siparisler" && canSeeOrders) return "siparisler";
  if (raw === "bilet") return "bilet";
  return "icerik";
}
