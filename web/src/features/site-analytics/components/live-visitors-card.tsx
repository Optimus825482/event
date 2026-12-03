"use client";

import { ACTION_ICONS } from "@/components/ui/icons";
import Link from "next/link";
import { useEffect, useState } from "react";
import { SURFACE, SURFACE_INSET } from "@/components/ui/surface";
import { cn } from "@/lib/utils";
import type { SiteLiveSummary } from "../queries";

/** Görünür sekmede yoklama aralığı. */
export const LIVE_POLL_MS = 10_000;
const LIVE_URL = "/api/site-analytics/live";

const numberFormat = new Intl.NumberFormat("tr-TR");
const focusRing =
  "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-500";

function isSummary(value: unknown): value is SiteLiveSummary {
  if (typeof value !== "object" || value === null) return false;
  const v = value as Record<string, unknown>;
  return typeof v.activeNow === "number" && typeof v.visitorsToday === "number" && Array.isArray(v.topEvents);
}

/**
 * Sunucudan gelen ilk değerle çizilir; sekme görünürken 10 sn'de bir tazelenir. Sekme gizlenince
 * yoklama durur, geri gelince hemen çekilir. Hata olursa son değer korunur ve sessizce yeniden denenir.
 */
function useLiveSummary(initial: SiteLiveSummary): { summary: SiteLiveSummary; stale: boolean } {
  const [summary, setSummary] = useState(initial);
  const [stale, setStale] = useState(false);

  useEffect(() => {
    let timer: ReturnType<typeof setInterval> | undefined;
    let controller: AbortController | undefined;
    let stopped = false;

    const stop = () => {
      if (timer) clearInterval(timer);
      timer = undefined;
      controller?.abort();
      controller = undefined;
    };

    const load = async () => {
      controller?.abort();
      const current = new AbortController();
      controller = current;
      try {
        const res = await fetch(LIVE_URL, { cache: "no-store", credentials: "same-origin", signal: current.signal });
        if (current.signal.aborted) return;
        if (res.status === 401 || res.status === 403) {
          // Oturum bitti ya da yetki kalktı: yoklamayı bırak, son değeri göster.
          stopped = true;
          stop();
          setStale(true);
          return;
        }
        if (!res.ok) throw new Error(String(res.status));
        const data: unknown = await res.json();
        if (current.signal.aborted || !isSummary(data)) return;
        setSummary(data);
        setStale(false);
      } catch {
        if (!current.signal.aborted) setStale(true);
      }
    };

    const start = () => {
      if (stopped || timer) return;
      void load();
      timer = setInterval(() => void load(), LIVE_POLL_MS);
    };

    const onVisibility = () => {
      if (document.visibilityState === "visible") start();
      else stop();
    };

    // İlk değer sunucudan geldi: ilk çekim bir aralık sonra yapılır.
    if (document.visibilityState === "visible") timer = setInterval(() => void load(), LIVE_POLL_MS);
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      document.removeEventListener("visibilitychange", onVisibility);
      stop();
    };
  }, []);

  return { summary, stale };
}

function Stat({ label, value }: { label: string; value: number }) {
  return (
    <div className={cn(SURFACE_INSET, "min-w-0 px-3 py-2.5")}>
      <dt className="truncate text-xs font-medium tracking-wide text-slate-400 uppercase">{label}</dt>
      <dd className="mt-0.5 text-xl font-semibold text-white tabular-nums">{numberFormat.format(value)}</dd>
    </div>
  );
}

