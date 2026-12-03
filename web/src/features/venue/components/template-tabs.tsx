import { ENTITY_ICONS, SECTION_ICONS } from "@/components/ui/icons";
import type { PolicyActor } from "@/features/auth/policy";
import { SectionTabs } from "@/features/staffing/components/section-tabs";
import { templateTabs, type TemplateTabKey } from "../template-sections";

/** F&B "Şablonlar" başlığının ortak sekme çubuğu: `/venues` ve `/fnb/templates/team`. */
export function TemplateTabs({ actor, active }: { actor: PolicyActor; active: TemplateTabKey }) {
  return (
    <SectionTabs
      label="Şablon türleri"
      tabs={templateTabs(actor).map((tab) => ({
        href: tab.href,
        label: tab.label,
        active: tab.key === active,
        icon: tab.key === "layout" ? <ENTITY_ICONS.venue /> : <SECTION_ICONS.team />,
      }))}
    />
  );
}
