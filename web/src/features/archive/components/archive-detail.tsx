import type { ReactNode } from "react";
import { SectionHeading } from "@/components/layout/section-heading";
import {
  DataTable,
  DataTableBody,
  DataTableCell,
  DataTableHead,
  DataTableHeader,
  DataTableRow,
} from "@/components/ui/data-table";
import { ENTITY_ICONS, STATUS_ICONS } from "@/components/ui/icons";
import { SURFACE, SURFACE_PADDING } from "@/components/ui/surface";
import { cn } from "@/lib/utils";
import { DEMO_NOTICE, formatMoney, formatRate } from "../format";
import type { ArchiveSummary } from "../read";
import { DemoBadge } from "./demo-badge";
import { NetAmount } from "./net-amount";

function Section({
  id,
  title,
  icon,
  className,
  children,
}: {
  id: string;
  title: string;
  icon?: ReactNode;
  className?: string;
  children: ReactNode;
}) {
  return (
    <section aria-labelledby={id} className={cn(SURFACE, SURFACE_PADDING.md, "space-y-3", className)}>
      <SectionHeading id={id} title={title} icon={icon} />
      {children}
    </section>
  );
}

/** Bölüm paneli içindeki tablo: iç içe panel olmasın diye gölgesiz, zeminden koyu çukur. */

function Stats({ items }: { items: { label: string; value: ReactNode }[] }) {
  return (
    <dl className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
      {items.map((item) => (
        <div key={item.label} className="space-y-0.5">
          <dt className="text-sm text-muted-foreground">{item.label}</dt>
          <dd className="font-medium tabular-nums text-foreground">{item.value}</dd>
        </div>
      ))}
    </dl>
  );
}

