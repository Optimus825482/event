"use client";

import { Bar, BarChart, CartesianGrid, Cell, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { formatMoney } from "@/features/archive/format";
import { chartNumber } from "../../finance-charts";
import type { EventMonitor } from "../../snapshot";
import {
  ChartCard,
  ChartTooltip,
  CHART_COLORS,
  DataTable,
  formatTick,
  HatchPattern,
  hatchId,
  TICK_STYLE,
  TOOLTIP_PROPS,
  useReducedMotion,
  useSvgId,
  type ChartColor,
  type TipDatum,
} from "./chart-kit";

type Row = TipDatum & { name: string; color: ChartColor; estimated: number; actual: number };

const COLORS: ChartColor[] = ["income", "expense", "net", "loss"];

/** Tahmini ile gerçekleşenin yan yana karşılaştırması: toplam gelir, toplam gider, net kâr. */
export function EstimateActualChart({ revenue, currency }: { revenue: EventMonitor["finance"]["revenue"]; currency: string }) {
  const base = useSvgId("estimate");
  const reduced = useReducedMotion();
  const groups = [
    { key: "income", name: "Toplam gelir", color: "income" as const, estimated: revenue.estimatedIncome, actual: revenue.actualIncome },
    { key: "expense", name: "Toplam gider", color: "expense" as const, estimated: revenue.estimatedExpense, actual: revenue.actualExpense },
    {
      key: "net",
      name: "Net kâr",
      color: "net" as const,
      estimated: revenue.estimatedNet,
      actual: revenue.actualNet,
    },
  ];
  const empty = groups.every((g) => chartNumber(g.estimated) === 0 && chartNumber(g.actual) === 0);
  const data: Row[] = groups.map((g) => ({
    name: g.name,
    color: g.color,
    estimated: chartNumber(g.estimated),
    actual: chartNumber(g.actual),
    tipTitle: g.name,
    tipRows: [
      { kind: "estimated", label: "Tahmini", text: formatMoney(g.estimated, currency) },
      { kind: "actual", label: "Gerçekleşen", text: formatMoney(g.actual, currency) },
    ],
  }));
  // Net'te her çubuk kendi işaretine göre renklenir: zarar kırmızıdır ve tutarda eksi işareti taşır.
  const tone = (row: Row, value: number): string => CHART_COLORS[row.color === "net" && value < 0 ? "loss" : row.color];
  const patternFor = (row: Row, value: number): string => hatchId(base, row.color === "net" && value < 0 ? "loss" : row.color);
  const summary = `Tahmini ve gerçekleşen: ${groups
    .map((g) => `${g.name} tahmini ${formatMoney(g.estimated, currency)}, gerçekleşen ${formatMoney(g.actual, currency)}`)
    .join("; ")}`;
  return (
    <ChartCard
      title="Tahmini ve gerçekleşen"
      summary={summary}
      empty={empty}
      legend={[
        { kind: "estimated", label: "Tahmini" },
        { kind: "actual", label: "Gerçekleşen" },
      ]}
      height={240}
      table={
        <DataTable
          caption="Tahmini ve gerçekleşen karşılaştırması"
          headers={["Kalem", "Tahmini", "Gerçekleşen"]}
          rows={groups.map((g) => ({
            key: g.key,
            label: g.name,
            cells: [formatMoney(g.estimated, currency), formatMoney(g.actual, currency)],
          }))}
        />
      }
    >
      <ResponsiveContainer width="100%" height="100%" minWidth={0}>
        <BarChart data={data} margin={{ top: 8, right: 8, bottom: 0, left: 0 }} barGap={4} accessibilityLayer={false}>
          <defs>
            {COLORS.map((c) => (
              <HatchPattern key={c} base={base} color={c} />
            ))}
          </defs>
          <CartesianGrid vertical={false} stroke={CHART_COLORS.grid} />
          <XAxis dataKey="name" tick={TICK_STYLE} tickLine={false} axisLine={false} interval={0} />
          <YAxis width={44} tick={TICK_STYLE} tickFormatter={formatTick} tickLine={false} axisLine={false} />
          <ReferenceLine y={0} stroke={CHART_COLORS.text} />
          <Tooltip content={<ChartTooltip />} {...TOOLTIP_PROPS} />
          <Bar dataKey="estimated" name="Tahmini" strokeWidth={1.5} radius={[4, 4, 0, 0]} isAnimationActive={!reduced}>
            {data.map((row) => (
              <Cell key={row.name} fill={`url(#${patternFor(row, row.estimated)})`} stroke={tone(row, row.estimated)} />
            ))}
          </Bar>
          <Bar dataKey="actual" name="Gerçekleşen" radius={[4, 4, 0, 0]} isAnimationActive={!reduced}>
            {data.map((row) => (
              <Cell key={row.name} fill={tone(row, row.actual)} />
            ))}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </ChartCard>
  );
}
