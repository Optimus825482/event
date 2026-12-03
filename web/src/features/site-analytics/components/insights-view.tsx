import { Sparkles } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import {
  DataTable,
  DataTableBody,
  DataTableCell,
  DataTableHead,
  DataTableHeader,
  DataTableRow,
} from "@/components/ui/data-table";
import { ACTION_ICONS, ENTITY_ICONS, SECTION_ICONS, STATUS_ICONS } from "@/components/ui/icons";
import { TAB_BAR, tabLinkClass } from "@/components/ui/tab-styles";
import { SectionTabs } from "@/features/staffing/components/section-tabs";
import { cn } from "@/lib/utils";
import type { DataQuality, SiteOverview } from "../overview";
import { ratio } from "../report-math";
import { exportHref, INSIGHT_PERIODS, insightsHref, type InsightDays, type InsightsState, type InsightTab } from "../view-params";
import {
  Delta,
  EmptyNote,
  ExportLink,
  formatDuration,
  formatPercent,
  formatScroll,
  MetricTile,
  numberFormat,
  Panel,
  PERIOD_LABELS,
} from "./report-ui";

// Günlük satırlar zaten yerel takvim günüdür (`YYYY-MM-DD`): UTC öğlesi olarak biçimlenir, bölge kayması olmaz.
const dayLongFormat = new Intl.DateTimeFormat("tr-TR", { day: "numeric", month: "long", weekday: "long", timeZone: "UTC" });
const dayShortFormat = new Intl.DateTimeFormat("tr-TR", { day: "numeric", month: "short", timeZone: "UTC" });
const dayNumberFormat = new Intl.DateTimeFormat("tr-TR", { day: "numeric", timeZone: "UTC" });
const calendarDay = (date: string) => new Date(`${date}T12:00:00Z`);

const TAB_ICONS: Record<InsightTab, ReactNode> = {
  genel: <SECTION_ICONS.overview />,
  huni: <SECTION_ICONS.events />,
  salon: <SECTION_ICONS.tables />,
  sayfalar: <SECTION_ICONS.content />,
  trafik: <SECTION_ICONS.traffic />,
};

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
    <nav aria-label="Dönem" className={cn("inline-flex", TAB_BAR)}>
      {INSIGHT_PERIODS.map((days) => (
        <Link
          key={days}
          href={insightsHref(state, { days })}
          aria-current={days === state.days ? "page" : undefined}
          className={tabLinkClass(days === state.days, "blue")}
        >
          <ENTITY_ICONS.calendar aria-hidden="true" />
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
      tabs={(Object.keys(TAB_LABELS) as InsightTab[]).map((tab) => ({
        href: insightsHref(state, { tab }),
        label: TAB_LABELS[tab],
        active: tab === state.tab,
        icon: TAB_ICONS[tab],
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
    <Panel id="daily-trend-heading" title="Günlük eğilim" icon={<ENTITY_ICONS.chart />} aside={legend}>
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
      icon={<STATUS_ICONS.info />}
      description="Bu sayfadaki tüm sayılar yalnız insan sayılan kayıtlardan (bot puanı 40'ın altı) hesaplanır. Dışlanan kayıtlar silinmez; aşağıda ayrıca gösterilir."
    >
      {excluded === 0 ? (
        <EmptyNote>Bu dönemde dışlanan kayıt yok.</EmptyNote>
      ) : (
        <div className="grid gap-6 lg:grid-cols-2">
          <DataTable label="Dışlanan kayıtlar" embedded minWidth="20rem" stickyFirst>
            <DataTableHeader>
              <DataTableRow>
                <DataTableHead>Sınıf</DataTableHead>
                <DataTableHead numeric>Olay</DataTableHead>
                <DataTableHead numeric>Ziyaretçi</DataTableHead>
              </DataTableRow>
            </DataTableHeader>
            <DataTableBody>
              {classes.map((item) => (
                <DataTableRow key={item.key}>
                  <DataTableCell primary>
                    {item.label} <span className="text-xs font-normal text-muted-foreground">({item.range})</span>
                  </DataTableCell>
                  <DataTableCell numeric>{numberFormat.format(item.events)}</DataTableCell>
                  <DataTableCell numeric>{numberFormat.format(item.visitors)}</DataTableCell>
                </DataTableRow>
              ))}
            </DataTableBody>
          </DataTable>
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
          icon={<ENTITY_ICONS.team aria-hidden="true" className={icon} />}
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
          icon={<ACTION_ICONS.view aria-hidden="true" className={icon} />}
        />
        <MetricTile
          label="Etkileşimli ziyaret"
          value={formatPercent(engagedRate)}
          hint={`Ort. ilgi ${formatDuration(now.avgEngagedMs)} · kaydırma ${formatScroll(now.avgScrollPct)}`}
          delta={engagedRate !== null && previousEngagedRate !== null ? delta(engagedRate, previousEngagedRate) : undefined}
          tone="cyan"
          icon={<ENTITY_ICONS.time aria-hidden="true" className={icon} />}
        />
        <MetricTile
          label="Etkinlik görüntüleme"
          value={numberFormat.format(now.eventViews)}
          hint={`${numberFormat.format(now.planOpens)} plan açıldı`}
          delta={delta(now.eventViews, before.eventViews)}
          tone="purple"
          icon={<ENTITY_ICONS.report aria-hidden="true" className={icon} />}
        />
        <MetricTile
          label="Koltuk seçimi"
          value={numberFormat.format(now.seatSelects)}
          hint="Planda yapılan seçimler"
          delta={delta(now.seatSelects, before.seatSelects)}
          tone="amber"
          icon={<ENTITY_ICONS.session aria-hidden="true" className={icon} />}
        />
        <MetricTile
          label="Ödemeye başlayan"
          value={numberFormat.format(now.checkoutStarts)}
          hint="Ödeme adımına geçiş"
          delta={delta(now.checkoutStarts, before.checkoutStarts)}
          tone="amber"
          icon={<ENTITY_ICONS.payment aria-hidden="true" className={icon} />}
        />
        <MetricTile
          label="Satın alan ziyaretçi"
          value={numberFormat.format(now.purchasers)}
          hint="Bilet sayfasına ulaşan tekil ziyaretçi"
          delta={delta(now.purchasers, before.purchasers)}
          tone="emerald"
          icon={<ENTITY_ICONS.order aria-hidden="true" className={icon} />}
        />
        <MetricTile
          label="Ödenen sipariş"
          value={numberFormat.format(now.paidOrders)}
          hint="Sipariş sayısı (ziyaretçi değil)"
          delta={delta(now.paidOrders, before.paidOrders)}
          tone="emerald"
          icon={<ENTITY_ICONS.invoice aria-hidden="true" className={icon} />}
        />
      </section>

      <DailyTrend daily={overview.daily} exportUrl={exportHref(state, "genel")} />
      <DataQualityPanel quality={overview.quality} />
    </div>
  );
}
