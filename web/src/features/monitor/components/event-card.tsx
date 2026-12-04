import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { EVENT_STATUS_LABELS } from "@/features/events/labels";
import { APP_TIME_ZONE } from "@/lib/time-zone";
import { formatRate } from "@/features/archive/format";
import { omsHref } from "../constants";
import type { MonitorEventCard } from "../event-list";
import { formatCompactMoney } from "../format";

const DATE_FORMAT = new Intl.DateTimeFormat("tr-TR", {
  timeZone: APP_TIME_ZONE,
  day: "numeric",
  month: "short",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
});

const STATUS_VARIANT = {
  draft: "secondary",
  published: "info",
  active: "success",
  completed: "outline",
  cancelled: "destructive",
} as const;

/** Doluluk çubuğu: uzunlukla (transform) anlatır; yüzde metni yanında durur, kapasite yoksa "—". */
function OccupancyBar({ rate }: { rate: number | null }) {
  const percent = rate === null ? null : Math.round(rate * 1000) / 10;
  return (
    <div className="flex items-center gap-2">
      <div
        role={percent === null ? undefined : "progressbar"}
        aria-label="Doluluk"
        aria-valuemin={percent === null ? undefined : 0}
        aria-valuemax={percent === null ? undefined : 100}
        aria-valuenow={percent ?? undefined}
        aria-hidden={percent === null ? true : undefined}
        className="h-1.5 min-w-0 flex-1 overflow-hidden rounded-full bg-white/10"
      >
        <div
          className="h-full w-full origin-left rounded-full bg-gold transition-transform duration-300 ease-out motion-reduce:transition-none"
          style={{ transform: `scaleX(${rate ?? 0})` }}
        />
      </div>
      <span className="w-12 shrink-0 text-right text-xs tabular-nums text-muted-foreground">
        {rate === null ? "—" : formatRate(Math.round(rate * 1000) / 10)}
      </span>
    </div>
  );
}

/** Etkinlik kartı: tüm kart bir bağlantıdır (en az 44 px). Uzun ad/salon kırpılır, rozet ve tutar kaymaz. */
export function EventCard({ card }: { card: MonitorEventCard }) {
  const startsAt = DATE_FORMAT.format(new Date(card.startsAt));
  const netLabel = card.net?.kind === "estimated" ? "Tahmini kâr" : "Kâr";
  return (
    <Link
      href={omsHref(card.id, "ozet")}
      className="flex min-h-11 touch-manipulation select-none flex-col gap-3 rounded-xl border border-white/10 bg-card p-4 shadow-surface outline-none transition-[transform,background-color] duration-150 ease-out hover:bg-surface-hover focus-visible:ring-[3px] focus-visible:ring-gold/70 active:scale-[0.98] motion-reduce:transition-none motion-reduce:active:scale-100"
    >
      <div className="flex items-start gap-2">
        <h3 className="line-clamp-2 min-w-0 flex-1 break-words text-base font-semibold leading-snug text-white [overflow-wrap:anywhere]">
          {card.name}
        </h3>
        <Badge variant={STATUS_VARIANT[card.status]} className="mt-0.5">
          {EVENT_STATUS_LABELS[card.status]}
        </Badge>
      </div>
      <div className="min-w-0 text-sm text-muted-foreground">
        <p className="truncate tabular-nums">{startsAt}</p>
        {card.venueName ? <p className="truncate">{card.venueName}</p> : null}
      </div>
      {card.status === "completed" || card.status === "cancelled" ? null : <OccupancyBar rate={card.occupancyRate} />}
      {card.net ? (
        <div className="flex items-baseline justify-between gap-3 border-t border-white/10 pt-3">
          <span className="min-w-0 truncate text-xs text-muted-foreground">{netLabel}</span>
          <span className="shrink-0 text-base font-semibold tabular-nums text-white">
            {formatCompactMoney(card.net.amount, card.currency)}
          </span>
        </div>
      ) : null}
    </Link>
  );
}
