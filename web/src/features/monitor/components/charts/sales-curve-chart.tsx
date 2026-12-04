"use client";

import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { salesCurveSeries } from "../../finance-charts";
import type { SalesCurve } from "../../sales-curve";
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

type Row = TipDatum & { label: string; cumulative: number; target: number };

/** Kümülatif bilet satışı (düz altın çizgi, gerçekleşen) ve doğrusal hedef çizgisi (kesikli, soluk). En çok 90 nokta. */
export function SalesCurveChart({ curve }: { curve: SalesCurve }) {
  const reduced = useReducedMotion();
  const series = salesCurveSeries(curve);
  const data: Row[] = series.map((p) => ({
    label: p.label,
    cumulative: p.cumulative,
    target: p.target,
    tipTitle: p.label,
    tipRows: [
      { kind: "actual", label: "Satılan bilet", text: String(p.cumulative) },
      { kind: "estimated", label: "Hedef", text: String(p.target) },
    ],
  }));
  const last = series.at(-1);
  const summary = last
    ? `Kümülatif satış eğrisi: ${series.length} gün, son gün ${last.label} satılan bilet ${last.cumulative}, hedef ${last.target}`
    : "Kümülatif satış eğrisi";
  return (
    <ChartCard
      title="Satış eğrisi"
      summary={summary}
      empty={series.length === 0}
      legend={[
        { kind: "line", label: "Satılan bilet (gerçekleşen)" },
        { kind: "target", label: "Hedef (doğrusal)" },
      ]}
      height={240}
      table={
        <DataTable
          caption="Kümülatif bilet satışı ve hedef"
          headers={["Gün", "Satılan", "Hedef"]}
          rows={series.map((p) => ({ key: p.day, label: p.label, cells: [String(p.cumulative), String(p.target)] }))}
        />
      }
    >
      <ResponsiveContainer width="100%" height="100%" minWidth={0}>
        <LineChart data={data} margin={{ top: 8, right: 12, bottom: 0, left: 0 }} accessibilityLayer={false}>
          <CartesianGrid vertical={false} stroke={CHART_COLORS.grid} />
          <XAxis dataKey="label" tick={TICK_STYLE} tickLine={false} axisLine={false} interval="preserveStartEnd" minTickGap={32} />
          <YAxis width={36} tick={TICK_STYLE} tickFormatter={formatTick} tickLine={false} axisLine={false} allowDecimals={false} />
          <Tooltip content={<ChartTooltip />} {...TOOLTIP_PROPS} cursor={{ stroke: CHART_COLORS.text, strokeDasharray: "3 3" }} />
          <Line
            type="monotone"
            dataKey="target"
            name="Hedef"
            stroke={CHART_COLORS.neutral}
            strokeWidth={2}
            strokeDasharray="6 4"
            dot={false}
            activeDot={false}
            isAnimationActive={false}
          />
          <Line
            type="monotone"
            dataKey="cumulative"
            name="Satılan bilet"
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
