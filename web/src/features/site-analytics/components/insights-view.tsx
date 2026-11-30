import Link from "next/link";
import type { ReactNode } from "react";
import { APP_TIME_ZONE } from "@/lib/time-zone";
import { cn } from "@/lib/utils";
import { INSIGHT_PERIODS, type InsightDays, type SiteInsights } from "../queries";

const numberFormat = new Intl.NumberFormat("tr-TR");
const percentFormat = new Intl.NumberFormat("tr-TR", { style: "percent", maximumFractionDigits: 1 });
const eventDateFormat = new Intl.DateTimeFormat("tr-TR", {
  day: "numeric",
  month: "short",
  year: "numeric",
  timeZone: APP_TIME_ZONE,
});
// Günlük satırlar zaten yerel takvim günüdür (`YYYY-MM-DD`): UTC öğlesi olarak biçimlenir, bölge kayması olmaz.
const dayLongFormat = new Intl.DateTimeFormat("tr-TR", { day: "numeric", month: "long", weekday: "long", timeZone: "UTC" });
const dayShortFormat = new Intl.DateTimeFormat("tr-TR", { day: "numeric", month: "short", timeZone: "UTC" });
const dayNumberFormat = new Intl.DateTimeFormat("tr-TR", { day: "numeric", timeZone: "UTC" });
const calendarDay = (date: string) => new Date(`${date}T12:00:00Z`);

const focusRing = "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-500";
const panelClass = "min-w-0 rounded-xl border border-slate-700/70 bg-slate-900/60 p-4 sm:p-5";
const panelTitleClass = "text-sm font-semibold tracking-wide text-slate-200 uppercase";

const PERIOD_LABELS: Record<InsightDays, string> = { 1: "Bugün", 7: "Son 7 gün", 30: "Son 30 gün" };
const DEVICE_LABELS: Record<SiteInsights["devices"][number]["device"], string> = {
  mobile: "Telefon",
  tablet: "Tablet",
  desktop: "Bilgisayar",
};

export function periodLabel(days: InsightDays): string {
  return PERIOD_LABELS[days];
}

/** Dönem seçici: bağlantılar `?gun=` ile sayfayı yeniden yükler; etkin olan `aria-current` taşır. */
export function PeriodLinks({ active }: { active: InsightDays }) {
  return (
    <nav aria-label="Dönem" className="inline-flex max-w-full rounded-lg border border-slate-700 bg-slate-900/60 p-1">
      {INSIGHT_PERIODS.map((days) => (
        <Link
          key={days}
          href={`/sales-site/insights?gun=${days}`}
          aria-current={days === active ? "page" : undefined}
          className={cn(
            "inline-flex min-h-9 items-center rounded-md px-3 text-sm whitespace-nowrap transition-colors duration-200 ease-out-quint max-sm:min-h-11",
            focusRing,
            days === active ? "bg-blue-500/20 font-medium text-blue-200" : "text-slate-400 hover:text-slate-200",
          )}
        >
          {PERIOD_LABELS[days]}
        </Link>
      ))}
    </nav>
  );
}

function Panel({ id, title, aside, children }: { id: string; title: string; aside?: ReactNode; children: ReactNode }) {
  return (
    <section aria-labelledby={id} className={panelClass}>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
        <h2 id={id} className={panelTitleClass}>
          {title}
        </h2>
        {aside}
      </div>
      {children}
    </section>
  );
}

function EmptyNote({ children }: { children: ReactNode }) {
  return <p className="rounded-lg border border-dashed border-slate-700 px-4 py-8 text-center text-sm text-slate-400">{children}</p>;
}

/** Çubuk yüksekliği (%): sıfırdan büyük değer her zaman görünür kalır. */
function barHeight(value: number, max: number): string {
  if (value <= 0 || max <= 0) return "0%";
  return `${Math.max(3, Math.round((value / max) * 100))}%`;
}

