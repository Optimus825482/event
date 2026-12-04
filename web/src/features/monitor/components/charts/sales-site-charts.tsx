"use client";

import { Bar, BarChart, CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import type { DailyRow } from "@/features/site-analytics/overview";
import { formatCount } from "../../sales-site-format";
import {
  ChartCard,
  ChartTooltip,
  CHART_COLORS,
  DataTable,
  formatTick,
  HatchPattern,
  hatchId,
  shortLabel,
  TICK_STYLE,
  TOOLTIP_PROPS,
  useReducedMotion,
  useSvgId,
  type TipDatum,
} from "./chart-kit";

type DayRow = TipDatum & { label: string; visitors: number; sessions: number };

const dayLabel = (iso: string): string => `${iso.slice(8, 10)}.${iso.slice(5, 7)}`;

/** Günlük tekil ziyaretçi (düz altın çizgi) ve oturum (kesikli çizgi); Ziyaretçi ve İlgi > Genel ile aynı seri. */
export function VisitorsChart({ daily }: { daily: DailyRow[] }) {
  const reduced = useReducedMotion();
  const data: DayRow[] = daily.map((d) => ({
    label: dayLabel(d.date),
    visitors: d.visitors,
    sessions: d.sessions,
    tipTitle: dayLabel(d.date),
    tipRows: [
      { kind: "actual", label: "Ziyaretçi", text: formatCount(d.visitors) },
      { kind: "estimated", label: "Oturum", text: formatCount(d.sessions) },
      { kind: "value", label: "Sayfa görüntüleme", text: formatCount(d.pageViews) },
    ],
  }));
  const total = daily.reduce((sum, d) => sum + d.visitors, 0);
  return (
    <ChartCard
      title="Günlük ziyaretçi"
      summary={`Günlük ziyaretçi ve oturum: ${daily.length} gün, günlük ziyaretçi toplamı ${formatCount(total)}`}
      empty={daily.length === 0}
      legend={[
        { kind: "line", label: "Tekil ziyaretçi" },
        { kind: "target", label: "Oturum" },
      ]}
      height={220}
      table={
        <DataTable
          caption="Günlük ziyaretçi, oturum ve sayfa görüntüleme"
          headers={["Gün", "Ziyaretçi", "Oturum", "Görüntüleme"]}
          rows={daily.map((d) => ({
            key: d.date,
            label: dayLabel(d.date),
            cells: [formatCount(d.visitors), formatCount(d.sessions), formatCount(d.pageViews)],
          }))}
        />
      }
    >
      <ResponsiveContainer width="100%" height="100%" minWidth={0}>
        <LineChart data={data} margin={{ top: 8, right: 12, bottom: 0, left: 0 }} accessibilityLayer={false}>
          <CartesianGrid vertical={false} stroke={CHART_COLORS.grid} />
          <XAxis dataKey="label" tick={TICK_STYLE} tickLine={false} axisLine={false} interval="preserveStartEnd" minTickGap={32} />
          <YAxis width={36} tick={TICK_STYLE} tickFormatter={formatTick} tickLine={false} axisLine={false} allowDecimals={false} />
          <Tooltip content={<ChartTooltip />} {...TOOLTIP_PROPS} cursor={{ stroke: CHART_COLORS.text, strokeDasharray: "3 3" }} />
          <Line type="monotone" dataKey="sessions" name="Oturum" stroke={CHART_COLORS.neutral} strokeWidth={2} strokeDasharray="6 4" dot={false} activeDot={false} isAnimationActive={false} />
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

type BarRow = TipDatum & { name: string; views: number; sold: number };
export type InterestChartRow = { key: string; name: string; views: number; sold: number; selects: number };

const ROW_HEIGHT = 46;
const AXIS_HEIGHT = 30;

/** Görüntüleme (taralı, çerçeveli) ve satılan koltuk (dolu) yatay çubukları; her satırda ikisi yan yana. */
export function InterestChart({ title, rows }: { title: string; rows: InterestChartRow[] }) {
  const base = useSvgId("interest");
  const reduced = useReducedMotion();
  const tone = CHART_COLORS.net;
  const data: BarRow[] = rows.map((r) => ({
    name: shortLabel(r.name),
    views: r.views,
    sold: r.sold,
    tipTitle: r.name,
    tipRows: [
      { kind: "estimated", label: "Görüntüleme", text: formatCount(r.views) },
      { kind: "value", label: "Seçilme", text: formatCount(r.selects) },
      { kind: "actual", label: "Satılan koltuk (toplam)", text: formatCount(r.sold) },
    ],
  }));
  return (
    <ChartCard
      title={title}
      summary={`${title}: ${rows.map((r) => `${r.name} ${formatCount(r.views)} görüntüleme, ${formatCount(r.sold)} satılan koltuk`).join("; ")}`}
      empty={rows.length === 0}
      legend={[
        { kind: "estimated", label: "Görüntüleme" },
        { kind: "actual", label: "Satılan koltuk (toplam)" },
      ]}
      height={rows.length * ROW_HEIGHT + AXIS_HEIGHT}
      table={
        <DataTable
          caption={title}
          headers={["Ad", "Görüntüleme", "Seçilme", "Satılan"]}
          rows={rows.map((r) => ({ key: r.key, label: r.name, cells: [formatCount(r.views), formatCount(r.selects), formatCount(r.sold)] }))}
        />
      }
    >
      <ResponsiveContainer width="100%" height="100%" minWidth={0}>
        <BarChart layout="vertical" data={data} margin={{ top: 0, right: 12, bottom: 0, left: 0 }} barCategoryGap={8} barGap={2} accessibilityLayer={false}>
          <defs>
            <HatchPattern base={base} color="net" />
          </defs>
          <CartesianGrid horizontal={false} stroke={CHART_COLORS.grid} />
          <XAxis type="number" tick={TICK_STYLE} tickFormatter={formatTick} tickLine={false} axisLine={false} allowDecimals={false} />
          <YAxis type="category" dataKey="name" width={80} tick={TICK_STYLE} tickLine={false} axisLine={false} interval={0} />
          <Tooltip content={<ChartTooltip />} {...TOOLTIP_PROPS} />
          <Bar dataKey="views" name="Görüntüleme" fill={`url(#${hatchId(base, "net")})`} stroke={tone} strokeWidth={1.5} barSize={12} radius={[0, 4, 4, 0]} isAnimationActive={!reduced} />
          <Bar dataKey="sold" name="Satılan koltuk (toplam)" fill={tone} barSize={12} radius={[0, 4, 4, 0]} isAnimationActive={!reduced} />
        </BarChart>
      </ResponsiveContainer>
    </ChartCard>
  );
}
