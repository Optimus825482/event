// Etkinlik finans tabloları: gösterge kutuları, gelir–gider tablosu, Casino ve ödeme durumu.
// Yalnızca gösterim; tüm tutarlar sunucuda hesaplanmış dizgelerdir.
import { SALE_CATEGORIES, SALE_CATEGORY_LABELS } from "@/domain/seating";
import { formatMoney as formatSignedMoney, formatRate, isNegativeAmount } from "@/features/archive/format";
import { subMoney } from "@/features/archive/money";
import { cn } from "@/lib/utils";
import { CASINO_COST_MODE_LABELS, FINANCE_CATEGORY_LABELS } from "../constants";
import type { FinanceOverview } from "../overview";

const NEGATIVE = "text-red-700 dark:text-red-400";
const POSITIVE = "text-emerald-700 dark:text-emerald-400";

function Tile({ label, value, hint }: { label: string; value: string; hint?: string | undefined }) {
  return (
    <div className="min-w-0 rounded-lg border border-border/70 bg-muted/20 p-3">
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="mt-1 text-base font-semibold break-words tabular-nums">{value}</dd>
      {hint ? <p className="mt-0.5 text-xs break-words text-muted-foreground tabular-nums">{hint}</p> : null}
    </div>
  );
}

const moneyOrDash = (amount: string | null, currency: string) => (amount === null ? "—" : formatSignedMoney(amount, currency));

/** Göstergeler: doluluk, başabaş, marj, kişi başı maliyet ve gelir. */
export function FinanceKpis({ overview }: { overview: FinanceOverview }) {
  const { metrics, revenue, headcount, currency } = overview;
  return (
    <section
      role="region"
      aria-labelledby="finance-kpis-heading"
      className="min-w-0 space-y-3 rounded-xl border border-border bg-card p-4 text-card-foreground"
    >
      <h2 id="finance-kpis-heading" className="text-lg font-semibold">
        Göstergeler
      </h2>
      <dl className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-4">
        <Tile
          label="Bilet doluluğu"
          value={formatRate(metrics.sellThrough)}
          hint={`${revenue.ticketsSold} / ${revenue.sellableSeats} sandalye`}
        />
        <Tile
          label="Başabaş noktası"
          value={metrics.breakEvenTickets === null ? "—" : `${metrics.breakEvenTickets} bilet`}
          hint={
            metrics.breakEvenTickets === null
              ? "Fiyat girilince hesaplanır"
              : `${formatRate(metrics.breakEvenOccupancy)} doluluk · ${formatSignedMoney(revenue.breakEvenTicketRevenue, currency)}`
          }
        />
        <Tile
          label="Ortalama bilet fiyatı"
          value={moneyOrDash(metrics.averageTicketPrice, currency)}
          hint="Kesilen biletler üzerinden"
        />
        <Tile
          label="Kâr marjı"
          value={formatRate(metrics.actualMargin)}
          hint={`Tahmini ${formatRate(metrics.estimatedMargin)}`}
        />
        <Tile
          label="Kişi başı maliyet"
          value={moneyOrDash(metrics.costPerGuestActual, currency)}
          hint={`Tahmini ${moneyOrDash(metrics.costPerGuestEstimated, currency)}`}
        />
        <Tile
          label="Kişi başı gelir"
          value={moneyOrDash(metrics.revenuePerGuestActual, currency)}
          hint={`Tahmini ${moneyOrDash(metrics.revenuePerGuestEstimated, currency)}`}
        />
        <Tile
          label="Sanatçı ücreti payı"
          value={formatRate(metrics.artistFeeRatio)}
          hint={overview.summary.artistFee === null ? "Sanatçı ücreti girilmedi" : formatSignedMoney(overview.summary.artistFee, currency)}
        />
        <Tile
          label="Kişi sayısı"
          value={`${headcount.attended} gelen`}
          hint={`${headcount.expected} beklenen (${headcount.sellableSeats} bilet + ${headcount.casinoCapacity} Casino)`}
        />
      </dl>
    </section>
  );
}

type Line = { key: string; label: string; detail?: string; estimated: string; actual: string | null; kind: "income" | "expense" };

function StatementRow({ line, currency }: { line: Line; currency: string }) {
  const difference = line.actual === null ? null : subMoney(line.actual, line.estimated);
  const negative = difference !== null && isNegativeAmount(difference);
  // Gelirde artı, giderde eksi iyi yöndedir.
  const good = line.kind === "income" ? !negative : negative;
  return (
    <tr className="border-b border-border/50">
      <th scope="row" className="py-2 pr-3 text-left font-normal">
        <span className="break-words">{line.label}</span>
        {line.detail ? <span className="block text-xs text-muted-foreground tabular-nums">{line.detail}</span> : null}
      </th>
      <td className="py-2 pl-3 text-right whitespace-nowrap tabular-nums">{formatSignedMoney(line.estimated, currency)}</td>
      <td className="py-2 pl-3 text-right whitespace-nowrap tabular-nums">{moneyOrDash(line.actual, currency)}</td>
      <td className={cn("py-2 pl-3 text-right whitespace-nowrap tabular-nums", difference === null || difference === "0.00" ? "text-muted-foreground" : good ? POSITIVE : NEGATIVE)}>
        {difference === null ? "—" : difference === "0.00" ? "0" : `${negative ? "" : "+"}${formatSignedMoney(difference, currency)}`}
      </td>
    </tr>
  );
}

