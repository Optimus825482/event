import { cn } from "@/lib/utils";
import type { TrafficQuality, TrafficRow } from "../traffic";
import {
  DEVICE_LABELS,
  EmptyNote,
  firstColClass,
  formatPercent,
  lastColClass,
  numberFormat,
  Panel,
  rowClass,
  TableScroll,
  tdClass,
  thClass,
} from "./report-ui";

type Row = TrafficRow<unknown> & { label: string };

function QualityTable({
  id,
  title,
  description,
  firstColumn,
  rows,
  emptyText,
}: {
  id: string;
  title: string;
  description: string;
  firstColumn: string;
  rows: readonly Row[];
  emptyText: string;
}) {
  return (
    <Panel id={id} title={title} description={description}>
      {rows.length === 0 ? (
        <EmptyNote>{emptyText}</EmptyNote>
      ) : (
        <TableScroll label={`${title} tablosu`}>
          <table className="w-full min-w-[30rem] border-collapse text-sm">
            <caption className="sr-only">{title}: ziyaretçi, oturum, etkileşim oranı, satın alan ziyaretçi ve dönüşüm</caption>
            <thead>
              <tr className="border-b border-slate-700">
                <th scope="col" className={cn(thClass, firstColClass)}>
                  {firstColumn}
                </th>
                <th scope="col" className={thClass}>
                  Ziyaretçi
                </th>
                <th scope="col" className={thClass}>
                  Oturum
                </th>
                <th scope="col" className={thClass}>
                  Etkileşim
                </th>
                <th scope="col" className={thClass}>
                  Satın alan
                </th>
                <th scope="col" className={cn(thClass, lastColClass)}>
                  Dönüşüm
                </th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.label} className={rowClass}>
                  <th
                    scope="row"
                    className={cn("max-w-56 truncate py-2.5 pr-3 font-normal text-slate-100", firstColClass)}
                    title={row.label}
                  >
                    {row.label}
                  </th>
                  <td className={tdClass}>{numberFormat.format(row.visitors)}</td>
                  <td className={tdClass}>{numberFormat.format(row.sessions)}</td>
                  <td className={tdClass}>{formatPercent(row.engagedRate)}</td>
                  <td className={tdClass}>{numberFormat.format(row.purchasers)}</td>
                  <td className={cn(tdClass, lastColClass, "font-medium", row.conversionRate ? "text-emerald-300" : "text-slate-400")}>
                    {formatPercent(row.conversionRate)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </TableScroll>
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
        firstColumn="Kaynak"
        emptyText="Bu dönemde geliş kaynağı verisi yok."
        rows={traffic.referrers.map((row) => ({ ...row, label: row.key ?? "Doğrudan" }))}
      />
      <QualityTable
        id="device-quality-heading"
        title="Cihazlar"
        description={note}
        firstColumn="Cihaz"
        emptyText="Bu dönemde cihaz verisi yok."
        rows={traffic.devices.map((row) => ({ ...row, label: DEVICE_LABELS[row.key] }))}
      />
    </div>
  );
}
