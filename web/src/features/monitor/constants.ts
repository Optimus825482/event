export const PANEL_NAME = "Eventflow OMS";
export const PANEL_FULL_NAME = "Eventflow OMS (Operation Monitoring System)";
export const OMS_BASE_PATH = "/oms";
export const OMS_API_PATH = "/api/oms";
/** Üst düzey "Satış Sitesi" bölümü (site geneli, etkinlik bazlı değil). */
export const OMS_SITE_PATH = "/oms/satis-sitesi";
export const OMS_THEME_COLOR = "#0f172a";

export const OMS_TABS = [
  { key: "ozet", label: "Özet", segment: "" },
  { key: "salon", label: "Salon", segment: "salon" },
  { key: "finans", label: "Finans", segment: "finans" },
  { key: "satis", label: "Satış", segment: "satis" },
  { key: "asamalar", label: "Aşamalar", segment: "asamalar" },
  { key: "rapor", label: "Rapor", segment: "rapor" },
] as const;

export type OmsTab = (typeof OMS_TABS)[number]["key"];

/** Etkinliğin OMS sekme adresi: özet `/oms/e/<id>`, diğerleri `/oms/e/<id>/<segment>`. */
export function omsHref(eventId: string, tab: OmsTab): string {
  const segment = OMS_TABS.find((t) => t.key === tab)?.segment ?? "";
  return segment ? `${OMS_BASE_PATH}/e/${eventId}/${segment}` : `${OMS_BASE_PATH}/e/${eventId}`;
}
