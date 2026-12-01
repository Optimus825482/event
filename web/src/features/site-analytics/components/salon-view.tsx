import { cn } from "@/lib/utils";
import type { ReportEventOption } from "../funnel";
import type { TableHeatReport } from "../tables";
import { exportHref, type InsightsState } from "../view-params";
import {
  EmptyNote,
  eventDateFormat,
  ExportLink,
  firstColClass,
  formatDuration,
  lastColClass,
  numberFormat,
  Panel,
  PERIOD_LABELS,
  PickerForm,
  rowClass,
  TableScroll,
  tdClass,
  thClass,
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
          description="Bu olaylar kaydedildikten sonra plan yeniden üretilmiş; masa ne kimliğiyle ne etiketiyle güncel planda bulunabildi."
        >
          <TableScroll label="Eşleşmeyen masa etiketleri">
            <table className="w-full min-w-[34rem] border-collapse text-sm">
              <caption className="sr-only">Güncel planda bulunmayan masa etiketleri ve ilgi sayıları</caption>
              <thead>
                <tr className="border-b border-slate-700">
                  <th scope="col" className={cn(thClass, firstColClass)}>
                    Eski etiket
                  </th>
                  <th scope="col" className={thClass}>
                    İnceleme
                  </th>
                  <th scope="col" className={thClass}>
                    Tekil inceleyen
                  </th>
                  <th scope="col" className={thClass}>
                    Ort. süre
                  </th>
                  <th scope="col" className={thClass}>
                    Seçim
                  </th>
                  <th scope="col" className={cn(thClass, lastColClass)}>
                    Çıkarma
                  </th>
                </tr>
              </thead>
              <tbody>
                {report.unmatched.map((row) => (
                  <tr key={row.label} className={rowClass}>
                    <th scope="row" className={cn("py-2.5 pr-3 font-normal text-slate-100", firstColClass)}>
                      {row.label}
                    </th>
                    <td className={tdClass}>{numberFormat.format(row.views)}</td>
                    <td className={tdClass}>{numberFormat.format(row.uniqueViewers)}</td>
                    <td className={tdClass}>{formatDuration(row.avgEngagedMs)}</td>
                    <td className={tdClass}>{numberFormat.format(row.selects)}</td>
                    <td className={cn(tdClass, lastColClass)}>{numberFormat.format(row.deselects)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </TableScroll>
        </Panel>
      )}
    </div>
  );
}
