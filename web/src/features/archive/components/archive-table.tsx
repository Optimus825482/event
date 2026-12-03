import Link from "next/link";
import type { ReactNode } from "react";
import { ActionButton } from "@/components/ui/actions";
import {
  DATA_TABLE_CELL_LINK,
  DataTable,
  DataTableBody,
  DataTableCell,
  DataTableHead,
  DataTableHeader,
  DataTableRow,
  DataTableToolbar,
} from "@/components/ui/data-table";
import { ENTITY_ICONS } from "@/components/ui/icons";
import { formatDate } from "@/lib/utils";
import type { ArchiveListRow } from "../read";
import { formatMoney, formatRate } from "../format";
import { DemoBadge } from "./demo-badge";
import { NetAmount } from "./net-amount";

type Props = {
  items: ArchiveListRow[];
  caption: string;
  showArtist?: boolean;
  /** Verilirse her satıra o departmanın antetli organizasyon raporu (PDF) indirme bağlantısı eklenir. */
  pdfDepartment?: "entertainment" | "fnb" | "casino";
  /** Araç çubuğu başlığı; verilmezse `caption` kullanılır. */
  title?: string;
  /** Araç çubuğunun sağındaki arama/eylem alanı. */
  toolbarActions?: ReactNode;
  /** Tablonun altı (sayfalama vb.). */
  footer?: ReactNode;
};

/** Arşiv satırları (liste, dönem raporu ve sanatçı geçmişi ortak tablosu). Sunucu bileşeni. */
export function ArchiveTable({ items, caption, showArtist = true, pdfDepartment, title, toolbarActions, footer }: Props) {
  return (
    <DataTable
      label={caption}
      toolbar={
        <DataTableToolbar title={title ?? caption} icon={<ENTITY_ICONS.archive />} count={items.length}>
          {toolbarActions}
        </DataTableToolbar>
      }
      footer={footer}
      minWidth="60rem"
      stickyFirst
    >
      <DataTableHeader>
        <DataTableRow>
          <DataTableHead>Etkinlik</DataTableHead>
          <DataTableHead>Tarih</DataTableHead>
          {showArtist ? <DataTableHead>Sanatçı</DataTableHead> : null}
          <DataTableHead numeric>Satılan bilet</DataTableHead>
          <DataTableHead numeric>Bilet geliri</DataTableHead>
          <DataTableHead numeric>Net (gerçekleşen)</DataTableHead>
          <DataTableHead numeric>Doluluk</DataTableHead>
          <DataTableHead numeric>Katılım</DataTableHead>
          <DataTableHead numeric>No-show</DataTableHead>
          {pdfDepartment ? <DataTableHead numeric>Rapor</DataTableHead> : null}
        </DataTableRow>
      </DataTableHeader>
      <DataTableBody>
        {items.map((row) => (
          <DataTableRow key={row.eventId}>
            <DataTableCell primary className="min-w-48 whitespace-normal">
              <div className="flex flex-col items-start gap-1">
                <Link href={`/archive/${row.eventId}`} className={DATA_TABLE_CELL_LINK}>
                  {row.eventName}
                </Link>
                {row.hasDemo ? <DemoBadge count={row.demoTicketsSold} /> : null}
              </div>
            </DataTableCell>
            <DataTableCell className="whitespace-nowrap">{formatDate(row.startsAt, "datetime")}</DataTableCell>
            {showArtist ? <DataTableCell>{row.artistName ?? "—"}</DataTableCell> : null}
            <DataTableCell numeric>{row.ticketsSold}</DataTableCell>
            <DataTableCell numeric className="whitespace-nowrap">
              {formatMoney(row.ticketRevenue, row.currency)}
            </DataTableCell>
            <DataTableCell numeric>
              <NetAmount amount={row.netActual} currency={row.currency} />
            </DataTableCell>
            <DataTableCell numeric>{formatRate(row.rates.occupancy)}</DataTableCell>
            <DataTableCell numeric>{formatRate(row.rates.attendance)}</DataTableCell>
            <DataTableCell numeric>{formatRate(row.rates.noShow)}</DataTableCell>
            {pdfDepartment ? (
              <DataTableCell numeric className="relative z-[2]">
                <ActionButton action="download" size="sm" asChild label="PDF">
                  <a
                    href={`/api/reports/organization/${row.eventId}/pdf?departman=${pdfDepartment}`}
                    aria-label={`${row.eventName} raporunu PDF indir`}
                  />
                </ActionButton>
              </DataTableCell>
            ) : null}
          </DataTableRow>
        ))}
      </DataTableBody>
    </DataTable>
  );
}
