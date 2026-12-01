import Link from "next/link";
import type { SiteDevice } from "@/db/schema";
import { cn } from "@/lib/utils";
import type { PageRow, ZoneReport } from "../pages";
import { HEAT_COLORS, heatColor, heatLevel, HEAT_NEUTRAL, type HeatGrid } from "../report-math";
import { exportHref, insightsHref, type InsightsState } from "../view-params";
import {
  DEVICE_LABELS,
  EmptyNote,
  ExportLink,
  firstColClass,
  focusRing,
  formatDuration,
  formatPercent,
  formatScroll,
  lastColClass,
  linkClass,
  numberFormat,
  Panel,
  rowClass,
  TableScroll,
  tdClass,
  thClass,
} from "./report-ui";

const selectedRowClass = "bg-blue-500/10";

/** Sayfa raporu: normalize yol başına görüntüleme ve ilgi. Sayfa adına tıklamak bölge raporunu açar. */
export function PageTable({ pages, state }: { pages: readonly PageRow[]; state: InsightsState }) {
  return (
    <Panel
      id="page-report-heading"
      title="Sayfalar"
      description="Değişken kimlikler “:id” olarak birleştirilir. Bölge raporu için bir sayfa seçin. Çıkış payı: görüntülemelerin ne kadarında bu sayfa oturumun son sayfasıydı."
      aside={pages.length > 0 ? <ExportLink href={exportHref(state, "sayfalar")} /> : undefined}
    >
      {pages.length === 0 ? (
        <EmptyNote>Bu dönemde sayfa görüntüleme kaydı yok.</EmptyNote>
      ) : (
        <TableScroll label="Sayfa raporu tablosu">
          <table className="w-full min-w-[46rem] border-collapse text-sm">
            <caption className="sr-only">Sayfa başına görüntüleme, tekil ziyaretçi, ilgi süresi, kaydırma, etkileşim oranı ve çıkış payı</caption>
            <thead>
              <tr className="border-b border-slate-700">
                <th scope="col" className={cn(thClass, firstColClass)}>
                  Sayfa
                </th>
                <th scope="col" className={thClass}>
                  Görüntüleme
                </th>
                <th scope="col" className={thClass}>
                  Tekil ziyaretçi
                </th>
                <th scope="col" className={thClass}>
                  Ort. ilgi
                </th>
                <th scope="col" className={thClass}>
                  Ort. kaydırma
                </th>
                <th scope="col" className={thClass}>
                  Etkileşim
                </th>
                <th scope="col" className={cn(thClass, lastColClass)}>
                  Çıkış payı
                </th>
              </tr>
            </thead>
            <tbody>
              {pages.map((page) => {
                const selected = page.path === state.path;
                return (
                  <tr key={page.path} className={cn(rowClass, selected && selectedRowClass)}>
                    <th scope="row" className={cn("max-w-72 py-2.5 pr-3 font-normal", firstColClass)}>
                      <Link
                        href={insightsHref(state, { path: page.path, zone: null, device: null })}
                        aria-current={selected ? "true" : undefined}
                        title={page.path}
                        className={cn("block truncate font-mono text-[13px]", linkClass)}
                      >
                        {page.path}
                      </Link>
                    </th>
                    <td className={tdClass}>{numberFormat.format(page.views)}</td>
                    <td className={tdClass}>{numberFormat.format(page.visitors)}</td>
                    <td className={tdClass}>{formatDuration(page.avgEngagedMs)}</td>
                    <td className={tdClass}>{formatScroll(page.avgScrollPct)}</td>
                    <td className={tdClass}>{formatPercent(page.engagedRate)}</td>
                    <td className={cn(tdClass, lastColClass)}>{formatPercent(page.exitRate)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </TableScroll>
      )}
    </Panel>
  );
}

/** Seçili sayfanın bölge raporu: bölge adına tıklamak ısı haritasını açar. */
export function ZoneTable({ report, state }: { report: ZoneReport; state: InsightsState }) {
  return (
    <Panel
      id="zone-report-heading"
      title="Bölgeler"
      description={
        <>
          <span className="font-mono text-slate-300">{report.path}</span> sayfasını bu dönemde{" "}
          {numberFormat.format(report.pageVisitors)} tekil ziyaretçi görüntüledi. Ölü tıklama: tepki vermeyen öğeye tıklama. Öfke
          tıklaması: aynı yere art arda hızlı tıklama.
        </>
      }
      aside={report.zones.length > 0 ? <ExportLink href={exportHref(state, "bolgeler")} /> : undefined}
    >
      {report.zones.length === 0 ? (
        <EmptyNote>Bu sayfada henüz bölge tıklaması kaydı yok. Tıklama ölçümü satış sitesinin yeni sürümüyle gelir.</EmptyNote>
      ) : (
        <TableScroll label="Bölge raporu tablosu">
          <table className="w-full min-w-[38rem] border-collapse text-sm">
            <caption className="sr-only">Bölge başına tıklama, tekil ziyaretçi, sayfa ziyaretçilerine oranı, ölü ve öfke tıklamaları</caption>
            <thead>
              <tr className="border-b border-slate-700">
                <th scope="col" className={cn(thClass, firstColClass)}>
                  Bölge
                </th>
                <th scope="col" className={thClass}>
                  Tıklama
                </th>
                <th scope="col" className={thClass}>
                  Tekil ziyaretçi
                </th>
                <th scope="col" className={thClass}>
                  Tıklayanların payı
                </th>
                <th scope="col" className={thClass}>
                  Ölü tıklama
                </th>
                <th scope="col" className={cn(thClass, lastColClass)}>
                  Öfke tıklaması
                </th>
              </tr>
            </thead>
            <tbody>
              {report.zones.map((zone) => {
                const selected = zone.zone === state.zone;
                return (
                  <tr key={zone.zone} className={cn(rowClass, selected && selectedRowClass)}>
                    <th scope="row" className={cn("py-2.5 pr-3 font-normal", firstColClass)}>
                      <Link
                        href={insightsHref(state, { zone: zone.zone })}
                        aria-current={selected ? "true" : undefined}
                        className={cn("font-mono text-[13px]", linkClass)}
                      >
                        {zone.zone}
                      </Link>
                    </th>
                    <td className={tdClass}>{numberFormat.format(zone.clicks)}</td>
                    <td className={tdClass}>{numberFormat.format(zone.visitors)}</td>
                    <td className={tdClass}>{formatPercent(zone.visitorShare)}</td>
                    <td className={cn(tdClass, zone.deadClicks > 0 && "text-amber-300")}>{numberFormat.format(zone.deadClicks)}</td>
                    <td className={cn(tdClass, lastColClass, zone.rageClicks > 0 && "text-rose-300")}>
                      {numberFormat.format(zone.rageClicks)}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </TableScroll>
      )}
    </Panel>
  );
}

const DEVICE_FILTERS: readonly (SiteDevice | null)[] = [null, "mobile", "tablet", "desktop"];

function hottestCell(grid: HeatGrid): { x: number; y: number } | null {
  for (const [y, row] of grid.rows.entries()) {
    const x = row.indexOf(grid.max);
    if (grid.max > 0 && x >= 0) return { x, y };
  }
  return null;
}

/**
 * Seçili bölgenin tıklama yoğunluğu. Sayfa görüntüsü tutulmadığı için ızgara sayfanın değil, bölge öğesinin kendi
 * kutusunu temsil eder: sol üst köşe bölgenin sol üstü, sağ alt köşe sağ altıdır.
 */
export function ZoneHeatmap({ grid, state }: { grid: HeatGrid; state: InsightsState }) {
  const hottest = hottestCell(grid);
  const cellPercent = 100 / grid.size;
  const summary =
    hottest === null
      ? "Tıklama yok."
      : `${numberFormat.format(grid.total)} tıklama. En yoğun nokta bölgenin solundan yaklaşık %${Math.round((hottest.x + 0.5) * cellPercent)}, üstünden yaklaşık %${Math.round((hottest.y + 0.5) * cellPercent)} uzaklıkta (${numberFormat.format(grid.max)} tıklama).`;

  return (
    <Panel
      id="zone-heatmap-heading"
      title="Tıklama ısı haritası"
      description={
        <>
          <span className="font-mono text-slate-300">{state.zone}</span> bölgesindeki tıklama noktaları. Konumlar sayfaya değil,
          bölge öğesinin kendi kutusuna göredir: kare, bölgenin eni ve boyunu 20×20 hücreye böler (gerçek en-boy oranı farklı
          olabilir).
        </>
      }
    >
      <nav aria-label="Cihaz süzgeci" className="mb-4 inline-flex max-w-full overflow-x-auto rounded-lg border border-slate-700 bg-slate-900/60 p-1">
        {DEVICE_FILTERS.map((device) => (
          <Link
            key={device ?? "all"}
            href={insightsHref(state, { device })}
            scroll={false}
            aria-current={device === state.device ? "true" : undefined}
            className={cn(
              "inline-flex min-h-9 shrink-0 items-center rounded-md px-3 text-sm whitespace-nowrap transition-colors duration-200 ease-out-quint max-sm:min-h-11",
              focusRing,
              device === state.device ? "bg-blue-500/20 font-medium text-blue-200" : "text-slate-400 hover:text-slate-200",
            )}
          >
            {device ? DEVICE_LABELS[device] : "Tüm cihazlar"}
          </Link>
        ))}
      </nav>

      {grid.total === 0 ? (
        <EmptyNote>Bu bölgede{state.device ? ` ${DEVICE_LABELS[state.device].toLocaleLowerCase("tr")} cihazlarından` : ""} konumlu tıklama kaydı yok.</EmptyNote>
      ) : (
        <div className="flex flex-wrap items-start gap-x-6 gap-y-4">
          <div className="w-full max-w-sm min-w-0">
            <div className="mb-1 flex justify-between text-[11px] text-slate-500" aria-hidden="true">
              <span>Bölgenin sol üstü</span>
              <span>sağ üstü</span>
            </div>
            <div
              role="img"
              aria-label={summary}
              className="grid aspect-square w-full gap-px overflow-hidden rounded-md border border-slate-500 bg-slate-950"
              style={{ gridTemplateColumns: `repeat(${grid.size}, minmax(0, 1fr))` }}
            >
              {grid.rows.flatMap((row, y) =>
                row.map((count, x) => (
                  <span
                    key={`${x}-${y}`}
                    title={count > 0 ? `${numberFormat.format(count)} tıklama` : undefined}
                    style={{ backgroundColor: count > 0 ? heatColor(heatLevel(count, grid.max)) : "transparent" }}
                  />
                )),
              )}
            </div>
            <div className="mt-1 flex justify-between text-[11px] text-slate-500" aria-hidden="true">
              <span>sol altı</span>
              <span>sağ altı</span>
            </div>
          </div>
          <div className="min-w-0 space-y-3 text-sm text-slate-300">
            <p className="max-w-xs text-pretty">{summary}</p>
            <HeatLegend low="Az" high={`Çok (${numberFormat.format(grid.max)})`} />
          </div>
        </div>
      )}
    </Panel>
  );
}

/** Sıralı ölçeğin açıklaması: nötr (veri yok) ayrı gösterilir. */
export function HeatLegend({ low, high, neutralLabel }: { low: string; high: string; neutralLabel?: string }) {
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-slate-400">
      <span className="flex items-center gap-1.5">
        <span>{low}</span>
        <span aria-hidden="true" className="flex overflow-hidden rounded-sm border border-slate-500">
          {HEAT_COLORS.map((color) => (
            <span key={color} className="h-3 w-5" style={{ backgroundColor: color }} />
          ))}
        </span>
        <span>{high}</span>
      </span>
      {neutralLabel && (
        <span className="flex items-center gap-1.5">
          <span aria-hidden="true" className="h-3 w-5 rounded-sm border border-dashed border-slate-400" style={{ backgroundColor: HEAT_NEUTRAL }} />
          {neutralLabel}
        </span>
      )}
    </div>
  );
}
