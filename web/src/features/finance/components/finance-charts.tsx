// Finans grafikleri: yalnızca CSS/SVG tabanlı, ek bağımlılık gerektirmeyen özet görselleri.
// Yüzdeler yalnızca çubuk genişliği içindir; para aritmetiği `bigint` ile yapılır (kayan nokta yok).
import { cn } from "@/lib/utils";
import { formatMoney as formatSignedMoney, isNegativeAmount } from "@/features/archive/format";
import { subMoney } from "@/features/archive/money";
import { FINANCE_CATEGORY_LABELS, type FinanceCategory } from "../constants";
import { addMoney, toMinor } from "../money";
import type { FinanceOverview } from "../overview";

/** Geçersiz/boş tutarda grafik kırılmasın: güvenli kuruş dönüşümü. */
function safeMinor(amount: string | null): bigint {
  if (!amount) return BigInt(0);
  try {
    return toMinor(amount);
  } catch {
    return BigInt(0);
  }
}

/** Değer / en büyük değer oranını yüzde (0–100) olarak döndürür; tamamen kuruş üzerinden. */
function widthPercent(value: string, maxMinor: bigint): number {
  const minor = safeMinor(value);
  if (maxMinor <= BigInt(0) || minor <= BigInt(0)) return 0;
  return Number((minor * BigInt(1000)) / maxMinor) / 10;
}

type CategoryRow = { category: FinanceCategory; estimated: string; actual: string };

/** Gider kalemlerini kategoriye göre toplar; hiç tutarı olmayan kategoriyi listelemez. */
function expenseCategoryRows(items: FinanceOverview["items"]): CategoryRow[] {
  const rows: CategoryRow[] = [];
  for (const category of Object.keys(FINANCE_CATEGORY_LABELS) as FinanceCategory[]) {
    const scoped = items.filter((item) => item.direction === "expense" && item.category === category);
    if (scoped.length === 0) continue;
    const estimated = addMoney(...scoped.map((item) => item.estimatedAmount));
    const actual = addMoney(...scoped.map((item) => item.actualAmount ?? "0.00"));
    if (estimated === "0.00" && actual === "0.00") continue;
    rows.push({ category, estimated, actual });
  }
  return rows;
}

function BarPair({ estimated, actual, maxMinor, currency }: { estimated: string; actual: string; maxMinor: bigint; currency: string }) {
  return (
    <div className="min-w-0 flex-1 space-y-1">
      <div className="flex items-center gap-2">
        <div className="h-2.5 flex-1 overflow-hidden rounded-full bg-muted">
          <div className="h-full rounded-full bg-slate-400/60 dark:bg-slate-500/50" style={{ width: `${widthPercent(estimated, maxMinor)}%` }} />
        </div>
        <span className="w-32 shrink-0 text-right text-xs text-muted-foreground tabular-nums">
          Tahmini {formatSignedMoney(estimated, currency)}
        </span>
      </div>
      <div className="flex items-center gap-2">
        <div className="h-2.5 flex-1 overflow-hidden rounded-full bg-muted">
          <div className="h-full rounded-full bg-emerald-500/80" style={{ width: `${widthPercent(actual, maxMinor)}%` }} />
        </div>
        <span className="w-32 shrink-0 text-right text-xs font-medium text-foreground tabular-nums">
          Gerçek {formatSignedMoney(actual, currency)}
        </span>
      </div>
    </div>
  );
}