/** Günlük eğilim: bağımlılıksız sütun grafiği. Her sütun ekran okuyucuda tek cümle olarak okunur. */
export function DailyTrend({ daily }: { daily: SiteInsights["daily"] }) {
  const max = Math.max(0, ...daily.map((row) => Math.max(row.visitors, row.pageViews)));
  const dense = daily.length > 10;
  const legend = (
    <ul className="flex items-center gap-4 text-xs text-slate-400">
      <li className="flex items-center gap-1.5">
        <span aria-hidden="true" className="size-2.5 rounded-sm bg-blue-400" />
        Ziyaretçi
      </li>
      <li className="flex items-center gap-1.5">
        <span aria-hidden="true" className="size-2.5 rounded-sm bg-slate-500" />
        Görüntüleme
      </li>
    </ul>
  );

  return (
    <Panel id="daily-trend-heading" title="Günlük eğilim" aside={legend}>
      {max === 0 ? (
        <EmptyNote>Bu dönemde ziyaret kaydı yok.</EmptyNote>
      ) : (
        <div className="relative overflow-x-auto pb-1">
          <ol className={cn("flex items-stretch gap-1.5", dense ? "min-w-[52rem]" : "min-w-0")}>
            {daily.map((row) => {
              const date = calendarDay(row.date);
              const summary = `${dayLongFormat.format(date)}: ${numberFormat.format(row.visitors)} ziyaretçi, ${numberFormat.format(row.pageViews)} görüntüleme`;
              return (
                <li key={row.date} title={summary} className="flex min-w-0 flex-1 flex-col items-center gap-1">
                  <span className="sr-only">{summary}</span>
                  <span aria-hidden="true" className="text-xs text-slate-300 tabular-nums">
                    {numberFormat.format(row.visitors)}
                  </span>
                  <span aria-hidden="true" className="flex h-36 w-full items-end justify-center gap-0.5">
                    <span className="w-1/2 max-w-5 rounded-t-sm bg-blue-400" style={{ height: barHeight(row.visitors, max) }} />
                    <span className="w-1/2 max-w-5 rounded-t-sm bg-slate-500" style={{ height: barHeight(row.pageViews, max) }} />
                  </span>
                  <span aria-hidden="true" className="w-full truncate border-t border-slate-700 pt-1 text-center text-[11px] text-slate-400 tabular-nums">
                    {dense ? dayNumberFormat.format(date) : dayShortFormat.format(date)}
                  </span>
                </li>
              );
            })}
          </ol>
        </div>
      )}
    </Panel>
  );
}

const thClass = "px-3 py-2 text-right text-xs font-medium tracking-wide whitespace-nowrap text-slate-400 uppercase";
const tdClass = "px-3 py-2.5 text-right whitespace-nowrap text-slate-200 tabular-nums";