function TotalRow({ label, estimated, actual, currency, strong }: { label: string; estimated: string; actual: string; currency: string; strong?: boolean }) {
  return (
    <tr className={cn("border-b border-border", strong && "bg-muted/40")}>
      <th scope="row" className={cn("py-2.5 pr-3 text-left", strong ? "text-base font-semibold" : "font-semibold")}>
        {label}
      </th>
      <td className={cn("py-2.5 pl-3 text-right font-semibold whitespace-nowrap tabular-nums", isNegativeAmount(estimated) && NEGATIVE)}>
        {formatSignedMoney(estimated, currency)}
      </td>
      <td className={cn("py-2.5 pl-3 text-right font-semibold whitespace-nowrap tabular-nums", isNegativeAmount(actual) && NEGATIVE)}>
        {formatSignedMoney(actual, currency)}
      </td>
      <td />
    </tr>
  );
}

const GroupRow = ({ label }: { label: string }) => (
  <tr>
    <th scope="colgroup" colSpan={4} className="pt-4 pb-1 text-left text-xs font-semibold tracking-wide text-muted-foreground uppercase">
      {label}
    </th>
  </tr>
);

/** Gelir–gider tablosu: bilet (kategori bazında), diğer gelir, Casino iç transferi, kategori bazında gider, net. */
export function ProfitLossStatement({ overview }: { overview: FinanceOverview }) {
  const { revenue, summary, metrics, currency } = overview;
  const incomeLines: Line[] = SALE_CATEGORIES.filter(
    (category) => revenue.byCategory[category].seats > 0 || revenue.byCategory[category].sold > 0,
  ).map((category) => {
    const line = revenue.byCategory[category];
    return {
      key: `ticket-${category}`,
      label: `Bilet · ${SALE_CATEGORY_LABELS[category]}`,
      detail: `${line.sold} / ${line.seats} sandalye${line.price === null ? " · fiyat yok" : ` · ${formatSignedMoney(line.price, currency)}${line.priceKind === "recommended" ? " (önerilen)" : ""}`}`,
      estimated: line.projected,
      actual: line.actual,
      kind: "income",
    };
  });
  incomeLines.push({
    key: "other",
    label: "Diğer gelirler",
    detail: "Sponsorluk ve diğer gelir kalemleri",
    estimated: summary.estimatedOtherIncome,
    actual: summary.actualOtherIncome,
    kind: "income",
  });
  if (revenue.casinoShare !== "0.00") {
    incomeLines.push({
      key: "casino",
      label: "Casino iç transferi",
      detail: `${overview.headcount.casinoCapacity} koltuk × ${formatSignedMoney(summary.casinoTransferPrice, currency)}`,
      estimated: revenue.casinoShare,
      actual: revenue.casinoShare,
      kind: "income",
    });
  }
  const expenseLines: Line[] = metrics.expenseByCategory.map((line) => ({
    key: line.category,
    label: FINANCE_CATEGORY_LABELS[line.category],
    ...(line.share === null ? {} : { detail: `Tahmini giderin ${formatRate(line.share)}` }),
    estimated: line.estimated,
    actual: line.variance === null ? null : line.actual,
    kind: "expense",
  }));

  return (
    <section
      role="region"
      aria-labelledby="finance-statement-heading"
      className="min-w-0 space-y-3 rounded-xl border border-border bg-card p-4 text-card-foreground"
    >
      <div>
        <h2 id="finance-statement-heading" className="text-lg font-semibold">
          Gelir – gider tablosu
        </h2>
        <p className="mt-1 text-sm text-muted-foreground">
          Öngörü, tüm sandalyelerin satılacağı varsayımıyladır; gerçekleşen, kesilen biletlerden ve girilen tutarlardan gelir.
        </p>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[34rem] text-sm">
          <thead>
            <tr className="border-b border-border text-xs text-muted-foreground">
              <th scope="col" className="py-2 pr-3 text-left font-medium">
                Kalem
              </th>
              <th scope="col" className="py-2 pl-3 text-right font-medium">
                Tahmini
              </th>
              <th scope="col" className="py-2 pl-3 text-right font-medium">
                Gerçekleşen
              </th>
              <th scope="col" className="py-2 pl-3 text-right font-medium">
                Fark
              </th>
            </tr>
          </thead>
          <tbody>
            <GroupRow label="Gelirler" />
            {incomeLines.map((line) => (
              <StatementRow key={line.key} line={line} currency={currency} />
            ))}
            <TotalRow label="Toplam gelir" estimated={revenue.estimatedIncome} actual={revenue.actualIncome} currency={currency} />
            <GroupRow label="Giderler" />
            {expenseLines.length === 0 ? (
              <tr className="border-b border-border/50">
                <td colSpan={4} className="py-2 text-muted-foreground">
                  Gider kalemi girilmedi.
                </td>
              </tr>
            ) : (
              expenseLines.map((line) => <StatementRow key={line.key} line={line} currency={currency} />)
            )}
            <TotalRow label="Toplam gider" estimated={revenue.estimatedExpense} actual={revenue.actualExpense} currency={currency} />
            <TotalRow label="Net sonuç" estimated={revenue.estimatedNet} actual={revenue.actualNet} currency={currency} strong />
            <tr>
              <th scope="row" className="py-2 pr-3 text-left font-normal text-muted-foreground">
                Hedef kâr
              </th>
              <td className="py-2 pl-3 text-right whitespace-nowrap text-muted-foreground tabular-nums" colSpan={2}>
                {formatSignedMoney(summary.targetProfit, currency)}
              </td>
              <td className="py-2 pl-3 text-right whitespace-nowrap text-muted-foreground tabular-nums">
                {metrics.targetAttainment === null
                  ? ""
                  : isNegativeAmount(revenue.actualNet)
                    ? "Şu an zararda"
                    : `${formatRate(metrics.targetAttainment)} gerçekleşti`}
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </section>
  );
}

