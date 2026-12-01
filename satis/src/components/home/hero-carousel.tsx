"use client";

import { useEffect, useState } from "react";
import { EventImage } from "@/components/event-image";
import { PosterFallback } from "@/components/poster-fallback";
import { ButtonLink } from "@/components/ui/button";
import { CONTACT, SITE_NAME } from "@/content/site";
import { cn } from "@/lib/cn";
import { AUTO_ADVANCE_MS, nextIndex, shouldAutoAdvance, type HeroSlide } from "./slides";

export function HeroCarousel({ slides }: { slides: HeroSlide[] }): React.JSX.Element | null {
  const [active, setActive] = useState(0);
  const [hoverOrFocus, setHoverOrFocus] = useState(false);
  const [manualPaused, setManualPaused] = useState(false);
  const [pageHidden, setPageHidden] = useState(false);
  const [reducedMotion, setReducedMotion] = useState(false);

  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const sync = () => setReducedMotion(mq.matches);
    sync();
    mq.addEventListener("change", sync);
    return () => mq.removeEventListener("change", sync);
  }, []);

  useEffect(() => {
    const sync = () => setPageHidden(document.visibilityState === "hidden");
    sync();
    document.addEventListener("visibilitychange", sync);
    return () => document.removeEventListener("visibilitychange", sync);
  }, []);

  const canAutoAdvance = shouldAutoAdvance({
    slideCount: slides.length,
    reducedMotion,
    paused: hoverOrFocus || manualPaused || pageHidden,
  });

  useEffect(() => {
    if (!canAutoAdvance) return;
    const id = window.setInterval(() => {
      setActive((prev) => nextIndex(prev, slides.length, 1));
    }, AUTO_ADVANCE_MS);
    return () => window.clearInterval(id);
  }, [canAutoAdvance, slides.length]);

  if (slides.length === 0) return null;

  const safeIndex = active < slides.length ? active : 0;
  const nextSlideIndex = nextIndex(safeIndex, slides.length, 1);

  return (
    <section
      data-hm="hero"
      aria-roledescription="karusel"
      aria-label="En yakın etkinlikler"
      className="hero-glow"
      onMouseEnter={() => setHoverOrFocus(true)}
      onMouseLeave={() => setHoverOrFocus(false)}
      onFocus={() => setHoverOrFocus(true)}
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setHoverOrFocus(false);
      }}
    >
      <div className="page-gutter mx-auto max-w-[1320px] pt-[clamp(16px,3.5vw,32px)] pb-9 min-[960px]:pt-[clamp(36px,5vw,68px)] min-[960px]:pb-[52px]">
        {slides.map((slide, i) => {
          const isCurrent = i === safeIndex;
          return (
            <div
              key={slide.id}
              role="group"
              aria-roledescription="slayt"
              aria-label={`${i + 1} / ${slides.length}`}
              hidden={!isCurrent}
              className={cn(
                "grid grid-cols-1 gap-4 min-[960px]:grid-cols-[1.05fr_0.95fr] min-[960px]:items-center min-[960px]:gap-x-[clamp(28px,5vw,60px)] min-[960px]:gap-y-5",
                !isCurrent && "hidden",
              )}
            >
              {/* 1. Üst başlık: Sanatçı adı, etkinlik adı ve rozet (mobilde en üstte, masaüstünde sol üstte) */}
              <div className="space-y-2.5 min-[960px]:col-start-1 min-[960px]:row-start-1 min-[960px]:space-y-4 min-[960px]:self-end">
                <p className="eyebrow">{`${slide.dateLabel} · Saat ${slide.timeLabel}`}</p>
                <h2 className="break-words text-[clamp(1.85rem,1rem+3.8vw,4.5rem)] leading-[1.05] font-semibold text-ivory">
                  {slide.artistName ?? slide.name}
                  {slide.artistName ? (
                    <>
                      <br />
                      <em className="font-medium italic text-gold-bright">{slide.name}</em>
                    </>
                  ) : null}
                </h2>
              </div>

              {/* 2. Görsel: Mobilde hemen sanatçı adının altında, masaüstünde sağ sütunda tam boy */}
              <div className="relative mx-auto aspect-[4/3.6] max-h-[340px] w-full max-w-[440px] overflow-hidden rounded-[20px] border border-line-gold bg-surface-raised shadow-2xl sm:max-h-[400px] min-[960px]:col-start-2 min-[960px]:row-span-2 min-[960px]:row-start-1 min-[960px]:aspect-[9/11] min-[960px]:max-h-[540px] min-[960px]:rounded-[22px] min-[960px]:self-center">
                <EventImage
                  src={isCurrent ? slide.motion ?? slide.image : slide.image}
                  stillSrc={isCurrent && slide.motion ? slide.image : null}
                  alt={slide.artistName ?? slide.name}
                  priority={i < 2 || i === safeIndex || i === nextSlideIndex}
                  className="h-full w-full object-cover object-[center_15%]"
                  fallback={
                    <PosterFallback
                      title={slide.artistName ?? slide.name}
                      subtitle={slide.dateLabel}
                      className="h-full w-full"
                    />
                  }
                />
                <div className="pointer-events-none absolute inset-x-0 bottom-0 flex items-end justify-between gap-3 bg-linear-to-t from-bg via-bg/85 to-transparent px-4 pt-12 pb-4 min-[960px]:px-5 min-[960px]:pt-14 min-[960px]:pb-5">
                  <div className="space-y-0.5">
                    <p className="text-xs font-bold tracking-[0.08em] text-gold-bright uppercase">
                      {SITE_NAME}
                    </p>
                    {slide.priceLabel ? (
                      <p className="text-sm text-muted">
                        Başlangıç: <strong className="font-semibold text-ivory">{slide.priceLabel}</strong> / kişi
                      </p>
                    ) : null}
                  </div>
                </div>
              </div>

              {/* 3. Detaylar, CTA butonları ve slayt göstergesi (mobilde görselin altında, masaüstünde sol altta) */}
              <div className="space-y-4 min-[960px]:col-start-1 min-[960px]:row-start-2 min-[960px]:space-y-5 min-[960px]:self-start">
                <dl className="flex flex-wrap items-center gap-x-5 gap-y-2 rounded-[14px] border border-line bg-surface px-4 py-3 text-sm min-[960px]:gap-x-6 min-[960px]:gap-y-2.5 min-[960px]:px-5 min-[960px]:py-3.5">
                  <div className="flex items-baseline gap-1.5">
                    <dt className="text-muted">Tarih:</dt>
                    <dd className="font-semibold text-ivory">{slide.dateLabel}</dd>
                  </div>
                  <div className="flex items-baseline gap-1.5">
                    <dt className="text-muted">Saat:</dt>
                    <dd className="font-semibold text-ivory">{slide.timeLabel}</dd>
                  </div>
                  <div className="flex items-baseline gap-1.5">
                    <dt className="text-muted">Mekan:</dt>
                    <dd className="font-semibold text-ivory">{CONTACT.venue}</dd>
                  </div>
                </dl>

                <div data-hm="hero-cta" className="grid grid-cols-2 gap-2.5 min-[960px]:flex min-[960px]:flex-wrap min-[960px]:items-center min-[960px]:gap-3">
                  {slide.open ? (
                    <ButtonLink href={`/etkinlik/${slide.id}#bilet-al`} variant="gold" size="lg" className="w-full min-[960px]:w-auto">
                      Bilet Al
                    </ButtonLink>
                  ) : (
                    <span className="inline-flex min-h-11 w-full items-center justify-center rounded-full border border-line px-4 text-sm text-muted min-[960px]:w-auto">
                      {slide.stateLabel}
                    </span>
                  )}
                  <ButtonLink href={`/etkinlik/${slide.id}`} variant="glass" size="lg" className="w-full min-[960px]:w-auto">
                    Detaylar
                  </ButtonLink>
                  <ButtonLink
                    href="/takvim"
                    variant="glass"
                    className="col-span-2 w-full min-[960px]:w-auto"
                  >
                    Etkinlik Takvimi →
                  </ButtonLink>
                </div>

                {isCurrent && slides.length > 1 ? (
                  <div className="flex items-center justify-center gap-2 pt-1 min-[960px]:justify-start" role="group" aria-label="Öne çıkan konserler">
                    {slides.map((s, dotIndex) => {
                      const isDotCurrent = dotIndex === safeIndex;
                      return (
                        <button
                          key={s.id}
                          type="button"
                          aria-label={`${dotIndex + 1}. etkinlik: ${s.name}`}
                          aria-current={isDotCurrent ? "true" : undefined}
                          onClick={() => {
                            setManualPaused(true);
                            setActive(dotIndex);
                          }}
                          className="inline-flex min-h-11 min-w-11 items-center justify-center bg-transparent p-0"
                        >
                          <span
                            className={cn(
                              "block h-1 w-12 rounded-full transition-[scale,background-color] duration-200 ease-out motion-reduce:transition-none",
                              isDotCurrent ? "scale-x-100 bg-gold" : "scale-x-[0.5833] bg-line",
                            )}
                          />
                        </button>
                      );
                    })}
                  </div>
                ) : null}
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}
