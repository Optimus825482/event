import Link from "next/link";
import { SECTION_ICONS } from "@/components/ui/icons";
import { TAB_BAR, tabLinkClass } from "@/components/ui/tab-styles";
import { cn } from "@/lib/utils";
import type { SiteTab } from "../tabs";

export function SiteTabs({
  eventId,
  active,
  canSeeOrders,
}: {
  eventId: string;
  active: SiteTab;
  canSeeOrders: boolean;
}) {
  const linkClass = (isActive: boolean) => tabLinkClass(isActive);

  return (
    <nav aria-label="Etkinlik satış sitesi sekmeleri" className={cn("flex w-fit", TAB_BAR)}>
      <Link
        href={`/sales-site/${eventId}`}
        aria-current={active === "icerik" ? "page" : undefined}
        className={linkClass(active === "icerik")}
      >
        <SECTION_ICONS.content aria-hidden />
        Site içeriği
      </Link>
      <Link
        href={`/sales-site/${eventId}?tab=bilet`}
        aria-current={active === "bilet" ? "page" : undefined}
        className={linkClass(active === "bilet")}
      >
        <SECTION_ICONS.eTicket aria-hidden />
        E-bilet & QR
      </Link>
      {canSeeOrders ? (
        <Link
          href={`/sales-site/${eventId}?tab=siparisler`}
          aria-current={active === "siparisler" ? "page" : undefined}
          className={linkClass(active === "siparisler")}
        >
          <SECTION_ICONS.orders aria-hidden />
          Siparişler
        </Link>
      ) : null}
    </nav>
  );
}