function Fact({ label, value, tone }: { label: string; value: string; tone?: "bad" | undefined }) {
  return (
    <div className="flex items-baseline justify-between gap-3 border-b border-border/50 py-2 last:border-b-0">
      <dt className="min-w-0 text-sm text-muted-foreground">{label}</dt>
      <dd className={cn("shrink-0 text-sm font-medium tabular-nums", tone === "bad" && NEGATIVE)}>{value}</dd>
    </div>
  );
}

/** Casino misafirleri ve ödeme durumu; ikisi de salt okunur, kaynak modüllerden beslenir. */
export function CasinoAndPayables({ overview }: { overview: FinanceOverview }) {
  const { metrics, summary, currency } = overview;
  const { casino, payables, fnbSourced } = metrics;
  const transfer = summary.casinoCostMode === "transfer";
  return (
    <div className="grid min-w-0 gap-6 lg:grid-cols-2">
      <section
        role="region"
        aria-labelledby="finance-casino-heading"
        className="min-w-0 space-y-2 rounded-xl border border-border bg-card p-4 text-card-foreground"
      >
        <h2 id="finance-casino-heading" className="text-lg font-semibold">
          Casino misafirleri
        </h2>
        <p className="text-sm text-muted-foreground">
          {casino.capacity === 0
            ? "Bu etkinlikte Casino'ya masa ayrılmadı."
            : transfer
              ? "Casino, ayrılan her koltuk için Entertainment'a iç transfer bedeli öder; tutar gelir tablosuna gelir olarak yansır."
              : "Casino koltukları bedelsizdir: gelir yazılmaz, maliyetleri bilet gelirinden karşılanır. Bedel almak için aşağıdan Casino payını değiştirin."}
        </p>
        <dl>
          <Fact label="Casino payı" value={CASINO_COST_MODE_LABELS[summary.casinoCostMode]} />
          <Fact label="Ayrılan kapasite" value={`${casino.capacity} koltuk`} />
          <Fact label="Rezerve edilen" value={`${casino.reserved} kişi${casino.fillRate === null ? "" : ` · ${formatRate(casino.fillRate)}`}`} />
          <Fact label="Karşılanan" value={`${casino.arrived} kişi`} />
          <Fact label="İç transfer geliri" value={formatSignedMoney(casino.transferIncome, currency)} />
          <Fact
            label={transfer ? "Koltukların bilet değeri" : "Vazgeçilen bilet geliri"}
            value={moneyOrDash(casino.seatValue, currency)}
          />
        </dl>
      </section>

      <section
        role="region"
        aria-labelledby="finance-payables-heading"
        className="min-w-0 space-y-2 rounded-xl border border-border bg-card p-4 text-card-foreground"
      >
        <h2 id="finance-payables-heading" className="text-lg font-semibold">
          Ödemeler
        </h2>
        <p className="text-sm text-muted-foreground">
          Gider kalemlerinin ödeme durumu. Gerçekleşen tutar girildiyse o, girilmediyse tahmini tutar sayılır.
        </p>
        <dl>
          <Fact label="Toplam yükümlülük" value={formatSignedMoney(payables.total, currency)} />
          <Fact label="Ödenen" value={formatSignedMoney(payables.paid, currency)} />
          <Fact label={`Ödenecek (${payables.unpaidCount} kalem)`} value={formatSignedMoney(payables.unpaid, currency)} />
          <Fact
            label={`Vadesi geçen (${payables.overdueCount} kalem)`}
            value={formatSignedMoney(payables.overdue, currency)}
            tone={payables.overdueCount > 0 ? "bad" : undefined}
          />
          <Fact
            label={`F&B'nin girdiği giderler (${fnbSourced.count} kalem)`}
            value={formatSignedMoney(fnbSourced.estimated, currency)}
          />
        </dl>
      </section>
    </div>
  );
}
