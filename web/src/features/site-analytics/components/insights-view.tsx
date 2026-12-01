import { BarChart3, CreditCard, Eye, MousePointerClick, Receipt, ShoppingBag, Sparkles, Timer, Users } from "lucide-react";
import Link from "next/link";
import { SectionTabs } from "@/features/staffing/components/section-tabs";
import { cn } from "@/lib/utils";
import type { DataQuality, SiteOverview } from "../overview";
import { ratio } from "../report-math";
import { exportHref, INSIGHT_PERIODS, insightsHref, type InsightDays, type InsightsState, type InsightTab } from "../view-params";
import {
  Delta,
  EmptyNote,
  ExportLink,
  firstColClass,
  focusRing,
  formatDuration,
  formatPercent,
  formatScroll,
  lastColClass,
  MetricTile,
  numberFormat,
  Panel,
  PERIOD_LABELS,
  rowClass,
  TableScroll,
  tdClass,
  thClass,
} from "./report-ui";

// Günlük satırlar zaten yerel takvim günüdür (`YYYY-MM-DD`): UTC öğlesi olarak biçimlenir, bölge kayması olmaz.
const dayLongFormat = new Intl.DateTimeFormat("tr-TR", { day: "numeric", month: "long", weekday: "long", timeZone: "UTC" });
const dayShortFormat = new Intl.DateTimeFormat("tr-TR", { day: "numeric", month: "short", timeZone: "UTC" });
const dayNumberFormat = new Intl.DateTimeFormat("tr-TR", { day: "numeric", timeZone: "UTC" });
const calendarDay = (date: string) => new Date(`${date}T12:00:00Z`);

const TAB_LABELS: Record<InsightTab, string> = {
  genel: "Genel",
  huni: "Etkinlikler / Huni",
  salon: "Salon ısı haritası",
  sayfalar: "Sayfalar",
  trafik: "Trafik kalitesi",
};

export function periodLabel(days: InsightDays): string {
  return PERIOD_LABELS[days];
}

/** Dönem seçici: bağlantılar `?gun=` ile sayfayı yeniden yükler, diğer seçimler korunur; etkin olan `aria-current` taşır. */
export function PeriodLinks({ state }: { state: InsightsState }) {
  return (
    <nav aria-label="Dönem" className="inline-flex max-w-full overflow-x-auto rounded-lg border border-slate-700 bg-slate-900/60 p-1">
      {INSIGHT_PERIODS.map((days) => (
        <Link
          key={days}
          href={insightsHref(state, { days })}
          aria-current={days === state.days ? "page" : undefined}
          className={cn(
            "inline-flex min-h-9 shrink-0 items-center rounded-md px-3 text-sm whitespace-nowrap transition-colors duration-200 ease-out-quint max-sm:min-h-11",
            focusRing,
            days === state.days ? "bg-blue-500/20 font-medium text-blue-200" : "text-slate-400 hover:text-slate-200",
          )}
        >
          {PERIOD_LABELS[days]}
        </Link>
      ))}
    </nav>
  );
}

/** Rapor sekmeleri: her sekme bağlantıdır, dönem korunur; sekmeye özgü seçimler sekme değişince bırakılır. */
export function InsightsTabs({ state }: { state: InsightsState }) {
  return (
    <SectionTabs
      label="Rapor bölümleri"
      tone="blue"
      className="mb-0"
      tabs={(Object.keys(TAB_LABELS) as InsightTab[]).map((tab) => ({
        href: insightsHref(state, { tab }),
        label: TAB_LABELS[tab],
        active: tab === state.tab,
      }))}
    />
  );
}

/** Çubuk yüksekliği (%): sıfırdan büyük değer her zaman görünür kalır. */
function barHeight(value: number, max: number): string {
  if (value <= 0 || max <= 0) return "0%";
  return `${Math.max(3, Math.round((value / max) * 100))}%`;
}

