import { SECTION_ICONS } from "@/components/ui/icons";
import type { PolicyActor } from "@/features/auth/policy";
import { SectionTabs } from "@/features/staffing/components/section-tabs";
import { saleTabs, type SaleTabKey } from "../sale-sections";

/** Entertainment "Bilet Satış" başlığının ortak sekme çubuğu: `/buyers`, `/sales-site` ve `/studio`. */
export function SaleTabs({ actor, active }: { actor: PolicyActor; active: SaleTabKey }) {
  return (
    <SectionTabs
      label="Bilet satış bölümleri"
      tone="blue"
      className="mx-auto w-full max-w-[1600px]"
      tabs={saleTabs(actor).map((tab) => {
        const Icon = tab.icon ? SECTION_ICONS[tab.icon] : null;
        return { href: tab.href, label: tab.label, active: tab.key === active, icon: Icon ? <Icon /> : undefined };
      })}
    />
  );
}
