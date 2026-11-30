import { can, type PolicyActor } from "@/features/auth/policy";

export type TemplateTabKey = "layout" | "team";
export type TemplateTab = { key: TemplateTabKey; href: string; label: string };

/**
 * F&B "Şablonlar" başlığının sekmeleri; her sekme hedef sayfanın istediği izne göre görünür
 * (`/venues` → `venues:view`, `/fnb/templates/team` → `staff:view`).
 */
export function templateTabs(actor: PolicyActor): TemplateTab[] {
  const tabs: TemplateTab[] = [];
  if (can(actor, "venues", "view")) tabs.push({ key: "layout", href: "/venues", label: "Yerleşim Şablonları" });
  if (can(actor, "staff", "view")) tabs.push({ key: "team", href: "/fnb/templates/team", label: "Ekip Şablonları" });
  return tabs;
}

/** `/fnb/templates` girişinin yönleneceği ilk erişilebilir sekme; hiçbiri yoksa `null`. */
export function firstTemplateTabHref(actor: PolicyActor): string | null {
  return templateTabs(actor)[0]?.href ?? null;
}
