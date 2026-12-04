"use client";

import { useState } from "react";
import { Bar, BarChart, CartesianGrid, Cell, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { formatMoney } from "@/features/archive/format";
import { subMoney } from "@/features/archive/money";
import { cn } from "@/lib/utils";
import { chartNumber, type BridgeBasis, type BridgeStep } from "../../finance-charts";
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

type Row = TipDatum & { key: string; name: string; color: ChartColor; range: [number, number]; flagged: boolean };

const ROW_HEIGHT = 30;
const AXIS_HEIGHT = 30;
const BASIS_LABELS: Record<BridgeBasis, string> = { estimated: "Tahmini", actual: "Gerçekleşen" };

/** Adımın etkisi (işaretsiz tutar): gelir adımı artışı, gider adımı azalışı; Net adımı toplamın kendisi. */
function impact(step: BridgeStep): string {
  if (step.kind === "total") return step.end;
  if (step.kind === "discrepancy") {
    const gap = subMoney(step.end, step.start);
    return gap.startsWith("-") ? gap.slice(1) : gap;
  }
  return step.kind === "income" ? subMoney(step.end, step.start) : subMoney(step.start, step.end);
}

/** Etki öneki: gelir +, gider −, fark ±; Net adımında yok. */
function signOf(step: BridgeStep): string {
  if (step.kind === "income") return "+ ";
  if (step.kind === "expense") return "− ";
  if (step.kind === "discrepancy") return subMoney(step.end, step.start).startsWith("-") ? "− " : "+ ";
  return "";
}

function colorOf(step: BridgeStep): ChartColor {
  if (step.kind === "income") return "income";
  if (step.kind === "expense") return "expense";
  if (step.kind === "discrepancy") return "neutral";
  return step.end.startsWith("-") ? "loss" : "net";
}

/** Düğme: dolu yüzey (seçili altın, değilse ikincil yüzey); durum `aria-pressed` ile de iletilir. */
function BasisToggle({ value, onChange }: { value: BridgeBasis; onChange: (basis: BridgeBasis) => void }) {
  return (
    <div role="group" aria-label="Köprü bazı" className="flex gap-1.5">
      {(Object.keys(BASIS_LABELS) as BridgeBasis[]).map((basis) => (
        <button
          key={basis}
          type="button"
          aria-pressed={value === basis}
          onClick={() => onChange(basis)}
          className={cn(
            "min-h-11 touch-manipulation select-none rounded-lg px-3 text-sm font-medium outline-none transition-[transform,background-color] duration-150 ease-out focus-visible:ring-[3px] focus-visible:ring-gold/70 active:scale-[0.97] motion-reduce:transition-none motion-reduce:active:scale-100",
            value === basis ? "bg-gold text-gold-foreground" : "bg-secondary text-secondary-foreground",
          )}
        >
          {BASIS_LABELS[basis]}
        </button>
      ))}
    </div>
  );
}

/**
 * Kâr köprüsü: gelir → her gider kategorisi → net. Aralık çubukları sıfır çizgisini aşabilir (zarar). Gerçekleşen
 * bazı dolu, tahmini bazı taralı ve çerçeveli çizilir; düğme ve lejant hangi bazın gösterildiğini yazar.
 */
export function ProfitBridgeChart({
  estimated,
  actual,
  currency,
}: {
  estimated: BridgeStep[];
  actual: BridgeStep[];
  currency: string;
}) {
  const [basis, setBasis] = useState<BridgeBasis>("estimated");
  const base = useSvgId("bridge");
  const reduced = useReducedMotion();
  const steps = basis === "estimated" ? estimated : actual;
  const hatched = basis === "estimated";
  const hasGap = steps.some((s) => s.kind === "discrepancy");
  const data: Row[] = steps.map((s) => {
    const a = chartNumber(s.start);
    const b = chartNumber(s.end);
    const sign = signOf(s);
    const delta = impact(s);
    return {
      name: shortLabel(s.label),
      color: colorOf(s),
      range: a <= b ? [a, b] : [b, a],
      key: s.key,
      flagged: s.kind === "discrepancy",
      tipTitle: s.kind === "discrepancy" ? `${s.label}: uyuşmazlık` : s.label,
      tipRows: [
        { kind: "value", label: s.kind === "total" ? BASIS_LABELS[basis] : `${BASIS_LABELS[basis]} etki`, text: `${sign}${formatMoney(delta, currency)}` },
        { kind: "value", label: "Toplam", text: formatMoney(s.end, currency) },
      ],
    };
  });
  const net = steps.at(-1);
  const summary = `Kâr köprüsü, ${BASIS_LABELS[basis].toLowerCase()}: ${steps
    .map((s) => (s.kind === "discrepancy" ? `${s.label}, uyuşmazlık ${signOf(s)}${formatMoney(impact(s), currency)}` : `${s.label} ${formatMoney(impact(s), currency)}`))
    .join("; ")}`;
  // Yalnızca net adımı varsa (gelir ve gider kaydı yok) çizilecek şey yoktur.
  const empty = steps.length <= 1 && (net === undefined || chartNumber(net.end) === 0);
  return (
    <ChartCard
      title="Kâr köprüsü"
      summary={summary}
      empty={empty}
      controls={<BasisToggle value={basis} onChange={setBasis} />}
      legend={[
        { kind: hatched ? "estimated" : "actual", label: BASIS_LABELS[basis] },
        ...(hasGap ? [{ kind: "estimated" as const, label: "Kesikli çerçeve: eşleşmeyen fark" }] : []),
      ]}
      height={data.length * ROW_HEIGHT + AXIS_HEIGHT}
      table={
        <DataTable
          caption={`Kâr köprüsü, ${BASIS_LABELS[basis].toLowerCase()}`}
          headers={["Adım", "Etki", "Toplam"]}
          rows={steps.map((s) => ({
            key: s.key,
            label: s.label,
            cells: [
              s.kind === "total" ? "—" : `${s.kind === "discrepancy" ? "Uyuşmazlık " : ""}${signOf(s)}${formatMoney(impact(s), currency)}`,
              formatMoney(s.end, currency),
            ],
          }))}
        />
      }
    >
      <ResponsiveContainer width="100%" height="100%" minWidth={0}>
        <BarChart layout="vertical" data={data} margin={{ top: 0, right: 12, bottom: 0, left: 0 }} barCategoryGap={6} accessibilityLayer={false}>
          <defs>
            {(["income", "expense", "net", "loss", "neutral"] as const).map((c) => (
              <HatchPattern key={c} base={base} color={c} />
            ))}
          </defs>
          <CartesianGrid horizontal={false} stroke={CHART_COLORS.grid} />
          <XAxis type="number" tick={TICK_STYLE} tickFormatter={formatTick} tickLine={false} axisLine={false} />
          <YAxis type="category" dataKey="name" width={96} tick={TICK_STYLE} tickLine={false} axisLine={false} interval={0} />
          <ReferenceLine x={0} stroke={CHART_COLORS.text} />
          <Tooltip content={<ChartTooltip />} {...TOOLTIP_PROPS} />
          <Bar dataKey="range" name="Köprü" barSize={16} radius={3} strokeWidth={hatched ? 1.5 : 0} isAnimationActive={!reduced}>
            {data.map((row) => (
              <Cell
                key={row.key}
                // Fark adımı her bazda taralı ve kesikli çerçevelidir: normal bir adım gibi görünmez.
                fill={hatched || row.flagged ? `url(#${hatchId(base, row.color)})` : CHART_COLORS[row.color]}
                stroke={CHART_COLORS[row.color]}
                strokeWidth={row.flagged ? 2 : hatched ? 1.5 : 0}
                strokeDasharray={row.flagged ? "4 3" : undefined}
              />
            ))}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </ChartCard>
  );
}
