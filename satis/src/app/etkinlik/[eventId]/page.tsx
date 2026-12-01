import type { Metadata } from "next";
import { headers } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { availabilityLabel, availabilitySignal, saleWindowNote } from "@/components/event/availability";
import { EventCountdown } from "@/components/event/event-countdown";
import { EventFacts } from "@/components/event/event-facts";
import { eventFacts } from "@/components/event/facts";
import { eventHeroMedia } from "@/components/event/hero-media";
import { InlineGuestPicker } from "@/components/event/inline-guest-picker";
import { PriceTiers } from "@/components/event/price-tiers";
import { ShareButton } from "@/components/event/share-button";
import { TicketDialog } from "@/components/event/ticket-dialog";
import { salonPath, ticketDialogNoscriptCss } from "@/components/event/ticket-dialog-shared";
import { eventVenue, VenueMap } from "@/components/event/venue-map";
import { EventImage } from "@/components/event-image";
import { PosterFallback } from "@/components/poster-fallback";
import { ButtonLink } from "@/components/ui/button";
import { Notice } from "@/components/ui/notice";
import { DEFAULT_PARTY_SIZE, PARTY_PARAM, parsePartySize } from "@/features/plan/party";
import { saleStateLabel } from "@/features/plan/sale-state";
import { env } from "@/lib/env";
import { formatMoney } from "@/lib/format";
import { formatEventDate, formatEventDay, formatEventTime } from "@/lib/time-zone";
import { buildEventJsonLd, eventPath, jsonLdString } from "../../_lib/seo";
import { eventMetadata, loadAvailability, loadEvent } from "./event-data";

// Her istekte çekirdek önbelleğinden okunur; derlemede çekirdeğe gidilmez.
export const dynamic = "force-dynamic";

type PageProps = {
  params: Promise<{ eventId: string }>;
  searchParams: Promise<{ kisi?: string | string[] }>;
};

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { eventId } = await params;
  return (await eventMetadata(eventId)) ?? {};
}

export default async function EventPage({ params, searchParams }: PageProps) {
  const [{ eventId }, sp] = await Promise.all([params, searchParams]);

  const loaded = await loadEvent(eventId);
  if (!loaded.ok) {
    return (
      <main className="page-gutter mx-auto max-w-[1180px] py-10">
        <Notice tone="error">{loaded.message}</Notice>
      </main>
    );
  }
  const event = loaded.event;
  if (!event) notFound();

  // Eski `/etkinlik/<id>?kisi=n#masa-secimi` bağlantıları salon sayfasına taşınır.
  const partySize = parsePartySize(sp.kisi, event.sale.maxSeatsPerOrder);
  if (partySize !== undefined) redirect(`${salonPath(event.id)}?${PARTY_PARAM}=${partySize}`);

  const saleOpen = event.sale.state === "open";
  // Canlı masa durumu yalnızca satış açıkken okunur; okunamazsa gösterge çıkmaz (tahmin yürütülmez).
  const [requestHeaders, availability] = await Promise.all([headers(), saleOpen ? loadAvailability(event.id) : null]);
  const nonce = requestHeaders.get("x-nonce");
  const signal = availabilitySignal(event, availability);
  const soldOut = signal?.kind === "sold_out";
  const canBuy = saleOpen && !soldOut;
  const windowNote = saleWindowNote(event.sale);

  const hero = eventHeroMedia(event);
  const dateLabel = formatEventDate(event.startsAt);
  const timeLabel = formatEventTime(event.startsAt);
  const summary = event.site.summary ?? event.description;
  const jsonLd = buildEventJsonLd(event, { siteUrl: env.SITE_URL, soldOut });

  return (
    <main className="page-gutter mx-auto max-w-[1180px] space-y-12 py-10">
      {/* Yapısal veri çalıştırılabilir betik değildir; yine de CSP için istek nonce'unu taşır. */}
      <script
        type="application/ld+json"
        nonce={nonce ?? undefined}
        dangerouslySetInnerHTML={{ __html: jsonLdString(jsonLd) }}
      />
      <div className="grid grid-cols-1 items-start gap-8 min-[860px]:grid-cols-[0.9fr_1.1fr]">
        <div
          data-hm="event-media"
          className="aspect-[4/5] w-full overflow-hidden rounded-[20px] border border-line-gold bg-surface"
        >
          <EventImage
            src={hero.src}
            stillSrc={hero.stillSrc}
            alt={event.artistName ?? event.name}
            priority
            className="h-full w-full object-cover object-[center_15%]"
            fallback={
              <PosterFallback
                title={event.artistName ?? event.name}
                subtitle={dateLabel}
                className="h-full w-full"
              />
            }
          />
        </div>

        <div data-hm="event-summary" className="space-y-5">
          <p className="eyebrow">{`${dateLabel} · ${timeLabel}`}</p>
          <div className="space-y-2">
            <h1 className="text-[clamp(34px,5vw,56px)] text-ivory">{event.name}</h1>
            {event.artistName ? <p className="text-lg text-muted">{event.artistName}</p> : null}
          </div>

          <EventCountdown startsAt={event.startsAt} />

          <EventFacts
            facts={eventFacts(event)}
            action={
              saleOpen ? undefined : (
                <Notice className="flex w-full flex-col justify-center gap-0.5">
                  <span>{saleStateLabel(event.sale.state)}</span>
                  {windowNote ? <span className="text-sm text-muted">{windowNote}</span> : null}
                </Notice>
              )
            }
          />

          <PriceTiers prices={event.prices} currency={event.currency} />

          {canBuy ? (
            <div data-hm="plan-cta" className="space-y-3">
              {signal?.kind === "low" ? (
                <p className="text-sm font-semibold text-gold-bright">{availabilityLabel(signal)}</p>
              ) : null}
              <InlineGuestPicker
                eventId={event.id}
                maxSeatsPerOrder={event.sale.maxSeatsPerOrder}
                minPriceLabel={event.minPrice !== null ? formatMoney(event.minPrice, event.currency) : null}
              />
              {windowNote ? <p className="text-sm text-muted">{windowNote}</p> : null}
              <TicketDialog
                eventId={event.id}
                eyebrow={`${event.artistName ?? event.name} · ${formatEventDay(event.startsAt)}`.toLocaleUpperCase("tr-TR")}
                maxSeatsPerOrder={event.sale.maxSeatsPerOrder}
                hideTrigger
              />
              <noscript dangerouslySetInnerHTML={{ __html: ticketDialogNoscriptCss(nonce) }} />
            </div>
          ) : null}

          {soldOut ? (
            <Notice className="flex flex-col gap-0.5">
              <strong className="font-semibold text-ivory">{availabilityLabel(signal)}</strong>
              <span className="text-sm text-muted">
                Şu anda satışta boş masa yok. Ödemesi tamamlanmayan masalar yeniden satışa açılabilir.
              </span>
            </Notice>
          ) : null}

          {summary ? <p className="text-base leading-relaxed text-ivory">{summary}</p> : null}

          <div className="flex flex-wrap items-center gap-3">
            {canBuy ? null : (
              <span data-hm="plan-cta">
                <ButtonLink
                  href={soldOut ? `${salonPath(event.id)}?${PARTY_PARAM}=${Math.min(DEFAULT_PARTY_SIZE, event.sale.maxSeatsPerOrder)}` : salonPath(event.id)}
                  variant="glass"
                >
                  Salonu ve sahne görüşünü incele →
                </ButtonLink>
              </span>
            )}
            <ShareButton path={eventPath(event.id)} title={event.name} />
          </div>
        </div>
      </div>

      <VenueMap venue={eventVenue()} />
    </main>
  );
}
