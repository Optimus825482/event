import Link from "next/link";
import { TAB_BAR, tabLinkClass } from "@/components/ui/tab-styles";
import { cn } from "@/lib/utils";
import type { EventSection, EventSectionKey } from "../sections";

/**
 * Etkinlik bölüm çubuğu. `href` bir işlev olduğundan istemciye geçirilemez; sunucu bileşenidir.
 * Görünür bölüm 2'den azsa çizilmez. Dar ekranda çubuk kendi içinde yatay kaydırılır.
 */
export function EventSectionNav({
  eventId,
  sections,
  active,
}: {
  eventId: string;
  sections: EventSection[];
  active: EventSectionKey;
}) {
  if (sections.length < 2) return null;
  return (
    <nav aria-label="Etkinlik bölümleri" className={cn("w-fit", TAB_BAR)}>
      <ul className="flex w-max gap-1">
        {sections.map(({ icon: Icon, ...section }) => (
          <li key={section.key}>
            <Link
              href={section.href(eventId)}
              aria-current={section.key === active ? "page" : undefined}
              className={tabLinkClass(section.key === active)}
            >
              <Icon aria-hidden="true" />
              {section.label}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