/** Arşiv ayrıntısı bölümleri (yalnızca anlık görüntü; sunucu bileşeni). */
export function ArchiveDetail({ archive: a }: { archive: ArchiveSummary }) {
  const { categories, financeItems, gates } = a.details;
  const cur = a.currency;
  return (
    <div className="space-y-6">
      <Section id="attendance" icon={<ENTITY_ICONS.guest />} title="Katılım ve oranlar">
        <Stats
          items={[
            { label: "Doluluk", value: formatRate(a.rates.occupancy) },
            { label: "Katılım", value: formatRate(a.rates.attendance) },
            { label: "No-show", value: formatRate(a.rates.noShow) },
            { label: "Girişi yapılan bilet", value: a.ticketsCheckedIn },
            { label: "Beklenen misafir", value: a.guestsExpected },
            { label: "Giriş yapan misafir", value: a.guestsCheckedIn },
            { label: "F&B personeli", value: a.fnbStaffCount },
          ]}
        />
      </Section>

      <Section id="tables" icon={<ENTITY_ICONS.table />} title="Masalar">
        <Stats
          items={[
            { label: "Masa sayısı", value: a.tableCount },
            { label: "Toplam kapasite", value: a.totalCapacity },
            { label: "Casino masası", value: a.casinoTableCount },
            { label: "Casino sandalyesi", value: a.casinoSeatCount },
            { label: "Online masa", value: a.onlineTableCount },
            { label: "Satılabilir sandalye", value: a.sellableSeatCount },
          ]}
        />
      </Section>

      <Section id="tickets" icon={<ENTITY_ICONS.ticket />} title="Bilet satışı (gerçek)">
        <Stats
          items={[
            { label: "Satılan bilet", value: a.ticketsSold },
            { label: "Bilet geliri", value: formatMoney(a.ticketRevenue, cur) },
          ]}
        />
      </Section>

      {a.hasDemo ? (
        <Section id="demo" icon={<STATUS_ICONS.warning />} title="Demo satış" className="border-amber-700 dark:border-amber-400">
          <p className="flex flex-wrap items-center gap-2 text-sm font-medium text-amber-900 dark:text-amber-200">
            <DemoBadge count={a.demoTicketsSold} />
            <span>{DEMO_NOTICE}</span>
          </p>
          <Stats
            items={[
              { label: "Demo bilet", value: a.demoTicketsSold },
              { label: "Demo gelir", value: formatMoney(a.demoTicketRevenue, cur) },
            ]}
          />
        </Section>
      ) : null}

      <Section id="reservations" icon={<ENTITY_ICONS.reservation />} title="Rezervasyonlar">
        <Stats
          items={[
            { label: "Rezervasyon", value: a.reservationCount },
            { label: "Giriş yapan", value: a.reservationsCheckedIn },
            { label: "Gelmeyen (no-show)", value: a.reservationsNoShow },
          ]}
        />
      </Section>

      <Section id="finance" icon={<ENTITY_ICONS.finance />} title="Finans">
        {a.artistFee !== null ? <Stats items={[{ label: "Sanatçı ücreti", value: formatMoney(a.artistFee, cur) }]} /> : null}
        {financeItems.length > 0 ? (
          <DataTable label="Finans kalemleri" embedded minWidth={560}>
            <DataTableHeader>
              <DataTableRow>
                <DataTableHead>Yön</DataTableHead>
                <DataTableHead>Kategori</DataTableHead>
                <DataTableHead>Kalem</DataTableHead>
                <DataTableHead numeric>Tahmini</DataTableHead>
                <DataTableHead numeric>Gerçekleşen</DataTableHead>
              </DataTableRow>
            </DataTableHeader>
            <DataTableBody>
              {financeItems.map((item, i) => (
                <DataTableRow key={`${item.direction}-${item.category}-${item.label}-${i}`}>
                  <DataTableCell>{item.direction === "expense" ? "Gider" : "Gelir"}</DataTableCell>
                  <DataTableCell>{item.category}</DataTableCell>
                  <DataTableCell primary>{item.label}</DataTableCell>
                  <DataTableCell numeric className="whitespace-nowrap">
                    {formatMoney(item.estimatedAmount, cur)}
                  </DataTableCell>
                  <DataTableCell numeric className="whitespace-nowrap">
                    {item.actualAmount === null ? "—" : formatMoney(item.actualAmount, cur)}
                  </DataTableCell>
                </DataTableRow>
              ))}
            </DataTableBody>
          </DataTable>
        ) : (
          <p className="text-sm text-muted-foreground">Finans kalemi yok.</p>
        )}
        <Stats
          items={[
            { label: "Tahmini gider", value: formatMoney(a.estimatedExpense, cur) },
            { label: "Gerçekleşen gider", value: formatMoney(a.actualExpense, cur) },
            { label: "Tahmini diğer gelir", value: formatMoney(a.estimatedOtherIncome, cur) },
            { label: "Gerçekleşen diğer gelir", value: formatMoney(a.actualOtherIncome, cur) },
            { label: "Casino payı", value: formatMoney(a.casinoShare, cur) },
            { label: "Net (gerçekleşen)", value: <NetAmount amount={a.netActual} currency={cur} /> },
          ]}
        />
      </Section>

      <Section id="categories" icon={<ENTITY_ICONS.price />} title="Kategoriler">
        {categories.length > 0 ? (
          <DataTable label="Bilet kategorileri" embedded minWidth={360}>
            <DataTableHeader>
              <DataTableRow>
                <DataTableHead>Kategori</DataTableHead>
                <DataTableHead numeric>Satılan</DataTableHead>
                <DataTableHead numeric>Gelir</DataTableHead>
              </DataTableRow>
            </DataTableHeader>
            <DataTableBody>
              {categories.map((c) => (
                <DataTableRow key={c.category}>
                  <DataTableCell primary>{c.label}</DataTableCell>
                  <DataTableCell numeric>{c.issued}</DataTableCell>
                  <DataTableCell numeric className="whitespace-nowrap">
                    {formatMoney(c.revenue, cur)}
                  </DataTableCell>
                </DataTableRow>
              ))}
            </DataTableBody>
          </DataTable>
        ) : (
          <p className="text-sm text-muted-foreground">Kategori verisi yok.</p>
        )}
      </Section>

      <Section id="gates" icon={<ENTITY_ICONS.checkIn />} title="Kapılar">
        {gates.length > 0 ? (
          <DataTable label="Kapı dağılımı" embedded minWidth={360}>
            <DataTableHeader>
              <DataTableRow>
                <DataTableHead>Kapı</DataTableHead>
                <DataTableHead numeric>Bilet</DataTableHead>
                <DataTableHead numeric>Rezervasyon</DataTableHead>
              </DataTableRow>
            </DataTableHeader>
            <DataTableBody>
              {gates.map((g) => (
                <DataTableRow key={g.gate ?? "none"}>
                  <DataTableCell primary>{g.gate === null ? "Kapı belirtilmedi" : `Kapı ${g.gate}`}</DataTableCell>
                  <DataTableCell numeric>{g.tickets}</DataTableCell>
                  <DataTableCell numeric>{g.reservations}</DataTableCell>
                </DataTableRow>
              ))}
            </DataTableBody>
          </DataTable>
        ) : (
          <p className="text-sm text-muted-foreground">Kapı verisi yok.</p>
        )}
      </Section>
    </div>
  );
}
