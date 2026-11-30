import { EventImage } from "@/components/event-image";
import { PosterFallback } from "@/components/poster-fallback";
import { ButtonLink } from "@/components/ui/button";
import { saleStateLabel } from "@/features/plan/sale-state";
import { cn } from "@/lib/cn";
import type { EventCard as EventCardData } from "@/lib/core/contract";
import { formatMoney } from "@/lib/format";
import { imageUrl } from "@/lib/image-url";
import { formatEventDate, formatEventTime } from "@/lib/time-zone";

export function EventCard({
  event,
  headingLevel = 2,
}: {
  event: EventCardData;
  headingLevel?: 2 | 3;
}): React.JSX.Element {
  const open = event.saleState === "open";
  const Heading = headingLevel === 3 ? "h3" : "h2";
  const src = imageUrl(event.coverImage ?? event.artistImage);
  const dateLabel = formatEventDate(event.startsAt);
  const timeLabel = formatEventTime(event.startsAt);

  return (
    <article className="group flex flex-col overflow-hidden rounded-[16px] border border-line bg-surface transition-[transform,border-color,background-color] duration-150 hover:-translate-y-0.5 hover:border-gold motion-reduce:transform-none motion-reduce:translate-y-0">
      <div className="relative aspect-[4/3] w-full overflow-hidden bg-surface-raised">
        <EventImage
          src={src}
          alt={event.artistName ?? event.name}
          className="h-full w-full object-cover object-[center_20%] transition-transform duration-300 group-hover:scale-[1.03]"
          fallback={<PosterFallback title={event.artistName ?? event.name} subtitle={dateLabel} className="h-full w-full" />}
        />
        <span
          className={cn(
            "pointer-events-none absolute top-3 right-3 rounded-full border border-line bg-bg/80 px-2.5 py-1 text-xs font-semibold backdrop-blur-md",
            open ? "text-success" : "text-danger",
          )}
        >
          {saleStateLabel(event.saleState)}
        </span>
      </div>
      <div className="flex flex-1 flex-col gap-1.5 p-[18px]">
        <p className="text-sm font-semibold text-gold-bright">{`${dateLabel} · ${timeLabel}`}</p>
        <Heading className="line-clamp-2 break-words text-[26px] leading-[1.1] text-ivory">{event.name}</Heading>
        {event.artistName ? <p className="line-clamp-2 break-words text-sm text-muted">{event.artistName}</p> : null}
        {event.minPrice !== null ? (
          <p className="text-sm text-ivory">{`Başlangıç: ${formatMoney(event.minPrice, event.currency)}`}</p>
        ) : null}
        <div className="mt-auto flex gap-2 pt-3.5">
          <ButtonLink href={`/etkinlik/${event.id}`} variant="glass" className="min-h-10 flex-1 px-4 py-2 text-sm">
            Detaylar
          </ButtonLink>
          {open ? (
            <ButtonLink href={`/etkinlik/${event.id}#bilet-al`} variant="gold" className="min-h-10 flex-1 px-4 py-2 text-sm">
              Bilet Al
            </ButtonLink>
          ) : null}
        </div>
      </div>
    </article>
  );
}
