"use client";

import { Bar, BarChart, CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { formatCount } from "../../sales-site-format";
import { dayLabel } from "../../site-overview-format";
import type { SiteDailyRow } from "../../site-overview";
import {
  ChartCard,
  ChartTooltip,
  CHART_COLORS,
  DataTable,
  formatTick,
  TICK_STYLE,
  TOOLTIP_PROPS,
  useReducedMotion,
  type TipDatum,
} from "./chart-kit";

type Row = TipDatum & { label: string; visitors: number; tickets: number };

function rowsOf(daily: readonly SiteDailyRow[]): Row[] {
  return daily.map((d) => ({
    label: dayLabel(d.date),
    visitors: d.visitors,
    tickets: d.tickets,
    tipTitle: dayLabel(d.date),
    tipRows: [
      { kind: "actual", label: "Tekil ziyaretçi", text: formatCount(d.visitors) },
      { kind: "value", label: "Görüntüleme", text: formatCount(d.pageViews) },
      { kind: "value", label: "Satılan bilet", text: formatCount(d.tickets) },
    ],
  }));
}

const table = (daily: readonly SiteDailyRow[], caption: string) => (
  <DataTable
    caption={caption}
    headers={["Gün", "Ziyaretçi", "Görüntüleme", "Bilet"]}
    rows={daily.map((d) => ({
      key: d.date,
      label: dayLabel(d.date),
      cells: [formatCount(d.visitors), formatCount(d.pageViews), formatCount(d.tickets)],
    }))}
  />
);

/** Son 30 günün günlük tekil ziyaretçisi (altın çizgi). Bir günün tekil sayıları toplanamaz; toplam yazılmaz. */
export function SiteVisitorsChart({ daily }: { daily: SiteDailyRow[] }) {
  const reduced = useReducedMotion();
  const peak = daily.reduce((max, d) => Math.max(max, d.visitors), 0);
  return (
    <ChartCard
      title="Günlük ziyaretçi (30 gün)"
      summary={`Son ${daily.length} günün günlük tekil ziyaretçisi; en yüksek gün ${formatCount(peak)}`}
      empty={peak === 0}
      legend={[{ kind: "line", label: "Tekil ziyaretçi" }]}
      height={200}
      table={table(daily, "Günlük ziyaretçi, görüntüleme ve satılan bilet")}
    >
      <ResponsiveContainer width="100%" height="100%" minWidth={0}>
        <LineChart data={rowsOf(daily)} margin={{ top: 8, right: 12, bottom: 0, left: 0 }} accessibilityLayer={false}>
          <CartesianGrid vertical={false} stroke={CHART_COLORS.grid} />
          <XAxis dataKey="label" tick={TICK_STYLE} tickLine={false} axisLine={false} interval="preserveStartEnd" minTickGap={32} />
          <YAxis width={36} tick={TICK_STYLE} tickFormatter={formatTick} tickLine={false} axisLine={false} allowDecimals={false} />
          <Tooltip content={<ChartTooltip />} {...TOOLTIP_PROPS} cursor={{ stroke: CHART_COLORS.text, strokeDasharray: "3 3" }} />
          <Line
            type="monotone"
            dataKey="visitors"
            name="Tekil ziyaretçi"
            stroke={CHART_COLORS.net}
            strokeWidth={2.5}
            dot={false}
            activeDot={{ r: 5, strokeWidth: 2, stroke: "var(--card)" }}
            isAnimationActive={!reduced}
          />
        </LineChart>
      </ResponsiveContainer>
    </ChartCard>
  );
}

/** Son 30 günün günlük satılan bilet sayısı (dolu çubuk). */
export function SiteTicketsChart({ daily }: { daily: SiteDailyRow[] }) {
  const reduced = useReducedMotion();
  const total = daily.reduce((sum, d) => sum + d.tickets, 0);
  return (
    <ChartCard
      title="Günlük satılan bilet (30 gün)"
      summary={`Son ${daily.length} günde satılan bilet: ${formatCount(total)}`}
      empty={total === 0}
      legend={[{ kind: "actual", label: "Satılan bilet" }]}
      height={200}
      table={table(daily, "Günlük satılan bilet, ziyaretçi ve görüntüleme")}
    >
      <ResponsiveContainer width="100%" height="100%" minWidth={0}>
        <BarChart data={rowsOf(daily)} margin={{ top: 8, right: 12, bottom: 0, left: 0 }} barCategoryGap={2} accessibilityLayer={false}>
          <CartesianGrid vertical={false} stroke={CHART_COLORS.grid} />
          <XAxis dataKey="label" tick={TICK_STYLE} tickLine={false} axisLine={false} interval="preserveStartEnd" minTickGap={32} />
          <YAxis width={36} tick={TICK_STYLE} tickFormatter={formatTick} tickLine={false} axisLine={false} allowDecimals={false} />
          <Tooltip content={<ChartTooltip />} {...TOOLTIP_PROPS} />
          <Bar dataKey="tickets" name="Satılan bilet" fill={CHART_COLORS.net} radius={[3, 3, 0, 0]} isAnimationActive={!reduced} />
        </BarChart>
      </ResponsiveContainer>
    </ChartCard>
  );
}
