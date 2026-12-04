"use client";

import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { formatMoney } from "@/features/archive/format";
import { chartNumber, type BreakdownSlice } from "../../finance-charts";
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
  type ChartColor,
  type TipDatum,
} from "./chart-kit";

type Row = TipDatum & { name: string; estimated: number; actual: number | undefined };

const ROW_HEIGHT = 46;
const AXIS_HEIGHT = 30;
const NOT_ENTERED = "Girilmedi";

/**
 * Kırılım: her dilim için iki çubuk, tahmini (taralı, çerçeveli) ve gerçekleşen (dolu). Gerçekleşen girilmemişse
 * o dilimde dolu çubuk çizilmez. Uzun adlar eksende kısalır; tam adlar ipucunda ve rakam tablosundadır.
 */
export function BreakdownChart({
  title,
  slices,
  currency,
  color,
}: {
  title: string;
  slices: BreakdownSlice[];
  currency: string;
  color: Extract<ChartColor, "income" | "expense">;
}) {
  const base = useSvgId("breakdown");
  const reduced = useReducedMotion();
  const tone = CHART_COLORS[color];
  const data: Row[] = slices.map((s) => ({
    name: shortLabel(s.label),
    estimated: chartNumber(s.estimated),
    actual: s.actual === null ? undefined : chartNumber(s.actual),
    tipTitle: s.label,
    tipRows: [
      { kind: "estimated", label: "Tahmini", text: formatMoney(s.estimated, currency) },
      { kind: "actual", label: "Gerçekleşen", text: s.actual === null ? NOT_ENTERED : formatMoney(s.actual, currency) },
    ],
  }));
  const summary = `${title}: ${slices
    .map((s) => `${s.label} tahmini ${formatMoney(s.estimated, currency)}, gerçekleşen ${s.actual === null ? NOT_ENTERED : formatMoney(s.actual, currency)}`)
    .join("; ")}`;
  return (
    <ChartCard
      title={title}
      summary={summary}
      empty={slices.length === 0}
      legend={[
        { kind: "estimated", label: "Tahmini" },
        { kind: "actual", label: "Gerçekleşen" },
      ]}
      height={slices.length * ROW_HEIGHT + AXIS_HEIGHT}
      table={
        <DataTable
          caption={title}
          headers={["Kalem", "Tahmini", "Gerçekleşen"]}
          rows={slices.map((s) => ({
            key: s.key,
            label: s.label,
            cells: [formatMoney(s.estimated, currency), s.actual === null ? "—" : formatMoney(s.actual, currency)],
          }))}
        />
      }
    >
      <ResponsiveContainer width="100%" height="100%" minWidth={0}>
        <BarChart
          layout="vertical"
          data={data}
          margin={{ top: 0, right: 12, bottom: 0, left: 0 }}
          barCategoryGap={8}
          barGap={2}
          accessibilityLayer={false}
        >
          <defs>
            <HatchPattern base={base} color={color} />
          </defs>
          <CartesianGrid horizontal={false} stroke={CHART_COLORS.grid} />
          <XAxis type="number" tick={TICK_STYLE} tickFormatter={formatTick} tickLine={false} axisLine={false} />
          <YAxis type="category" dataKey="name" width={96} tick={TICK_STYLE} tickLine={false} axisLine={false} interval={0} />
          <Tooltip content={<ChartTooltip />} {...TOOLTIP_PROPS} />
          <Bar
            dataKey="estimated"
            name="Tahmini"
            fill={`url(#${hatchId(base, color)})`}
            stroke={tone}
            strokeWidth={1.5}
            barSize={12}
            radius={[0, 4, 4, 0]}
            isAnimationActive={!reduced}
          />
          <Bar dataKey="actual" name="Gerçekleşen" fill={tone} barSize={12} radius={[0, 4, 4, 0]} isAnimationActive={!reduced} />
        </BarChart>
      </ResponsiveContainer>
    </ChartCard>
  );
}
