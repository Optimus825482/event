"use client";

import { formatMoney, formatRate, isNegativeAmount } from "@/features/archive/format";
import { toCents } from "@/features/archive/money";
import { cn } from "@/lib/utils";
import { expenseSlices, incomeSlices, profitBridge } from "../finance-charts";
import type { EventMonitor } from "../snapshot";
import { BreakdownChart } from "./charts/breakdown-chart";
import { EMPTY_TEXT } from "./charts/chart-kit";
import { EstimateActualChart } from "./charts/estimate-actual-chart";
import { ProfitBridgeChart } from "./charts/profit-bridge-chart";
import { SalesCurveChart } from "./charts/sales-curve-chart";
import { useEventMonitor } from "./monitor-event-provider";

const CARD = "rounded-xl border border-white/10 bg-card p-4 shadow-surface";
const DASH = "—";

function Tile({
  label,
  estimated,
  actual,
  negativeEstimated,
  negativeActual,
  note,
}: {
  label: string;
  estimated: string;
  actual: string;
  negativeEstimated?: boolean;
  negativeActual?: boolean;
  note?: string;
}) {
  return (
    <div className={cn(CARD, "flex min-w-0 flex-col gap-2 p-3 sm:p-4")}>
      <h2 className="text-sm font-medium text-muted-foreground">{label}</h2>
      <p className="text-xs text-muted-foreground">Tahmini</p>
      <p className={cn("-mt-1.5 text-lg font-semibold leading-tight tabular-nums [overflow-wrap:anywhere]", negativeEstimated ? "text-destructive" : "text-white")}>
        {estimated}
      </p>
      <p className="text-xs text-muted-foreground">Gerçekleşen</p>
      <p className={cn("-mt-1.5 text-sm tabular-nums [overflow-wrap:anywhere]", negativeActual ? "text-destructive" : "text-foreground")}>{actual}</p>
      {note ? <p className="text-xs text-muted-foreground">{note}</p> : null}
    </div>
  );
}

/** Gösterge satırı: Gelir, Gider, Kâr, Marj, Başabaş. Rakamlar anlık görüntü dizgelerinden biçimlenir. */
function KpiRow({ monitor }: { monitor: EventMonitor }) {
  const { revenue, metrics } = monitor.finance;
  const currency = monitor.currency;
  const m = (amount: string) => formatMoney(amount, currency);
  const lossEstimated = isNegativeAmount(revenue.estimatedNet);
  const lossActual = isNegativeAmount(revenue.actualNet);
  const lossNote = lossEstimated && lossActual ? "Tahmini ve gerçekleşen zarar" : lossEstimated ? "Tahmini zarar" : lossActual ? "Gerçekleşen zarar" : undefined;
  return (
    <section aria-label="Finans göstergeleri" className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-5">
      <Tile label="Gelir" estimated={m(revenue.estimatedIncome)} actual={m(revenue.actualIncome)} />
      <Tile label="Gider" estimated={m(revenue.estimatedExpense)} actual={m(revenue.actualExpense)} />
      <Tile
        label="Kâr"
        estimated={m(revenue.estimatedNet)}
        actual={m(revenue.actualNet)}
        negativeEstimated={lossEstimated}
        negativeActual={lossActual}
        note={lossNote}
      />
      <Tile label="Marj" estimated={formatRate(metrics.estimatedMargin)} actual={formatRate(metrics.actualMargin)} />
      <div className={cn(CARD, "flex min-w-0 flex-col gap-2 p-3 sm:p-4")}>
        <h2 className="text-sm font-medium text-muted-foreground">Başabaş</h2>
        <p className="text-lg font-semibold leading-tight tabular-nums text-white">
          {metrics.breakEvenTickets === null ? DASH : `${metrics.breakEvenTickets} bilet`}
        </p>
        <p className="text-xs text-muted-foreground">
          {metrics.breakEvenOccupancy === null ? "Doluluk —" : `Doluluk ${formatRate(metrics.breakEvenOccupancy)}`}
        </p>
      </div>
    </section>
  );
}

function CasinoSummary({ monitor }: { monitor: EventMonitor }) {
  const { casino } = monitor.finance.metrics;
  const empty = casino.capacity === 0 && casino.reserved === 0 && toCents(casino.transferIncome) === BigInt(0);
  const fill = casino.fillRate === null ? 0 : Math.min(1, Math.max(0, casino.fillRate / 100));
  const rows: [string, string][] = [
    ["Kapasite", `${casino.capacity} kişi`],
    ["Rezerve", `${casino.reserved} kişi`],
    ["Gelen", `${casino.arrived} kişi`],
    ["Doluluk", formatRate(casino.fillRate)],
    ["Transfer geliri", formatMoney(casino.transferIncome, monitor.currency)],
  ];
  return (
    <section aria-label="Casino payı" className={cn(CARD, "flex min-w-0 flex-col gap-3")}>
      <h2 className="text-base font-semibold text-white">Casino payı</h2>
      {empty ? (
        <p className="py-8 text-center text-sm text-muted-foreground">{EMPTY_TEXT}</p>
      ) : (
        <>
          <div
            role="progressbar"
            aria-label="Casino doluluğu"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={casino.fillRate === null ? undefined : Math.round(casino.fillRate)}
            className="h-2 overflow-hidden rounded-full bg-white/10"
          >
            <div
              className="h-full w-full origin-left rounded-full bg-gold transition-transform duration-300 ease-out motion-reduce:transition-none"
              style={{ transform: `scaleX(${fill})` }}
            />
          </div>
          <dl className="grid grid-cols-[1fr_auto] gap-x-4 gap-y-1.5 text-sm">
            {rows.map(([label, value]) => (
              <div key={label} className="col-span-2 grid grid-cols-subgrid">
                <dt className="text-muted-foreground">{label}</dt>
                <dd className="text-right tabular-nums [overflow-wrap:anywhere]">{value}</dd>
              </div>
            ))}
          </dl>
        </>
      )}
    </section>
  );
}

/** Finans ekranı: gösterge satırı, ardından kırılımlar, karşılaştırma, kâr köprüsü, satış eğrisi, Casino özeti. */
export function FinanceContent({ monitor }: { monitor: EventMonitor }) {
  const { finance, sales, currency } = monitor;
  return (
    <div className="flex min-w-0 flex-col gap-4">
      <KpiRow monitor={monitor} />
      <div className="grid min-w-0 grid-cols-1 gap-4 lg:grid-cols-2">
        <BreakdownChart title="Gelir kırılımı" slices={incomeSlices(finance)} currency={currency} color="income" />
        <BreakdownChart title="Gider kırılımı" slices={expenseSlices(finance)} currency={currency} color="expense" />
        <EstimateActualChart revenue={finance.revenue} currency={currency} />
        <ProfitBridgeChart estimated={profitBridge(finance, "estimated")} actual={profitBridge(finance, "actual")} currency={currency} />
        <SalesCurveChart curve={sales.curve} />
        <CasinoSummary monitor={monitor} />
      </div>
    </div>
  );
}

export function FinanceView() {
  const { monitor } = useEventMonitor();
  if (!monitor) {
    return (
      <p role="status" className="py-12 text-center text-sm text-muted-foreground">
        Finans yükleniyor…
      </p>
    );
  }
  return <FinanceContent monitor={monitor} />;
}