/** Finans özet grafikleri: kategori dağılımı, gelir–gider sütunları ve hedef kâr ilerlemesi. */
export function FinanceCharts({ overview }: { overview: FinanceOverview }) {
  const { summary, items, currency, plan } = overview;
  const categoryRows = expenseCategoryRows(items);

  const categoryMax = categoryRows.reduce<bigint>((max, row) => {
    const rowMax = safeMinor(row.estimated) > safeMinor(row.actual) ? safeMinor(row.estimated) : safeMinor(row.actual);
    return rowMax > max ? rowMax : max;
  }, BigInt(0));

  const columns = [
    { label: "Tahmini gelir", value: summary.estimatedOtherIncome, bar: "bg-blue-500/60" },
    { label: "Gerçekleşen gelir", value: summary.actualOtherIncome, bar: "bg-emerald-500/70" },
    { label: "Tahmini gider", value: summary.estimatedExpense, bar: "bg-amber-500/60" },
    { label: "Gerçekleşen gider", value: summary.actualExpense, bar: "bg-red-500/60" },
  ] as const;
  const columnMax = columns.reduce<bigint>((max, column) => (safeMinor(column.value) > max ? safeMinor(column.value) : max), BigInt(0));

  const estimatedNet = subMoney(summary.estimatedOtherIncome, summary.estimatedExpense);
  const actualNet = subMoney(summary.actualOtherIncome, summary.actualExpense);
  const target = plan.targetProfit;
  const progressRows = [
    { label: "Tahmini net", value: estimatedNet, bar: "bg-blue-500/70" },
    { label: "Gerçekleşen net", value: actualNet, bar: "bg-emerald-500/70" },
  ];
  const progressMax = progressRows.reduce<bigint>((max, row) => {
    const abs = safeMinor(isNegativeAmount(row.value) ? row.value.slice(1) : row.value);
    const targetMinor = safeMinor(target);
    const biggest = abs > targetMinor ? abs : targetMinor;
    return biggest > max ? biggest : max;
  }, BigInt(0));

  return (
    <section role="region" aria-labelledby="finance-charts-heading" className="min-w-0 space-y-5 rounded-xl border border-border bg-card p-4 text-card-foreground sm:p-5">
      <h2 id="finance-charts-heading" className="text-lg font-semibold">
        Finans grafikleri
      </h2>

      <div className="grid gap-6 lg:grid-cols-2">
        <div className="min-w-0 space-y-3">
          <h3 className="text-sm font-medium text-muted-foreground">Gider kategorileri</h3>
          {categoryRows.length === 0 ? (
            <p className="text-sm text-muted-foreground">Gider kalemi girildiğinde kategori dağılımı burada görünür.</p>
          ) : (
            <ul className="space-y-4">
              {categoryRows.map((row) => (
                <li key={row.category} className="space-y-1.5">
                  <p className="text-sm font-medium">{FINANCE_CATEGORY_LABELS[row.category]}</p>
                  <BarPair estimated={row.estimated} actual={row.actual} maxMinor={categoryMax} currency={currency} />
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="min-w-0 space-y-3">
          <h3 className="text-sm font-medium text-muted-foreground">Gelir – gider özeti</h3>
          <div className="flex h-48 items-end justify-around gap-4 rounded-lg border border-border/60 bg-muted/30 p-4">
            {columns.map((column) => (
              <div key={column.label} className="flex h-full min-w-0 flex-1 flex-col items-center justify-end gap-2">
                <span className="text-xs font-medium tabular-nums">{formatSignedMoney(column.value, currency)}</span>
                <div
                  className={cn("w-full max-w-16 rounded-t-md", column.bar)}
                  style={{ height: `${Math.max(widthPercent(column.value, columnMax), 2)}%` }}
                />
                <span className="text-center text-[11px] leading-tight text-muted-foreground">{column.label}</span>
              </div>
            ))}
          </div>
        </div>
      </div>

      <div className="min-w-0 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-medium text-muted-foreground">Hedef kâra ilerleme</h3>
          <span className="text-xs text-muted-foreground">Hedef kâr: {formatSignedMoney(target, currency)}</span>
        </div>
        <ul className="space-y-3">
          {progressRows.map((row) => {
            const negative = isNegativeAmount(row.value);
            const width = negative ? 0 : widthPercent(row.value, progressMax);
            return (
              <li key={row.label} className="space-y-1">
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="text-muted-foreground">{row.label}</span>
                  <span className={cn("font-medium tabular-nums", negative ? "text-red-600 dark:text-red-400" : "text-foreground")}>
                    {formatSignedMoney(row.value, currency)}
                  </span>
                </div>
                <div className="h-3 overflow-hidden rounded-full bg-muted">
                  <div className={cn("h-full rounded-full", negative ? "bg-red-500/70" : row.bar)} style={{ width: `${Math.max(width, negative ? 0 : 2)}%` }} />
                </div>
              </li>
            );
          })}
        </ul>
      </div>
    </section>
  );
}