export function LiveVisitorsCard({ initial }: { initial: SiteLiveSummary }) {
  const { summary, stale } = useLiveSummary(initial);
  const empty = summary.visitorsToday === 0 && summary.activeNow === 0 && summary.topEvents.length === 0;

  return (
    <section
      aria-labelledby="live-visitors-heading"
      className={cn(SURFACE, "relative overflow-hidden p-4 sm:p-5")}
    >
      <div aria-hidden="true" className="absolute inset-x-0 top-0 h-px bg-linear-to-r from-transparent via-blue-400/70 to-transparent" />

      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <h2 id="live-visitors-heading" className="text-sm font-semibold tracking-wide text-slate-200 uppercase">
          Satış Sitesi Ziyaretçileri
        </h2>
        <Link
          href="/sales-site/insights"
          className={cn(
            "inline-flex min-h-9 items-center gap-1 rounded-sm text-sm text-blue-400 underline-offset-2 hover:underline",
            focusRing,
          )}
        >
          Ayrıntılar
          <ACTION_ICONS.next aria-hidden="true" className="size-3.5" />
        </Link>
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-[minmax(0,14rem)_minmax(0,1fr)] lg:items-center">
        <div className="min-w-0">
          <p className="flex items-center gap-2 text-xs font-medium tracking-wide text-slate-400 uppercase">
            <span
              aria-hidden="true"
              className={cn(
                "size-2 shrink-0 rounded-full transition-colors duration-200 ease-out-quint",
                stale ? "bg-slate-500" : "bg-emerald-400 ring-4 ring-emerald-400/15",
              )}
            />
            Şu an sitede
          </p>
          <p aria-live="polite" aria-atomic="true" className="mt-1 text-5xl font-semibold tracking-tight text-white tabular-nums">
            {numberFormat.format(summary.activeNow)}
            <span className="sr-only"> kişi şu an sitede</span>
          </p>
          <p className="mt-1 text-xs text-slate-500">
            {stale ? "Güncellenemedi, son değer gösteriliyor" : "Son 5 dakikada etkin ziyaretçi"}
          </p>
        </div>

        <dl className="grid min-w-0 grid-cols-2 gap-2 sm:grid-cols-4">
          <Stat label="Bugün ziyaretçi" value={summary.visitorsToday} />
          <Stat label="Görüntüleme" value={summary.pageViewsToday} />
          <Stat label="Ödemeye başlayan" value={summary.checkoutStartsToday} />
          <Stat label="Bugün satış" value={summary.paidOrdersToday} />
        </dl>
      </div>

      <div className="mt-4 border-t border-slate-700/60 pt-3">
        {empty ? (
          <p className="text-sm text-slate-400">
            Henüz ziyaret kaydı yok. Satış sitesine gelen ilk ziyaretle birlikte burada görünür.
          </p>
        ) : (
          <>
            <h3 className="text-xs font-medium tracking-wide text-slate-400 uppercase">Bugün en çok ilgi gören etkinlikler</h3>
            {summary.topEvents.length === 0 ? (
              <p className="mt-2 text-sm text-slate-400">Bugün henüz etkinlik sayfası görüntülenmedi.</p>
            ) : (
              <ol className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-5">
                {summary.topEvents.map((event) => (
                  <li key={event.eventId} className="min-w-0">
                    <Link
                      href={`/sales-site/${event.eventId}`}
                      title={event.name}
                      className={cn(
                        "group block rounded-lg transition-transform duration-200 ease-out-quint active:scale-[0.98] motion-reduce:transform-none",
                        focusRing,
                      )}
                    >
                      {event.coverImage ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={`/api/uploads/${event.coverImage}`}
                          alt=""
                          loading="lazy"
                          className="aspect-[3/4] w-full rounded border border-slate-700/60 object-cover"
                        />
                      ) : (
                        <div
                          aria-hidden="true"
                          data-poster-placeholder=""
                          className="flex aspect-[3/4] w-full items-center justify-center rounded border border-slate-700/60 bg-slate-800/60 text-3xl font-semibold text-slate-500 uppercase"
                        >
                          {Array.from(event.name.trim())[0] ?? "?"}
                        </div>
                      )}
                      <span className="mt-2 line-clamp-2 break-words text-sm leading-snug text-slate-200 transition-colors duration-200 ease-out-quint group-hover:text-blue-300">
                        {event.name}
                      </span>
                    </Link>
                    <p className="mt-0.5 text-xs text-slate-400 tabular-nums">
                      {numberFormat.format(event.views)}
                      <span className="sr-only"> görüntüleme</span>
                      <span aria-hidden="true"> görüntüleme</span>
                    </p>
                  </li>
                ))}
              </ol>
            )}
          </>
        )}
      </div>
    </section>
  );
}
