import { Clock, Radio, RefreshCw, WifiOff, type LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";
import { formatClock } from "../format";
import type { LiveStatus } from "../live-controller";

type Look = { icon: LucideIcon; iconClassName?: string; className: string };

/** Her durumun kendi simgesi ve metni vardır; renk yalnızca destekler (renk körlüğünde de ayırt edilir). */
const LOOKS: Record<LiveStatus, Look> = {
  live: { icon: Radio, className: "border-success/40 bg-success/10 text-success" },
  connecting: { icon: RefreshCw, iconClassName: "motion-safe:animate-spin", className: "border-warning/40 bg-warning/10 text-warning" },
  reconnecting: { icon: RefreshCw, iconClassName: "motion-safe:animate-spin", className: "border-warning/40 bg-warning/10 text-warning" },
  polling: { icon: Clock, className: "border-border bg-muted text-muted-foreground" },
  offline: { icon: WifiOff, className: "border-destructive/40 bg-destructive/10 text-destructive" },
};

function labelFor(status: LiveStatus, clock: string | null): string {
  switch (status) {
    case "live":
      return "Canlı";
    case "connecting":
    case "reconnecting":
      return "Yeniden bağlanıyor";
    case "polling":
      return clock ? `Son güncelleme ${clock}` : "Son güncelleme yok";
    case "offline":
      return clock ? `Çevrimdışı — son güncelleme ${clock}` : "Çevrimdışı";
  }
}

/** Canlı bağlantı göstergesi (dokunulmaz, yalnızca durum). Saat `Asia/Famagusta`, son başarılı anlık görüntüden. */
export function LiveIndicator({ status, lastUpdatedAt }: { status: LiveStatus; lastUpdatedAt: string | null }) {
  const look = LOOKS[status];
  const Icon = look.icon;
  const clock = lastUpdatedAt ? formatClock(lastUpdatedAt) || null : null;
  return (
    <p
      role="status"
      data-status={status}
      className={cn(
        "inline-flex h-7 shrink-0 select-none items-center gap-1.5 whitespace-nowrap rounded-full border px-2.5 text-xs font-medium tabular-nums",
        look.className,
      )}
    >
      <Icon aria-hidden="true" className={cn("size-3.5 shrink-0", look.iconClassName)} />
      <span>{labelFor(status, clock)}</span>
    </p>
  );
}
