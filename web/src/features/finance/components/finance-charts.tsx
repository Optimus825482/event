// Finans grafikleri: yalnızca CSS tabanlı, ek bağımlılık gerektirmeyen özet görselleri.
// Yüzdeler yalnızca çubuk genişliği içindir; para aritmetiği `bigint` ile yapılır (kayan nokta yok).
import { SectionHeading } from "@/components/layout/section-heading";
import { SECTION_ICONS } from "@/components/ui/icons";
import { SURFACE, SURFACE_INSET, SURFACE_PADDING } from "@/components/ui/surface";
import { SALE_CATEGORIES, SALE_CATEGORY_LABELS } from "@/domain/seating";
import { formatMoney as formatSignedMoney, isNegativeAmount } from "@/features/archive/format";
import { toCents } from "@/features/archive/money";
import { cn } from "@/lib/utils";
import { FINANCE_CATEGORY_LABELS } from "../constants";
import type { FinanceOverview } from "../overview";

const ZERO = BigInt(0);

/** Geçersiz/boş tutarda grafik kırılmasın: güvenli, mutlak kuruş dönüşümü. */
function absCents(amount: string | null): bigint {
  if (!amount) return ZERO;
  try {
    const cents = toCents(amount);
    return cents < ZERO ? -cents : cents;
  } catch {
    return ZERO;
  }
}

/** Değer / en büyük değer oranı (0–100); tamamen kuruş üzerinden. */
function widthPercent(value: string | null, max: bigint): number {
  const cents = absCents(value);
  if (max <= ZERO || cents <= ZERO) return 0;
  const ratio = Number((cents * BigInt(1000)) / max) / 10;
  return Math.min(ratio, 100);
}

const largest = (values: (string | null)[]) => values.reduce<bigint>((max, value) => (absCents(value) > max ? absCents(value) : max), ZERO);

function Bar({ label, value, max, currency, className }: { label: string; value: string | null; max: bigint; currency: string; className: string }) {
  return (
    <div className="flex items-center gap-2">
      <div className="h-2.5 min-w-0 flex-1 overflow-hidden rounded-full bg-muted">
        <div className={cn("h-full rounded-full", className)} style={{ width: `${widthPercent(value, max)}%` }} />
      </div>
      <span className="w-40 shrink-0 text-right text-xs text-muted-foreground tabular-nums">
        {label} {value === null ? "—" : formatSignedMoney(value, currency)}
      </span>
    </div>
  );
}

