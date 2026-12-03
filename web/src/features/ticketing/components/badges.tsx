import { Badge } from "@/components/ui/badge";
import { STATUS_ICONS } from "@/components/ui/icons";
import { cn } from "@/lib/utils";
import { DEMO_BADGE, orderStatusLabel } from "../view-model";

const BASE = "inline-flex items-center rounded-full border px-2 py-0.5 text-xs font-semibold whitespace-nowrap";

const STATUS_BADGE = {
  paid: { variant: "success", Icon: STATUS_ICONS.success },
  pending: { variant: "warning", Icon: STATUS_ICONS.pending },
  cancelled: { variant: "destructive", Icon: STATUS_ICONS.cancelled },
} as const;

export function OrderStatusBadge({ status, className }: { status: "pending" | "paid" | "cancelled"; className?: string }) {
  const { variant, Icon } = STATUS_BADGE[status];
  return (
    <Badge variant={variant} className={className}>
      <Icon aria-hidden />
      {orderStatusLabel(status)}
    </Badge>
  );
}

export function DemoBadge({ className }: { className?: string }) {
  return <span className={cn(BASE, "border-fuchsia-400/50 bg-fuchsia-500/15 text-fuchsia-200", className)}>{DEMO_BADGE}</span>;
}

/** Demo siparişin açıklama şeridi. */
export function DemoNotice({ text, className }: { text: string; className?: string }) {
  return (
    <p
      role="note"
      className={cn("rounded-md border border-fuchsia-400/40 bg-fuchsia-500/10 px-3 py-2 text-sm text-fuchsia-100", className)}
    >
      {text}
    </p>
  );
}
