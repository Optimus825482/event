import Link from "next/link";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { NetAmount } from "@/features/archive/components/net-amount";
import { formatRate } from "@/features/archive/format";
import { cn } from "@/lib/utils";
import type { BuiltReport, BuiltRow, CellKind, CellValue } from "../templates";

const EMPTY = "—";
const LINK =
  "font-medium text-blue-700 underline-offset-2 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-500 dark:text-blue-300";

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

  const renderRow = (row: BuiltRow, total: boolean) => (
    <TableRow
      key={`${total ? "t" : "r"}-${row.key}`}
      className={cn(total && "border-t-2 border-border bg-muted/40 font-semibold")}
    >
      {row.cells.map((value, index) => {
        const kind = report.kinds[index] ?? "text";
        const header = report.headers[index];
        if (index === 0) {
          return (
            <TableCell key={header} className="sticky left-0 z-10 min-w-44 whitespace-normal bg-card text-foreground">
              {row.eventId ? (
                <Link href={`/archive/${row.eventId}`} className={LINK}>
                  {cellText(kind, value)}
                </Link>
              ) : (
                <span className="font-medium">{cellText(kind, value)}</span>
              )}
            </TableCell>
          );
        }
        if (kind === "money" && value !== null) {
          return (
            <TableCell key={header} className="text-right">
              <NetAmount amount={value as string} currency={String(row.cells[currencyIndex] ?? "")} />
            </TableCell>
          );
        }
        return (
          <TableCell
            key={header}
            className={cn("whitespace-nowrap text-foreground", kind !== "text" && "text-right tabular-nums")}
          >
            {kind === "text" && value === null ? "" : cellText(kind, value)}
          </TableCell>
        );
      })}
    </TableRow>
  );

  return (
    <Table className="min-w-[56rem]">
      <caption className="sr-only">{report.template.title}</caption>
      <TableHeader>
        <TableRow>
          {report.headers.map((header, index) => (
            <TableHead
              key={header}
              scope="col"
              className={cn(index === 0 && "sticky left-0 z-10 bg-card", report.kinds[index] !== "text" && "text-right")}
            >
              {header}
            </TableHead>
          ))}
        </TableRow>
      </TableHeader>
      <TableBody>
        {report.rows.map((row) => renderRow(row, false))}
        {report.totals.map((row) => renderRow(row, true))}
      </TableBody>
    </Table>
  );
}
