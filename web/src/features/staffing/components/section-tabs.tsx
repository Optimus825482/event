import Link from "next/link";
import type { ReactNode } from "react";
import { TAB_BAR, tabLinkClass, type TabTone } from "@/components/ui/tab-styles";
import { cn } from "@/lib/utils";

export type SectionTabItem = {
  href: string;
  label: string;
  active: boolean;
  /** Etiketin önündeki simge (öğe, ör. `<SECTION_ICONS.templates />`); 16px'e sabitlenir, aria-hidden olur. */
  icon?: ReactNode;
};

/**
 * Bölüm sekme çubuğu (F&B: Şablonlar, Ekip, Etkinlikler; Entertainment: Bilet Satış). Sekmeler bağlantıdır; etkin olan
 * `aria-current="page"` taşır. Dar ekranda satır kaymaz, çubuk yatay kaydırılır.
 */
export function SectionTabs({
  label,
  tabs,
  className,
  tone = "cyan",
}: {
  label: string;
  tabs: readonly SectionTabItem[];
  className?: string;
  /** Modül vurgu rengi: F&B `cyan`, Entertainment `blue`, ayarlar `amber`. */
  tone?: TabTone;
}) {
  if (tabs.length === 0) return null;
  return (
    <nav aria-label={label} className={cn("mb-6 flex", TAB_BAR, className)}>
      {tabs.map((tab) => (
        <Link
          key={tab.href}
          href={tab.href}
          aria-current={tab.active ? "page" : undefined}
          className={tabLinkClass(tab.active, tone)}
        >
          {tab.icon ? <span aria-hidden="true" className="contents">{tab.icon}</span> : null}
          {tab.label}
        </Link>
      ))}
    </nav>
  );
}
