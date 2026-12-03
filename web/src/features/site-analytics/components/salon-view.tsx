import {
  DataTable,
  DataTableBody,
  DataTableCell,
  DataTableHead,
  DataTableHeader,
  DataTableRow,
} from "@/components/ui/data-table";
import { ENTITY_ICONS, STATUS_ICONS } from "@/components/ui/icons";
import type { ReportEventOption } from "../funnel";
import type { TableHeatReport } from "../tables";
import { exportHref, type InsightsState } from "../view-params";
import {
  EmptyNote,
  eventDateFormat,
  ExportLink,
  formatDuration,
  numberFormat,
  Panel,
  PERIOD_LABELS,
  PickerForm,
} from "./report-ui";
import { TableHeatmap } from "./table-heatmap";

/** "Salon ısı haritası" sekmesi: etkinlik seçimi, plan üzerinde ısı haritası, masa raporu ve eşleşmeyen etiketler. */
export function SalonTab({
  state,
  options,
  report,
}: {
  state: InsightsState;
  options: readonly ReportEventOption[];
  /** Etkinlik seçilmediyse ya da bulunamadıysa `null`. */
  report: TableHeatReport | null;
}) {
  const pickerOptions = options.map((option) => ({
    value: option.eventId,
    label: `${option.name} · ${eventDateFormat.format(new Date(option.startsAt))}`,
  }));
  return (
    <div className="space-y-6">
      <Panel
        id="salon-heatmap-heading"
        title="Salon ısı haritası"
        icon={<ENTITY_ICONS.table />}
        description={`Masalar, seçili dönemdeki (${PERIOD_LABELS[state.days].toLocaleLowerCase("tr")}) ziyaretçi ilgisine göre renklendirilir; satış durumu günceldir.`}
        aside={report && report.tables.length > 0 ? <ExportLink href={exportHref(state, "masalar")} /> : undefined}
      >
        <div className="max-w-xl">
          <PickerForm
            state={state}
            name="etkinlik"
            label="Etkinlik"
            options={pickerOptions}
            value={report?.event.eventId ?? null}
            placeholder="Etkinlik seçin"
          />
        </div>
        <div className="mt-5">
          {!report ? (
            <EmptyNote>
              {state.eventId
                ? "Seçilen etkinlik bulunamadı. Listeden başka bir etkinlik seçin."
                : "Isı haritasını görmek için bir etkinlik seçin."}
            </EmptyNote>
          ) : report.tables.length === 0 ? (
            <EmptyNote>Bu etkinlik için henüz yerleşim planı yok.</EmptyNote>
          ) : (
            // Etkinlik değişince bileşen sıfırlanır: seçili masa ve kat önceki etkinlikten kalmaz.
            <TableHeatmap key={report.event.eventId} report={report} initialMetric={state.metric} />
          )}
        </div>
      </Panel>

      {report && report.unmatched.length > 0 && (
        <Panel
          id="unmatched-tables-heading"
          title="Güncel planda bulunmayan masalar"
          icon={<STATUS_ICONS.warning />}
          description="Bu olaylar kaydedildikten sonra plan yeniden üretilmiş; masa ne kimliğiyle ne etiketiyle güncel planda bulunabildi."
        >
          <DataTable label="Eşleşmeyen masa etiketleri" embedded minWidth="34rem" stickyFirst>
            <DataTableHeader>
              <DataTableRow>
                <DataTableHead>Eski etiket</DataTableHead>
                <DataTableHead numeric>İnceleme</DataTableHead>
                <DataTableHead numeric>Tekil inceleyen</DataTableHead>
                <DataTableHead numeric>Ort. süre</DataTableHead>
                <DataTableHead numeric>Seçim</DataTableHead>
                <DataTableHead numeric>Çıkarma</DataTableHead>
              </DataTableRow>
            </DataTableHeader>
            <DataTableBody>
              {report.unmatched.map((row) => (
                <DataTableRow key={row.label}>
                  <DataTableCell primary>{row.label}</DataTableCell>
                  <DataTableCell numeric>{numberFormat.format(row.views)}</DataTableCell>
                  <DataTableCell numeric>{numberFormat.format(row.uniqueViewers)}</DataTableCell>
                  <DataTableCell numeric>{formatDuration(row.avgEngagedMs)}</DataTableCell>
                  <DataTableCell numeric>{numberFormat.format(row.selects)}</DataTableCell>
                  <DataTableCell numeric>{numberFormat.format(row.deselects)}</DataTableCell>
                </DataTableRow>
              ))}
            </DataTableBody>
          </DataTable>
        </Panel>
      )}
    </div>
  );
}
