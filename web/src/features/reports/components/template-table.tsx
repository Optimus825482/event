import Link from "next/link";
import {
  DATA_TABLE_CELL_LINK,
  DataTable,
  DataTableBody,
  DataTableCell,
  DataTableFooter,
  DataTableHead,
  DataTableHeader,
  DataTableRow,
  DataTableToolbar,
  DataTableTotalRow,
} from "@/components/ui/data-table";
import { ENTITY_ICONS } from "@/components/ui/icons";
import { NetAmount } from "@/features/archive/components/net-amount";
import { formatRate } from "@/features/archive/format";
import type { BuiltReport, BuiltRow, CellKind, CellValue } from "../templates";

const EMPTY = "—";

function cellText(kind: CellKind, value: CellValue): string {
  if (value === null || value === "") return EMPTY;
  if (kind === "percent") return formatRate(value as number);
  if (kind === "decimal") return String(value).replace(".", ",");
  if (kind === "int") return (value as number).toLocaleString("tr-TR");
  return String(value);
}

/** Hazır rapor formatı tablosu: etkinlik/grup satırları ve para birimi başına toplam. Sunucu bileşeni. */
export function TemplateTable({ report }: { report: BuiltReport }) {
  if (report.rows.length === 0) {
    return <p className="text-sm text-muted-foreground">Bu dönemde arşivlenmiş etkinlik yok.</p>;
  }
  // Etiket sütunlarının sonuncusu her zaman para birimidir; para hücreleri o satırın birimiyle biçimlenir.
  const currencyIndex = report.kinds.lastIndexOf("text");

  const renderRow = (row: BuiltRow, total: boolean) => {
    const Row = total ? DataTableTotalRow : DataTableRow;
    return (
    <Row key={`${total ? "t" : "r"}-${row.key}`}>
      {row.cells.map((value, index) => {
        const kind = report.kinds[index] ?? "text";
        const header = report.headers[index];
        if (index === 0) {
          return (
            <DataTableCell key={header} primary className="min-w-44 whitespace-normal">
              {row.eventId ? (
                <Link href={`/archive/${row.eventId}`} className={DATA_TABLE_CELL_LINK}>
                  {cellText(kind, value)}
                </Link>
              ) : (
                <span>{cellText(kind, value)}</span>
              )}
            </DataTableCell>
          );
        }
        if (kind === "money" && value !== null) {
          return (
            <DataTableCell key={header} numeric>
              <NetAmount amount={value as string} currency={String(row.cells[currencyIndex] ?? "")} />
            </DataTableCell>
          );
        }
        return (
          <DataTableCell key={header} numeric={kind !== "text"} className="whitespace-nowrap">
            {kind === "text" && value === null ? "" : cellText(kind, value)}
          </DataTableCell>
        );
      })}
    </Row>
    );
  };

  return (
    <DataTable
      label={report.template.title}
      toolbar={<DataTableToolbar title={report.template.title} icon={<ENTITY_ICONS.report />} count={report.rows.length} />}
      minWidth="56rem"
      stickyFirst
    >
      <DataTableHeader>
        <DataTableRow>
          {report.headers.map((header, index) => (
            <DataTableHead key={header} numeric={report.kinds[index] !== "text"}>
              {header}
            </DataTableHead>
          ))}
        </DataTableRow>
      </DataTableHeader>
      <DataTableBody>{report.rows.map((row) => renderRow(row, false))}</DataTableBody>
      {report.totals.length > 0 ? (
        <DataTableFooter>{report.totals.map((row) => renderRow(row, true))}</DataTableFooter>
      ) : null}
    </DataTable>
  );
}
