import { type LucideIcon, SECTION_ICONS } from "@/components/ui/icons";
import { can, type Module, type PolicyActor } from "@/features/auth/policy";
import { FINANCE_READY } from "@/features/finance/ready";
import { TICKETING_READY } from "@/features/ticketing/ready";

export type EventSectionKey = "overview" | "organization" | "tables" | "finance" | "orders";

export type EventSection = {
  key: EventSectionKey;
  label: string;
  href: (eventId: string) => string;
  module: Module;
  ready: boolean;
  /** Sekmedeki simge (`SECTION_ICONS`); `EventSectionNav` 16px çizer. */
  icon: LucideIcon;
};

/** Etkinlik bölümleri, çubuktaki sırayla. `ready` false olan bölüm henüz yoktur ve hiç gösterilmez. */
export const EVENT_SECTIONS: readonly EventSection[] = [
  {
    key: "overview",
    label: "Genel",
    href: (id) => `/events/${id}`,
    module: "events",
    ready: true,
    icon: SECTION_ICONS.overview,
  },
  {
    key: "organization",
    label: "Organizasyon Alanı",
    href: (id) => `/events/${id}/organization`,
    module: "events",
    ready: true,
    icon: SECTION_ICONS.organization,
  },
  {
    key: "tables",
    label: "Masalar ve Satış",
    href: (id) => `/events/${id}/tables`,
    module: "ticketing",
    ready: true,
    icon: SECTION_ICONS.tables,
  },
  {
    key: "finance",
    label: "Finans",
    href: (id) => `/events/${id}/finance`,
    module: "finance",
    ready: FINANCE_READY,
    icon: SECTION_ICONS.finance,
  },
  {
    key: "orders",
    label: "Siparişler",
    href: (id) => `/events/${id}/orders`,
    module: "ticketing",
    ready: TICKETING_READY,
    icon: SECTION_ICONS.orders,
  },
];

/** Hazır olan ve modülünde görüntüleme yetkisi bulunan bölümler. */
export function visibleEventSections(actor: PolicyActor): EventSection[] {
  return EVENT_SECTIONS.filter((section) => section.ready && can(actor, section.module, "view"));
}