/** Finans özet grafikleri: gelir–gider, hedef kâra ilerleme, gider dağılımı ve kategori bazında satış. */
export function FinanceCharts({ overview }: { overview: FinanceOverview }) {
  const { revenue, metrics, currency, summary } = overview;

  const columns = [
    { label: "Öngörülen gelir", value: revenue.estimatedIncome, bar: "bg-blue-500/60" },
    { label: "Gerçekleşen gelir", value: revenue.actualIncome, bar: "bg-emerald-500/70" },
    { label: "Tahmini gider", value: revenue.estimatedExpense, bar: "bg-amber-500/60" },
    { label: "Gerçekleşen gider", value: revenue.actualExpense, bar: "bg-red-500/60" },
  ] as const;
  const columnMax = largest(columns.map((column) => column.value));

  const target = summary.targetProfit;
  const progressRows = [
    { label: "Tahmini net", value: revenue.estimatedNet, bar: "bg-blue-500/70" },
    { label: "Gerçekleşen net", value: revenue.actualNet, bar: "bg-emerald-500/70" },
  ];
  const progressMax = largest([target, ...progressRows.map((row) => row.value)]);
  const targetMark = widthPercent(target, progressMax);

  const categoryMax = largest(metrics.expenseByCategory.flatMap((row) => [row.estimated, row.actual]));
  const ticketRows = SALE_CATEGORIES.map((category) => ({ category, ...revenue.byCategory[category] })).filter(
    (row) => row.seats > 0 || row.sold > 0,
  );

  return (
    <section
      role="region"
      aria-labelledby="finance-charts-heading"
      className={cn(SURFACE, SURFACE_PADDING.md, "min-w-0 space-y-6")}
    >
      <SectionHeading id="finance-charts-heading" title="Finans grafikleri" icon={<SECTION_ICONS.charts />} />

      <div className="grid gap-6 lg:grid-cols-2">
        <div className="min-w-0 space-y-3">
          <h3 className="text-sm font-medium text-muted-foreground">Gelir – gider</h3>
          <div className={cn(SURFACE_INSET, SURFACE_PADDING.sm, "flex h-52 items-end justify-around gap-3")}>
            {columns.map((column) => (
              <div key={column.label} className="flex h-full min-w-0 flex-1 flex-col items-center justify-end gap-2">
                <span className="max-w-full text-center text-[11px] leading-tight font-medium break-words tabular-nums">
                  {formatSignedMoney(column.value, currency)}
                </span>
                <div
                  className={cn("w-full max-w-16 rounded-t-md", column.bar)}
                  style={{ height: `${Math.max(widthPercent(column.value, columnMax) * 0.6, 2)}%` }}
                />
                <span className="text-center text-[11px] leading-tight text-muted-foreground">{column.label}</span>
              </div>
            ))}
          </div>
        </div>

        <div className="min-w-0 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-medium text-muted-foreground">Hedef kâra ilerleme</h3>
            <span className="text-xs text-muted-foreground tabular-nums">Hedef: {formatSignedMoney(target, currency)}</span>
          </div>
          <ul className="space-y-4">
            {progressRows.map((row) => {
              const negative = isNegativeAmount(row.value);
              return (
                <li key={row.label} className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="text-muted-foreground">{row.label}</span>
                    <span className={cn("font-medium tabular-nums", negative ? "text-red-400" : "text-foreground")}>
                      {formatSignedMoney(row.value, currency)}
                    </span>
                  </div>
                  <div className="relative h-3 rounded-full bg-muted">
                    <div
                      className={cn("h-full rounded-full", negative ? "bg-red-500/70" : row.bar)}
                      style={{ width: `${negative ? 0 : Math.max(widthPercent(row.value, progressMax), 2)}%` }}
                    />
                    {targetMark > 0 ? (
                      <span
                        aria-hidden
                        className="absolute inset-y-[-3px] w-0.5 rounded-full bg-foreground/70"
                        style={{ left: `calc(${targetMark}% - 1px)` }}
                      />
                    ) : null}
                  </div>
                </li>
              );
            })}
          </ul>
          <p className="text-xs text-muted-foreground">Dikey çizgi hedef kârı gösterir; net negatifse çubuk boş kalır.</p>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <div className="min-w-0 space-y-3">
          <h3 className="text-sm font-medium text-muted-foreground">Gider dağılımı</h3>
          {metrics.expenseByCategory.length === 0 ? (
            <p className="text-sm text-muted-foreground">Gider kalemi girildiğinde kategori dağılımı burada görünür.</p>
          ) : (
            <ul className="space-y-4">
              {metrics.expenseByCategory.map((row) => (
                <li key={row.category} className="space-y-1.5">
                  <p className="text-sm font-medium">{FINANCE_CATEGORY_LABELS[row.category]}</p>
                  <Bar label="Tahmini" value={row.estimated} max={categoryMax} currency={currency} className="bg-slate-400/60 dark:bg-slate-500/50" />
                  <Bar
                    label="Gerçek"
                    value={row.variance === null ? null : row.actual}
                    max={categoryMax}
                    currency={currency}
                    className="bg-emerald-500/80"
                  />
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="min-w-0 space-y-3">
          <h3 className="text-sm font-medium text-muted-foreground">Kategori bazında bilet satışı</h3>
          {ticketRows.length === 0 ? (
            <p className="text-sm text-muted-foreground">Masalar sınıflandırılıp satışa açıldığında burada görünür.</p>
          ) : (
            <ul className="space-y-4">
              {ticketRows.map((row) => {
                const sold = row.seats > 0 ? Math.min(Math.round((row.sold / row.seats) * 1000) / 10, 100) : 0;
                return (
                  <li key={row.category} className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2 text-sm">
                      <span className="font-medium">{SALE_CATEGORY_LABELS[row.category]}</span>
                      <span className="text-xs text-muted-foreground tabular-nums">
                        {row.sold} / {row.seats} sandalye
                      </span>
                    </div>
                    <div className="h-2.5 overflow-hidden rounded-full bg-muted">
                      <div className="h-full rounded-full bg-emerald-500/80" style={{ width: `${sold}%` }} />
                    </div>
                    <p className="text-xs text-muted-foreground tabular-nums">
                      {formatSignedMoney(row.actual, currency)} satıldı · tamamı satılırsa {formatSignedMoney(row.projected, currency)}
                    </p>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </div>
    </section>
  );
}