/** Etkinlik hunisi: Görüntüleyen → Plan → Seçim → Ödemeye başlayan → Satış. Dar ekranda yatay kayar. */
export function EventFunnel({ events }: { events: SiteInsights["events"] }) {
  return (
    <Panel id="event-funnel-heading" title="Etkinlik hunisi">
      {events.length === 0 ? (
        <EmptyNote>Bu dönemde etkinlik sayfası ziyareti yok.</EmptyNote>
      ) : (
        <div className="relative -mx-4 overflow-x-auto sm:-mx-5">
          <table className="w-full min-w-[44rem] border-collapse text-sm">
            <caption className="sr-only">
              Etkinlik başına görüntüleyen ziyaretçi, plan açma, koltuk seçimi, ödemeye başlama, satış ve dönüşüm oranı
            </caption>
            <thead>
              <tr className="border-b border-slate-700">
                <th scope="col" className={cn(thClass, "pl-4 text-left sm:pl-5")}>
                  Etkinlik
                </th>
                <th scope="col" className={thClass}>
                  Görüntüleyen
                </th>
                <th scope="col" className={thClass}>
                  Plan
                </th>
                <th scope="col" className={thClass}>
                  Seçim
                </th>
                <th scope="col" className={thClass}>
                  Ödemeye başlayan
                </th>
                <th scope="col" className={thClass}>
                  Satış
                </th>
                <th scope="col" className={cn(thClass, "pr-4 sm:pr-5")}>
                  Dönüşüm
                </th>
              </tr>
            </thead>
            <tbody>
              {events.map((event) => (
                <tr key={event.eventId} className="border-b border-slate-800 last:border-b-0">
                  <th scope="row" className="max-w-64 py-2.5 pr-3 pl-4 text-left font-normal sm:pl-5">
                    <Link
                      href={`/sales-site/${event.eventId}`}
                      title={event.name}
                      className={cn(
                        "block truncate rounded-sm font-medium text-slate-100 underline-offset-2 transition-colors duration-200 ease-out-quint hover:text-blue-300 hover:underline",
                        focusRing,
                      )}
                    >
                      {event.name}
                    </Link>
                    <span className="block truncate text-xs text-slate-500">{eventDateFormat.format(new Date(event.startsAt))}</span>
                  </th>
                  <td className={tdClass}>{numberFormat.format(event.visitors)}</td>
                  <td className={tdClass}>{numberFormat.format(event.planOpens)}</td>
                  <td className={tdClass}>{numberFormat.format(event.seatSelects)}</td>
                  <td className={tdClass}>{numberFormat.format(event.checkoutStarts)}</td>
                  <td className={tdClass}>{numberFormat.format(event.paidOrders)}</td>
                  <td className={cn(tdClass, "pr-4 font-medium sm:pr-5", event.conversionRate ? "text-emerald-300" : "text-slate-400")}>
                    {event.conversionRate === null ? (
                      <>
                        <span aria-hidden="true">—</span>
                        <span className="sr-only">Hesaplanamadı</span>
                      </>
                    ) : (
                      percentFormat.format(event.conversionRate)
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Panel>
  );
}

type ShareRow = { key: string; label: string; visitors: number };

/** Basit dağılım listesi: etiket, ziyaretçi sayısı ve satırlar toplamına göre oran çubuğu. */
function ShareList({ id, title, rows, emptyText }: { id: string; title: string; rows: ShareRow[]; emptyText: string }) {
  const total = rows.reduce((sum, row) => sum + row.visitors, 0);
  return (
    <Panel id={id} title={title}>
      {rows.length === 0 || total === 0 ? (
        <EmptyNote>{emptyText}</EmptyNote>
      ) : (
        <ul className="space-y-3">
          {rows.map((row) => {
            const share = row.visitors / total;
            return (
              <li key={row.key} className="min-w-0">
                <div className="flex items-baseline justify-between gap-3 text-sm">
                  <span className="min-w-0 truncate text-slate-200" title={row.label}>
                    {row.label}
                  </span>
                  <span className="shrink-0 text-slate-400 tabular-nums">
                    {numberFormat.format(row.visitors)} <span className="text-slate-500">· {percentFormat.format(share)}</span>
                  </span>
                </div>
                <div aria-hidden="true" className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-slate-800">
                  <div className="h-full rounded-full bg-blue-400" style={{ width: `${Math.max(2, share * 100)}%` }} />
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </Panel>
  );
}

export function DeviceShare({ devices }: { devices: SiteInsights["devices"] }) {
  return (
    <ShareList
      id="device-share-heading"
      title="Cihaz dağılımı"
      emptyText="Bu dönemde cihaz verisi yok."
      rows={devices.map((row) => ({ key: row.device, label: DEVICE_LABELS[row.device], visitors: row.visitors }))}
    />
  );
}

export function ReferrerShare({ referrers }: { referrers: SiteInsights["referrers"] }) {
  return (
    <ShareList
      id="referrer-share-heading"
      title="Geliş kaynakları"
      emptyText="Bu dönemde geliş kaynağı verisi yok."
      rows={referrers.map((row) => ({ key: row.host ?? "", label: row.host ?? "Doğrudan", visitors: row.visitors }))}
    />
  );
}
