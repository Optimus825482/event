import { ENTITY_ICONS, STATUS_ICONS, type LucideIcon } from "@/components/ui/icons";
import type { NotificationRow } from "../service";

type BadgeVariant = "secondary" | "info" | "warning" | "destructive";

export type PriorityStyle = { icon: LucideIcon; tile: string; badge: string; unreadCard: string; variant: BadgeVariant };

/** Öncelik renkleri: düşük gri, orta mavi, yüksek turuncu, acil kırmızı. `variant` rozet bileşeninin karşılığıdır. */
export const PRIORITY_STYLES: Record<NotificationRow["priority"], PriorityStyle> = {
  low: {
    icon: STATUS_ICONS.info,
    tile: "bg-slate-700/50 text-slate-300",
    badge: "border-slate-600 bg-slate-700/50 text-slate-300",
    unreadCard: "border-slate-500/50 bg-slate-800",
    variant: "secondary",
  },
  medium: {
    icon: ENTITY_ICONS.notification,
    tile: "bg-blue-500/20 text-blue-400",
    badge: "border-blue-500/30 bg-blue-500/20 text-blue-300",
    unreadCard: "border-blue-500/40 bg-blue-500/5",
    variant: "info",
  },
  high: {
    icon: STATUS_ICONS.warning,
    tile: "bg-amber-500/20 text-amber-400",
    badge: "border-amber-500/30 bg-amber-500/20 text-amber-300",
    unreadCard: "border-amber-500/40 bg-amber-500/5",
    variant: "warning",
  },
  urgent: {
    icon: STATUS_ICONS.error,
    tile: "bg-red-500/20 text-red-400",
    badge: "border-red-500/30 bg-red-500/20 text-red-300",
    unreadCard: "border-red-500/40 bg-red-500/5",
    variant: "destructive",
  },
};
