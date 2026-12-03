import Link from "next/link";
import type { ReactNode } from "react";
import { DATA_TABLE_CELL_LINK, DataTable, DataTableBody, DataTableCell, DataTableHead, DataTableHeader, DataTableRow, DataTableToolbar } from "@/components/ui/data-table";
import { ENTITY_ICONS } from "@/components/ui/icons";
import { formatMoney, formatRate } from "@/features/archive/format";
import { formatDate } from "@/lib/utils";
import type { ArtistComparisonRow } from "../comparison";

/** Sanatçı karşılaştırması; birden çok para biriminde her biri ayrı satırdadır. Sunucu bileşeni. */
export function ArtistTable({ rows, toolbarActions }: { rows: ArtistComparisonRow[]; toolbarActions?: ReactNode }) {
  return (
    <DataTable
      label="Sanatçı karşılaştırması"
      toolbar={
        <DataTableToolbar title="Sanatçı karşılaştırması" icon={<ENTITY_ICONS.artist />} count={rows.length}>
          {toolbarActions}
        </DataTableToolbar>
      }
      minWidth={760}
      stickyFirst
    >
      <DataTableHeader>
        <DataTableRow>
          <DataTableHead>Sanatçı</DataTableHead>
          <DataTableHead>Tür</DataTableHead>
          <DataTableHead numeric>Etkinlik sayısı</DataTableHead>
          <DataTableHead>Son etkinlik</DataTableHead>
          <DataTableHead numeric>Satılan bilet</DataTableHead>
          <DataTableHead numeric>Bilet geliri</DataTableHead>
          <DataTableHead numeric>Katılım</DataTableHead>
        </DataTableRow>
      </DataTableHeader>
      <DataTableBody>
        {rows.flatMap((row) => {
          const lines = row.totals.length > 0 ? row.totals : [null];
          return lines.map((t, i) => (
            <DataTableRow key={`${row.artist.id}-${t?.currency ?? "none"}`}>
              <DataTableCell primary>
                <Link href={`/artists/${row.artist.id}`} className={DATA_TABLE_CELL_LINK}>
                  {row.artist.name}
                </Link>
                {!row.artist.isActive && i === 0 ? (
                  <span className="ml-2 text-xs font-normal text-muted-foreground">
                    (<span className="sr-only">sanatçı </span>pasif)
                  </span>
                ) : null}
              </DataTableCell>
              <DataTableCell>{row.artist.genre ?? "—"}</DataTableCell>
              <DataTableCell numeric>{t ? t.eventCount : row.eventCount}</DataTableCell>
              <DataTableCell className="whitespace-nowrap">
                {row.lastEventAt ? formatDate(row.lastEventAt, "short") : "—"}
              </DataTableCell>
              <DataTableCell numeric>{t ? t.ticketsSold : "—"}</DataTableCell>
              <DataTableCell numeric className="whitespace-nowrap">
                {t ? formatMoney(t.ticketRevenue, t.currency) : "—"}
              </DataTableCell>
              <DataTableCell numeric>{t ? formatRate(t.rates.attendance) : "—"}</DataTableCell>
            </DataTableRow>
          ));
        })}
      </DataTableBody>
    </DataTable>
  );
}
