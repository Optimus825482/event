import type { SECTION_ICONS } from "@/components/ui/icons";
import { can, type PolicyActor } from "@/features/auth/policy";
import { inDepartment, isAdmin } from "@/features/auth/scope";
import { SALES_SITE_READY } from "@/features/sales-site/ready";

export type SaleTabKey = "buyers" | "open" | "site" | "studio";
/** `icon`: `SECTION_ICONS` anahtarı (öğeye çevirmek sekme çubuğunun işidir; bu dosya JSX içermez). */
export type SaleTab = { key: SaleTabKey; href: string; label: string; icon?: keyof typeof SECTION_ICONS };

/**
 * Entertainment "Bilet Satış" başlığının sekmeleri; her sekme hedef sayfanın istediği izne göre görünür
 * (`/buyers` → `ticketing:view`, `/sales-site` → `events:view`, `/studio` → `events:view` ya da
 * `invitations:view`). Satış sitesi sekmesi yayın bayrağı kapalıyken kimseye gösterilmez. Başlık Entertainment'ın
 * alanıdır: `events:view` izni olsa da başka departmanın üyesine sekme çıkmaz.
 */
export function saleTabs(actor: PolicyActor): SaleTab[] {
  if (!isAdmin(actor) && !inDepartment(actor, "entertainment")) return [];
  const tabs: SaleTab[] = [];
  if (can(actor, "ticketing", "view")) tabs.push({ key: "buyers", href: "/buyers", label: "Müşteriler", icon: "customers" });
  if (can(actor, "ticketing", "view")) tabs.push({ key: "open", href: "/open-tickets", label: "Açık Biletler", icon: "openTickets" });
  if (SALES_SITE_READY && can(actor, "events", "view")) tabs.push({ key: "site", href: "/sales-site", label: "Satış Sitesi", icon: "content" });
  if (can(actor, "events", "view") || can(actor, "invitations", "view")) {
    tabs.push({ key: "studio", href: "/studio", label: "Görsel Tasarım Stüdyosu", icon: "templates" });
  }
  return tabs;
}

/** `/ticket-sales` girişinin yönleneceği ilk erişilebilir sekme; hiçbiri yoksa `null`. */
export function firstSaleTabHref(actor: PolicyActor): string | null {
  return saleTabs(actor)[0]?.href ?? null;
}
