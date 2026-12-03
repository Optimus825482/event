import type { ReactNode } from "react";
import {
  DataTable,
  DataTableBody,
  DataTableCell,
  DataTableHead,
  DataTableHeader,
  DataTableRow,
} from "@/components/ui/data-table";
import { ENTITY_ICONS } from "@/components/ui/icons";
import { cn } from "@/lib/utils";
import type { TrafficQuality, TrafficRow } from "../traffic";
import { DEVICE_LABELS, EmptyNote, formatPercent, numberFormat, Panel } from "./report-ui";

type Row = TrafficRow<unknown> & { label: string };

function QualityTable({
  id,
  title,
  description,
  firstColumn,
  rows,
  emptyText,
  icon,
}: {
  id: string;
  title: string;
  description: string;
  firstColumn: string;
  rows: readonly Row[];
  emptyText: string;
  icon: ReactNode;
}) {
  return (
    <Panel id={id} title={title} description={description} icon={icon}>
      {rows.length === 0 ? (
        <EmptyNote>{emptyText}</EmptyNote>
      ) : (
        <DataTable label={`${title} tablosu`} embedded minWidth="30rem" stickyFirst>
          <DataTableHeader>
            <DataTableRow>
              <DataTableHead>{firstColumn}</DataTableHead>
              <DataTableHead numeric>Ziyaretçi</DataTableHead>
              <DataTableHead numeric>Oturum</DataTableHead>
              <DataTableHead numeric>Etkileşim</DataTableHead>
              <DataTableHead numeric>Satın alan</DataTableHead>
              <DataTableHead numeric>Dönüşüm</DataTableHead>
            </DataTableRow>
          </DataTableHeader>
          <DataTableBody>
            {rows.map((row) => (
              <DataTableRow key={row.label}>
                <DataTableCell primary className="max-w-56 truncate" title={row.label}>
                  {row.label}
                </DataTableCell>
                <DataTableCell numeric>{numberFormat.format(row.visitors)}</DataTableCell>
                <DataTableCell numeric>{numberFormat.format(row.sessions)}</DataTableCell>
                <DataTableCell numeric>{formatPercent(row.engagedRate)}</DataTableCell>
                <DataTableCell numeric>{numberFormat.format(row.purchasers)}</DataTableCell>
                <DataTableCell
                  numeric
                  className={cn("font-medium", row.conversionRate ? "text-emerald-400" : "text-muted-foreground")}
                >
                  {formatPercent(row.conversionRate)}
                </DataTableCell>
              </DataTableRow>
            ))}
          </DataTableBody>
        </DataTable>
      )}
    </Panel>
  );
}

/** "Trafik kalitesi" sekmesi: kaynak ve cihaz başına yalnız hacim değil, ilgi ve satın almaya dönüşüm. */
export function TrafficTab({ traffic }: { traffic: TrafficQuality }) {
  const note = "Etkileşim: en az bir etkileşimli sayfa görüntülemesi olan oturumların payı. Dönüşüm: satın alan ÷ ziyaretçi.";
  return (
    <div className="grid gap-6 xl:grid-cols-2">
      <QualityTable
        id="referrer-quality-heading"
        title="Geliş kaynakları"
        description={`En çok ziyaretçi getiren ilk 15 kaynak. ${note}`}
        icon={<ENTITY_ICONS.siteTraffic />}
        firstColumn="Kaynak"
        emptyText="Bu dönemde geliş kaynağı verisi yok."
        rows={traffic.referrers.map((row) => ({ ...row, label: row.key ?? "Doğrudan" }))}
      />
      <QualityTable
        id="device-quality-heading"
        title="Cihazlar"
        description={note}
        icon={<ENTITY_ICONS.dashboard />}
        firstColumn="Cihaz"
        emptyText="Bu dönemde cihaz verisi yok."
        rows={traffic.devices.map((row) => ({ ...row, label: DEVICE_LABELS[row.key] }))}
      />
    </div>
  );
}
