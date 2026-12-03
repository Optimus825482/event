import { NAV_ICONS } from "@/components/ui/icons";
import type { NavIconName } from "@/features/auth/nav";

/** Menü simgesi. Harita `@/components/ui/icons` `NAV_ICONS`'tadır (uygulamanın tek simge arşivi). */
export function NavIcon({ name, className }: { name: NavIconName; className?: string }) {
  const Icon = NAV_ICONS[name];
  return <Icon aria-hidden="true" className={className} />;
}