/** Günlük eğilim: bağımlılıksız sütun grafiği. Her sütun ekran okuyucuda tek cümle olarak okunur. */
export function DailyTrend({ daily, exportUrl }: { daily: SiteOverview["daily"]; exportUrl: string }) {
  const max = Math.max(0, ...daily.map((row) => Math.max(row.visitors, row.pageViews)));
  const dense = daily.length > 10;
  const legend = (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
      <ul className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-400">
        <li className="flex items-center gap-1.5">
          <span aria-hidden="true" className="size-2.5 rounded-sm bg-blue-400" />
          Yeni ziyaretçi
        </li>
        <li className="flex items-center gap-1.5">
          <span aria-hidden="true" className="size-2.5 rounded-sm bg-sky-200" />
          Geri dönen
        </li>
        <li className="flex items-center gap-1.5">
          <span aria-hidden="true" className="size-2.5 rounded-sm bg-slate-500" />
          Görüntüleme
        </li>
      </ul>
      <ExportLink href={exportUrl} />
    </div>
  );

  return (
    <Panel id="daily-trend-heading" title="Günlük eğilim" aside={legend}>
      {max === 0 ? (
        <EmptyNote>Bu dönemde ziyaret kaydı yok.</EmptyNote>
      ) : (
        <div className="relative overflow-x-auto pb-1">
          <ol className={cn("flex items-stretch gap-1.5", daily.length > 40 ? "min-w-[120rem]" : dense ? "min-w-[52rem]" : "min-w-0")}>
            {daily.map((row) => {
              const date = calendarDay(row.date);
              const summary = `${dayLongFormat.format(date)}: ${numberFormat.format(row.visitors)} ziyaretçi (${numberFormat.format(row.newVisitors)} yeni, ${numberFormat.format(row.returningVisitors)} geri dönen), ${numberFormat.format(row.pageViews)} görüntüleme`;
              return (
                <li key={row.date} title={summary} className="flex min-w-0 flex-1 flex-col items-center gap-1">
                  <span className="sr-only">{summary}</span>
                  <span aria-hidden="true" className="text-xs text-slate-300 tabular-nums">
                    {numberFormat.format(row.visitors)}
                  </span>
                  <span aria-hidden="true" className="flex h-36 w-full items-end justify-center gap-0.5">
                    <span
                      className="flex w-1/2 max-w-5 flex-col overflow-hidden rounded-t-sm"
                      style={{ height: barHeight(row.visitors, max) }}
                    >
                      <span className="bg-sky-200" style={{ flexGrow: row.returningVisitors }} />
                      <span className="bg-blue-400" style={{ flexGrow: row.newVisitors }} />
                    </span>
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

const REASON_LABELS: Record<string, string> = {
  ua_bot: "Bot tarayıcı kimliği",
  webdriver: "Otomasyon aracı (webdriver)",
  headless: "Başsız tarayıcı",
  zero_viewport: "Sıfır boyutlu pencere",
  no_accept_language: "Dil başlığı yok",
  no_languages: "Tarayıcı dili yok",
  velocity: "Çok hızlı sayfa geçişi",
};

/** Raporların dışında bırakılan kayıtlar: şüpheli ve bot ayrımı, en sık nedenlerle. */
export function DataQualityPanel({ quality }: { quality: DataQuality }) {
  const excluded = quality.suspect.events + quality.bot.events;
  const classes = [
    { key: "suspect", label: "Şüpheli", range: "puan 40–69", ...quality.suspect },
    { key: "bot", label: "Bot", range: "puan 70 ve üzeri", ...quality.bot },
  ];
  return (
    <Panel
      id="data-quality-heading"
      title="Veri kalitesi"
      description="Bu sayfadaki tüm sayılar yalnız insan sayılan kayıtlardan (bot puanı 40'ın altı) hesaplanır. Dışlanan kayıtlar silinmez; aşağıda ayrıca gösterilir."
    >
      {excluded === 0 ? (
        <EmptyNote>Bu dönemde dışlanan kayıt yok.</EmptyNote>
      ) : (
        <div className="grid gap-6 lg:grid-cols-2">
          <TableScroll label="Dışlanan kayıtlar">
            <table className="w-full border-collapse text-sm">
              <caption className="sr-only">Dışlanan kayıtlar: sınıf başına olay ve tekil ziyaretçi</caption>
              <thead>
                <tr className="border-b border-slate-700">
                  <th scope="col" className={cn(thClass, firstColClass)}>
                    Sınıf
                  </th>
                  <th scope="col" className={thClass}>
                    Olay
                  </th>
                  <th scope="col" className={cn(thClass, lastColClass)}>
                    Ziyaretçi
                  </th>
                </tr>
              </thead>
              <tbody>
                {classes.map((item) => (
                  <tr key={item.key} className={rowClass}>
                    <th scope="row" className={cn("py-2.5 pr-3 font-normal text-slate-100", firstColClass)}>
                      {item.label} <span className="text-xs text-slate-500">({item.range})</span>
                    </th>
                    <td className={tdClass}>{numberFormat.format(item.events)}</td>
                    <td className={cn(tdClass, lastColClass)}>{numberFormat.format(item.visitors)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </TableScroll>
          <div className="min-w-0">
            <h3 className="mb-2 text-xs font-medium tracking-wide text-slate-400 uppercase">En sık nedenler</h3>
            {quality.reasons.length === 0 ? (
              <p className="text-sm text-slate-400">Neden kaydı yok.</p>
            ) : (
              <ul className="space-y-1.5 text-sm">
                {quality.reasons.map((row) => (
                  <li key={row.reason} className="flex items-baseline justify-between gap-3">
                    <span className="min-w-0 truncate text-slate-200">{REASON_LABELS[row.reason] ?? row.reason}</span>
                    <span className="shrink-0 text-slate-400 tabular-nums">
                      {numberFormat.format(row.events)} olay · {numberFormat.format(row.visitors)} ziyaretçi
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      )}
    </Panel>
  );
}

/** "Genel" sekmesi: karşılaştırmalı özet kartları, günlük eğilim ve veri kalitesi. */
export function OverviewTab({ overview, state }: { overview: SiteOverview; state: InsightsState }) {
  const { current: now, previous: before, days } = overview;
  const engagedRate = ratio(now.engagedSessions, now.sessions);
  const previousEngagedRate = ratio(before.engagedSessions, before.sessions);
  const pagesPerSession = now.sessions > 0 ? now.pageViews / now.sessions : null;
  const icon = "size-5";
  const delta = (current: number, previous: number) => <Delta current={current} previous={previous} days={days} />;

  return (
    <div className="space-y-6">
      <section aria-label={`${PERIOD_LABELS[days]} özeti`} className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-5">
        <MetricTile
          label="Ziyaretçi"
          value={numberFormat.format(now.visitors)}
          hint={`${numberFormat.format(now.newVisitors)} yeni · ${numberFormat.format(now.returningVisitors)} geri dönen`}
          delta={delta(now.visitors, before.visitors)}
          tone="blue"
          icon={<Users aria-hidden="true" className={icon} />}
        />
        <MetricTile
          label="Oturum"
          value={numberFormat.format(now.sessions)}
          hint={
            pagesPerSession === null
              ? "Oturum başına sayfa: —"
              : `Oturum başına ${pagesPerSession.toLocaleString("tr-TR", { maximumFractionDigits: 1 })} sayfa`
          }
          delta={delta(now.sessions, before.sessions)}
          tone="blue"
          icon={<Sparkles aria-hidden="true" className={icon} />}
        />
        <MetricTile
          label="Görüntüleme"
          value={numberFormat.format(now.pageViews)}
          hint="Tüm sayfalar"
          delta={delta(now.pageViews, before.pageViews)}
          tone="cyan"
          icon={<Eye aria-hidden="true" className={icon} />}
        />
        <MetricTile
          label="Etkileşimli ziyaret"
          value={formatPercent(engagedRate)}
          hint={`Ort. ilgi ${formatDuration(now.avgEngagedMs)} · kaydırma ${formatScroll(now.avgScrollPct)}`}
          delta={engagedRate !== null && previousEngagedRate !== null ? delta(engagedRate, previousEngagedRate) : undefined}
          tone="cyan"
          icon={<Timer aria-hidden="true" className={icon} />}
        />
        <MetricTile
          label="Etkinlik görüntüleme"
          value={numberFormat.format(now.eventViews)}
          hint={`${numberFormat.format(now.planOpens)} plan açıldı`}
          delta={delta(now.eventViews, before.eventViews)}
          tone="purple"
          icon={<BarChart3 aria-hidden="true" className={icon} />}
        />
        <MetricTile
          label="Koltuk seçimi"
          value={numberFormat.format(now.seatSelects)}
          hint="Planda yapılan seçimler"
          delta={delta(now.seatSelects, before.seatSelects)}
          tone="amber"
          icon={<MousePointerClick aria-hidden="true" className={icon} />}
        />
        <MetricTile
          label="Ödemeye başlayan"
          value={numberFormat.format(now.checkoutStarts)}
          hint="Ödeme adımına geçiş"
          delta={delta(now.checkoutStarts, before.checkoutStarts)}
          tone="amber"
          icon={<CreditCard aria-hidden="true" className={icon} />}
        />
        <MetricTile
          label="Satın alan ziyaretçi"
          value={numberFormat.format(now.purchasers)}
          hint="Bilet sayfasına ulaşan tekil ziyaretçi"
          delta={delta(now.purchasers, before.purchasers)}
          tone="emerald"
          icon={<ShoppingBag aria-hidden="true" className={icon} />}
        />
        <MetricTile
          label="Ödenen sipariş"
          value={numberFormat.format(now.paidOrders)}
          hint="Sipariş sayısı (ziyaretçi değil)"
          delta={delta(now.paidOrders, before.paidOrders)}
          tone="emerald"
          icon={<Receipt aria-hidden="true" className={icon} />}
        />
      </section>

      <DailyTrend daily={overview.daily} exportUrl={exportHref(state, "genel")} />
      <DataQualityPanel quality={overview.quality} />
    </div>
  );
}
