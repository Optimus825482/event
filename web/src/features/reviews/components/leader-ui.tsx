import type { ReactNode } from "react";
import type { EventStatus } from "@/domain/event-status";
import { EmptyState } from "@/components/layout/empty-state";
import { Badge } from "@/components/ui/badge";
import { SURFACE, SURFACE_PADDING } from "@/components/ui/surface";
import { EVENT_STATUS_LABELS } from "@/features/events/labels";
import { cn } from "@/lib/utils";
import { TREND_LABELS, type Trend } from "../leader-stats";
import { BAND_LABELS } from "../labels";
import type { RatingBand } from "../score";
import { APP_TIME_ZONE } from "@/lib/time-zone";

const dateTime = new Intl.DateTimeFormat("tr-TR", { dateStyle: "medium", timeStyle: "short", timeZone: APP_TIME_ZONE });
const dateOnly = new Intl.DateTimeFormat("tr-TR", { dateStyle: "medium", timeZone: APP_TIME_ZONE });

export function formatDateTime(iso: string): string {
  return dateTime.format(new Date(iso));
}

export function formatDate(iso: string): string {
  return dateOnly.format(new Date(iso));
}

/** Lider paneli istatistik kartı: camgöbeği vurgulu (eski lider arayüzü). */
export function LeaderStat({
  label,
  value,
  icon,
  hint,
}: {
  label: string;
  value: ReactNode;
  icon?: ReactNode;
  hint?: string;
}) {
  return (
    <div className={cn(SURFACE, SURFACE_PADDING.sm, "sm:p-4")}>
      <div className="flex items-center gap-3">
        {icon ? (
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-cyan-500/20 text-cyan-400">
            {icon}
          </div>
        ) : null}
        <div className="min-w-0">
          <p className="text-2xl font-bold text-white">{value}</p>
          <p className="truncate text-xs text-slate-400 sm:text-sm">{label}</p>
        </div>
      </div>
      {hint ? <p className="mt-2 text-xs text-slate-500">{hint}</p> : null}
    </div>
  );
}

export function EventStatusBadge({ status }: { status: string }) {
  const label = EVENT_STATUS_LABELS[status as EventStatus] ?? status;
  return <Badge variant="info">{label}</Badge>;
}

const BAND_VARIANT: Record<RatingBand, "destructive" | "warning" | "info" | "success"> = {
  very_bad: "destructive",
  bad: "destructive",
  average: "warning",
  good: "info",
  successful: "success",
  excellent: "success",
};

export function ScoreBadge({ score, band }: { score: number; band: RatingBand }) {
  return (
    <Badge variant={BAND_VARIANT[band]}>
      {score} · {BAND_LABELS[band]}
    </Badge>
  );
}

export function TrendText({ trend }: { trend: Trend | null }) {
  if (!trend) return <span className="text-slate-500">Yeterli veri yok</span>;
  const tone = trend === "up" ? "text-emerald-400" : trend === "down" ? "text-red-400" : "text-slate-300";
  return <span className={tone}>{TREND_LABELS[trend]}</span>;
}

/** Lider paneli açılamadığında (bağlı personel kaydı yok ya da yetki yok). */
export function LeaderNoAccess() {
  return (
    <EmptyState
      title="Kaptan paneli kullanılamıyor"
      description="Hesabınız bir personel kaydına bağlı değil ya da bu bölüme yetkiniz yok. Yöneticinizle iletişime geçin."
    />
  );
}

/** Tablo hücresindeki ad bağlantısı (bağlantı yalnızca adı kapsar; satır eylemi ayrıca gösterilir). */
export const LIST_LINK =
  "rounded-sm hover:text-cyan-300 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan-400";

export function SectionTitle({ children }: { children: ReactNode }) {
  return <h2 className="mb-3 text-lg font-semibold text-white">{children}</h2>;
}

export function Panel({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cn(SURFACE, SURFACE_PADDING.md, className)}>{children}</div>;
}
