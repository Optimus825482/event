import { SectionHeading } from "@/components/layout/section-heading";
import { SimpleDataTable } from "@/components/ui/data-table";
import { ENTITY_ICONS } from "@/components/ui/icons";
import { ArchiveTable } from "@/features/archive/components/archive-table";
import { NetAmount } from "@/features/archive/components/net-amount";
import { DEMO_NOTICE, formatMoney, formatRate } from "@/features/archive/format";
import type { PeriodReport } from "../service";

/** Dönem raporu: etkinlik satırları ve para birimi başına toplamlar. Sunucu bileşeni. */
export function PeriodTable({ report }: { report: PeriodReport }) {
  if (report.rows.length === 0) {
    return <p className="text-sm text-muted-foreground">Bu dönemde arşivlenmiş etkinlik yok.</p>;
  }
  const hasDemo = report.totals.some((t) => t.demoTicketsSold > 0);
  return (
    <div className="space-y-6">
      <ArchiveTable items={report.rows} caption="Dönem raporu" />
      <section aria-labelledby="period-totals" className="space-y-3">
        <SectionHeading id="period-totals" title="Para birimi başına toplamlar" icon={<ENTITY_ICONS.revenue />} />
        <SimpleDataTable
          label="Para birimi başına toplamlar"
          minWidth={720}
          rows={report.totals}
          rowKey="currency"
          columns={[
            { key: "currency", header: "Para birimi", cell: (t) => t.currency },
            { key: "eventCount", header: "Etkinlik", numeric: true, cell: (t) => t.eventCount },
            { key: "ticketsSold", header: "Satılan bilet", numeric: true, cell: (t) => t.ticketsSold },
            {
              key: "ticketRevenue",
              header: "Bilet geliri",
              numeric: true,
              cellClassName: "whitespace-nowrap",
              cell: (t) => formatMoney(t.ticketRevenue, t.currency),
            },
            {
              key: "netActual",
              header: "Net (gerçekleşen)",
              numeric: true,
              cell: (t) => <NetAmount amount={t.netActual} currency={t.currency} />,
            },
            { key: "occupancy", header: "Doluluk", numeric: true, cell: (t) => formatRate(t.rates.occupancy) },
            { key: "attendance", header: "Katılım", numeric: true, cell: (t) => formatRate(t.rates.attendance) },
            { key: "noShow", header: "No-show", numeric: true, cell: (t) => formatRate(t.rates.noShow) },
          ]}
        />
        {hasDemo ? (
          <div className="rounded-lg border border-amber-700 p-3 text-sm text-amber-900 dark:border-amber-400 dark:text-amber-200">
            <p className="font-medium">{DEMO_NOTICE}</p>
            <ul className="mt-1 space-y-0.5">
              {report.totals
                .filter((t) => t.demoTicketsSold > 0)
                .map((t) => (
                  <li key={t.currency}>
                    Demo satış ({t.currency}): {t.demoTicketsSold} bilet, {formatMoney(t.demoTicketRevenue, t.currency)}
                  </li>
                ))}
            </ul>
          </div>
        ) : null}
      </section>
    </div>
  );
}
