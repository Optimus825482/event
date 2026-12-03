import { Badge } from "@/components/ui/badge";
import { ENTITY_ICONS, STATUS_ICONS } from "@/components/ui/icons";
import type { ReservationStatus } from "@/domain/reservation-status";
import { RESERVATION_STATUS_LABELS } from "../labels";

type BadgeVariant = "success" | "warning" | "destructive" | "info" | "secondary";

/** Durum → rozet rengi: onaylı yeşil, bekleyen amber, iptal kırmızı, giriş mavi, gelmedi gri. */
const STATUS_BADGES: Record<ReservationStatus, { variant: BadgeVariant; icon: typeof STATUS_ICONS.success | null }> = {
  confirmed: { variant: "success", icon: STATUS_ICONS.success },
  pending: { variant: "warning", icon: STATUS_ICONS.pending },
  cancelled: { variant: "destructive", icon: STATUS_ICONS.cancelled },
  checked_in: { variant: "info", icon: ENTITY_ICONS.checkIn },
  no_show: { variant: "secondary", icon: null },
};

export function ReservationStatusBadge({ status, className }: { status: ReservationStatus; className?: string }) {
  const { variant, icon: Icon } = STATUS_BADGES[status];
  return (
    <Badge variant={variant} className={className}>
      {Icon ? <Icon aria-hidden /> : null}
      {RESERVATION_STATUS_LABELS[status]}
    </Badge>
  );
}
