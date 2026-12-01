"use client";

import { useId, useMemo, useState } from "react";
import { tableSize } from "@/features/venue/editor/geometry";
import { cn } from "@/lib/utils";
import {
  HEAT_COLORS,
  HEAT_NEUTRAL,
  heatColor,
  heatLevel,
  heatTextColor,
  TABLE_HEAT_METRICS,
  tableHeatValue,
  type TableHeatMetric,
  type TableSaleState,
} from "../report-math";
import type { PlanDecor, TableHeatReport, TableHeatRow } from "../tables";

// Salon ısı haritası: masalar seçili ölçüte göre tek tonlu ölçekle boyanır. Plan görseldir; sayıların erişilebilir
// karşılığı alttaki tablodur (tablodaki masa düğmesi odaklanınca masa planda vurgulanır ve ipucu açılır).

const numberFormat = new Intl.NumberFormat("tr-TR");
const percentFormat = new Intl.NumberFormat("tr-TR", { style: "percent", maximumFractionDigits: 1 });
const secondsFormat = new Intl.NumberFormat("tr-TR", { maximumFractionDigits: 1 });
const moneyFormat = new Intl.NumberFormat("tr-TR", { maximumFractionDigits: 2 });

const focusRing = "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-500";
const thClass = "px-3 py-2 text-right text-xs font-medium tracking-wide whitespace-nowrap text-slate-400 uppercase";
const tdClass = "px-3 py-2.5 text-right whitespace-nowrap text-slate-200 tabular-nums";

const ACTIVE_STROKE = "#facc15";
const PLAN_PADDING = 28;

const METRICS: Record<TableHeatMetric, { label: string; description: string; unit: string }> = {
  ilgi: {
    label: "İlgi",
    description: "Masayı inceleyen tekil ziyaretçi (ayrıntısını açan ya da üzerinde duran).",
    unit: "tekil inceleyen",
  },
  secim: { label: "Seçim", description: "Masanın seçime eklenme sayısı.", unit: "seçim" },
  satilmayan: {
    label: "Baktı ama almadı",
    description: "Hâlâ satılmamış masaları inceleyen tekil ziyaretçi. Satılan ve rezerve masalar bu ölçütte nötrdür.",
    unit: "tekil inceleyen",
  },
  donusum: {
    label: "Dönüşüm",
    description: "Satılan koltuk ÷ inceleyen tekil ziyaretçi (en çok %100). İncelenmemiş masalar nötrdür.",
    unit: "dönüşüm",
  },
};

const SALE_STATE_LABELS: Record<TableSaleState, string> = {
  sold: "Satıldı",
  partial: "Kısmen satıldı",
  reserved: "Rezerve",
  available: "Satışta",
  unavailable: "Satışa kapalı",
};

const CATEGORY_LABELS = { standard: "Standart", premium: "Premium", vip: "VIP" } as const;

function formatSeconds(ms: number | null): string {
  if (ms === null) return "—";
  const total = ms / 1000;
  if (total < 60) return `${secondsFormat.format(total)} sn`;
  const whole = Math.round(total);
  return `${numberFormat.format(Math.floor(whole / 60))} dk ${String(whole % 60).padStart(2, "0")} sn`;
}

function formatMetric(value: number | null, metric: TableHeatMetric): string {
  if (value === null) return "—";
  return metric === "donusum" ? percentFormat.format(value) : numberFormat.format(value);
}

type Box = { x: number; y: number; width: number; height: number };

/** Planın çizilecek kutusu: tuvalin tamamı değil, o kattaki masa ve dekorun çevresi (dar ekranda masalar büyük kalır). */
function contentBox(tables: readonly TableHeatRow[], decor: readonly PlanDecor[], canvas: { width: number; height: number }): Box {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  const grow = (x1: number, y1: number, x2: number, y2: number) => {
    minX = Math.min(minX, x1);
    minY = Math.min(minY, y1);
    maxX = Math.max(maxX, x2);
    maxY = Math.max(maxY, y2);
  };
  for (const table of tables) {
    const size = tableSize(table.shape, table.capacity);
    // Döndürülmüş dikdörtgen masa da sığsın diye uzun kenar yarıçap alınır.
    const reach = Math.max(size.width, size.height) / 2;
    grow(table.x - reach, table.y - reach, table.x + reach, table.y + reach);
  }
  for (const item of decor) grow(item.x, item.y, item.x + item.width, item.y + item.height);
  if (!Number.isFinite(minX)) return { x: 0, y: 0, width: canvas.width, height: canvas.height };
  return {
    x: minX - PLAN_PADDING,
    y: minY - PLAN_PADDING,
    width: maxX - minX + PLAN_PADDING * 2,
    height: maxY - minY + PLAN_PADDING * 2,
  };
}

/** Satış durumu yalnız renkle anlatılmaz: satılan masa taralı, rezerve masa noktalı, kısmen satılan kesik çerçevelidir. */
function SaleMarkerDefs({ id }: { id: string }) {
  return (
    <defs>
      <pattern id={`${id}-sold`} width="7" height="7" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
        <rect width="7" height="7" fill="#020617" fillOpacity="0.35" />
        <line x1="0" y1="0" x2="0" y2="7" stroke="#f8fafc" strokeWidth="2.5" />
      </pattern>
      <pattern id={`${id}-reserved`} width="8" height="8" patternUnits="userSpaceOnUse">
        <rect width="8" height="8" fill="#020617" fillOpacity="0.35" />
        <circle cx="4" cy="4" r="1.8" fill="#f8fafc" />
      </pattern>
    </defs>
  );
}

function TableShapeNode({
  table,
  fill,
  stroke,
  strokeWidth,
  dashed,
}: {
  table: TableHeatRow;
  fill: string;
  stroke: string;
  strokeWidth: number;
  dashed?: boolean;
}) {
  const { width, height } = tableSize(table.shape, table.capacity);
  const common = {
    fill,
    stroke,
    strokeWidth,
    strokeDasharray: dashed ? "5 3" : undefined,
    // Ölçüt değişince renk yumuşak geçer; hareket yoktur, bu yüzden azaltılmış harekette de kalır.
    style: { transition: "fill 200ms ease" },
  };
  return table.shape === "round" ? (
    <circle r={width / 2} {...common} />
  ) : (
    <rect x={-width / 2} y={-height / 2} width={width} height={height} rx={6} {...common} />
  );
}

function SaleSwatch({ state, patternId }: { state: TableSaleState; patternId: string }) {
  return (
    <svg aria-hidden="true" width="22" height="14" className="shrink-0">
      <rect
        x="1"
        y="1"
        width="20"
        height="12"
        rx="3"
        fill="#3b82f6"
        stroke="#cbd5e1"
        strokeWidth="1.5"
        strokeDasharray={state === "partial" ? "4 2" : undefined}
      />
      {(state === "sold" || state === "reserved") && <rect x="1" y="1" width="20" height="12" rx="3" fill={`url(#${patternId}-${state})`} />}
    </svg>
  );
}

export function TableHeatmap({ report, initialMetric }: { report: TableHeatReport; initialMetric: TableHeatMetric }) {
  const patternId = useId().replaceAll(":", "");
  const [metric, setMetric] = useState<TableHeatMetric>(initialMetric);
  const [activeId, setActiveId] = useState<string | null>(null);
  const floors = useMemo(() => [...new Set(report.tables.map((table) => table.floor))].sort((a, b) => a - b), [report.tables]);
  const [floor, setFloor] = useState<number>(floors[0] ?? 1);

  const values = useMemo(
    () => new Map(report.tables.map((table) => [table.tableId, tableHeatValue(table, metric)])),
    [report.tables, metric],
  );
  const max = Math.max(0, ...[...values.values()].map((value) => value ?? 0));
  const floorTables = report.tables.filter((table) => table.floor === floor);
  const floorDecor = report.decor.filter((item) => item.floor === floor);
  const box = contentBox(floorTables, floorDecor, report.canvas);
  const sorted = useMemo(
    () =>
      [...report.tables].sort(
        (a, b) => (values.get(b.tableId) ?? -1) - (values.get(a.tableId) ?? -1) || a.label.localeCompare(b.label, "tr", { numeric: true }),
      ),
    [report.tables, values],
  );
  const active = report.tables.find((table) => table.tableId === activeId) ?? null;
  const hasInterest = report.tables.some((table) => table.views > 0 || table.selects > 0 || table.deselects > 0);

  function chooseMetric(next: TableHeatMetric) {
    setMetric(next);
    // Seçim adres çubuğuna yazılır (bağlantı paylaşılabilir); veri değişmediği için sunucuya gidilmez.
    const url = new URL(window.location.href);
    if (next === "ilgi") url.searchParams.delete("olcut");
    else url.searchParams.set("olcut", next);
    window.history.replaceState(null, "", url);
  }

  function showFloor(tableId: string) {
    const table = report.tables.find((item) => item.tableId === tableId);
    if (table) setFloor(table.floor);
    setActiveId(tableId);
  }

  const pillClass = (selected: boolean) =>
    cn(
      "inline-flex min-h-9 shrink-0 items-center rounded-md px-3 text-sm whitespace-nowrap transition-[color,background-color,transform] duration-150 ease-out-quint active:scale-[0.97] motion-reduce:transform-none max-sm:min-h-11",
      focusRing,
      selected ? "bg-blue-500/20 font-medium text-blue-200" : "text-slate-400 hover:text-slate-200",
    );

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center gap-3">
        <div role="group" aria-label="Renklendirme ölçütü" className="inline-flex max-w-full flex-wrap rounded-lg border border-slate-700 bg-slate-900/60 p-1">
          {TABLE_HEAT_METRICS.map((item) => (
            <button key={item} type="button" aria-pressed={item === metric} onClick={() => chooseMetric(item)} className={pillClass(item === metric)}>
              {METRICS[item].label}
            </button>
          ))}
        </div>
        {floors.length > 1 && (
          <div role="group" aria-label="Kat" className="inline-flex max-w-full flex-wrap rounded-lg border border-slate-700 bg-slate-900/60 p-1">
            {floors.map((item) => (
              <button key={item} type="button" aria-pressed={item === floor} onClick={() => setFloor(item)} className={pillClass(item === floor)}>
                {item === 1 ? "Zemin kat" : `${item}. kat`}
              </button>
            ))}
          </div>
        )}
      </div>
      <p className="max-w-prose text-xs text-pretty text-slate-400">{METRICS[metric].description}</p>

      {!hasInterest && (
        <p className="rounded-lg border border-dashed border-slate-700 px-4 py-3 text-sm text-pretty text-slate-400">
          Bu dönemde masa etkileşimi kaydı yok; masalar nötr gösterilir. Masa ölçümü satış sitesinin yeni sürümüyle gelir.
        </p>
      )}

      <div className="relative overflow-hidden rounded-lg border border-slate-700 bg-slate-950">
        <svg
          role="img"
          aria-label={`${report.event.name} salon planı: masalar “${METRICS[metric].label}” ölçütüne göre renklendirilmiştir. Sayılar aşağıdaki tabloda.`}
          viewBox={`${box.x} ${box.y} ${box.width} ${box.height}`}
          className="block max-h-[70vh] w-full touch-manipulation"
          onPointerLeave={() => setActiveId(null)}
        >
          <SaleMarkerDefs id={patternId} />
          <g aria-hidden="true">
            {floorDecor.map((item) => (
              <g key={item.id} transform={`rotate(${item.rotation} ${item.x} ${item.y})`}>
                <rect x={item.x} y={item.y} width={item.width} height={item.height} rx={4} fill="#1e293b" stroke="#475569" strokeWidth={1.5} />
                {item.label && item.kind !== "wall" && (
                  <text
                    x={item.x + item.width / 2}
                    y={item.y + item.height / 2}
                    textAnchor="middle"
                    dominantBaseline="central"
                    fontSize={Math.max(11, Math.min(18, item.height / 2.5))}
                    fill="#94a3b8"
                  >
                    {item.label}
                  </text>
                )}
              </g>
            ))}
            {floorTables.map((table) => {
              const level = heatLevel(values.get(table.tableId) ?? null, max);
              const isActive = table.tableId === activeId;
              const { width } = tableSize(table.shape, table.capacity);
              return (
                <g
                  key={table.tableId}
                  transform={`translate(${table.x} ${table.y}) rotate(${table.rotation})`}
                  className="cursor-pointer"
                  onPointerEnter={(event) => {
                    if (event.pointerType === "mouse") setActiveId(table.tableId);
                  }}
                  onClick={() => setActiveId(isActive ? null : table.tableId)}
                >
                  <TableShapeNode
                    table={table}
                    fill={heatColor(level)}
                    stroke={isActive ? ACTIVE_STROKE : "#cbd5e1"}
                    strokeWidth={isActive ? 4 : 1.5}
                    dashed={!isActive && table.saleState === "partial"}
                  />
                  {(table.saleState === "sold" || table.saleState === "reserved") && (
                    <TableShapeNode table={table} fill={`url(#${patternId}-${table.saleState})`} stroke="none" strokeWidth={0} />
                  )}
                  {table.label.length * 6.6 <= width - 4 && (
                    <text
                      transform={`rotate(${-table.rotation})`}
                      textAnchor="middle"
                      dominantBaseline="central"
                      fontSize={11}
                      fontWeight={600}
                      fill={level === 0 ? "#e2e8f0" : heatTextColor(level)}
                      stroke={table.saleState === "sold" || table.saleState === "reserved" ? "#020617" : "none"}
                      strokeWidth={2.5}
                      paintOrder="stroke"
                      className="pointer-events-none select-none"
                    >
                      {table.label}
                    </text>
                  )}
                </g>
              );
            })}
          </g>
        </svg>

        {active && active.floor === floor && (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute z-10 w-52 rounded-lg border border-slate-600 bg-slate-900/95 p-3 text-xs text-slate-200 shadow-lg"
            style={{
              left: `clamp(6.75rem, ${((active.x - box.x) / box.width) * 100}%, calc(100% - 6.75rem))`,
              ...((active.y - box.y) / box.height < 0.45
                ? { top: `calc(${((active.y - box.y) / box.height) * 100}% + 1.5rem)`, transform: "translateX(-50%)" }
                : { bottom: `calc(${100 - ((active.y - box.y) / box.height) * 100}% + 1.5rem)`, transform: "translateX(-50%)" }),
            }}
          >
            <p className="flex items-baseline justify-between gap-2">
              <span className="truncate text-sm font-semibold text-white">{active.label}</span>
              <span className="shrink-0 text-slate-400">{SALE_STATE_LABELS[active.saleState]}</span>
            </p>
            <p className="mt-0.5 text-slate-400">
              {CATEGORY_LABELS[active.category]}
              {active.seatPrice ? ` · ${moneyFormat.format(Number(active.seatPrice))} / koltuk` : ""} · {numberFormat.format(active.soldSeats)}/
              {numberFormat.format(active.sellableSeats)} satıldı
            </p>
            <dl className="mt-2 grid grid-cols-[1fr_auto] gap-x-3 gap-y-0.5 tabular-nums">
              <dt className="text-slate-400">{METRICS[metric].label}</dt>
              <dd className="text-right font-semibold text-white">{formatMetric(values.get(active.tableId) ?? null, metric)}</dd>
              <dt className="text-slate-400">Tekil inceleyen</dt>
              <dd className="text-right">{numberFormat.format(active.uniqueViewers)}</dd>
              <dt className="text-slate-400">Ort. inceleme</dt>
              <dd className="text-right">{formatSeconds(active.avgEngagedMs)}</dd>
              <dt className="text-slate-400">Seçim / çıkarma</dt>
              <dd className="text-right">
                {numberFormat.format(active.selects)} / {numberFormat.format(active.deselects)}
              </dd>
            </dl>
          </div>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-slate-400">
        <span className="flex items-center gap-1.5">
          <span>Az</span>
          <span aria-hidden="true" className="flex overflow-hidden rounded-sm border border-slate-500">
            {HEAT_COLORS.map((color) => (
              <span key={color} className="h-3 w-5" style={{ backgroundColor: color }} />
            ))}
          </span>
          <span>
            Çok ({formatMetric(max, metric)} {METRICS[metric].unit})
          </span>
        </span>
        <span className="flex items-center gap-1.5">
          <span aria-hidden="true" className="h-3 w-5 rounded-sm border border-slate-300" style={{ backgroundColor: HEAT_NEUTRAL }} />
          Veri yok
        </span>
        {(["sold", "reserved", "partial"] as const).map((state) => (
          <span key={state} className="flex items-center gap-1.5">
            <SaleSwatch state={state} patternId={patternId} />
            {SALE_STATE_LABELS[state]}
          </span>
        ))}
      </div>

      <div role="region" aria-label="Masa raporu tablosu" tabIndex={0} className={cn("relative -mx-4 overflow-x-auto sm:-mx-5", focusRing)}>
        <table className="w-full min-w-[60rem] border-collapse text-sm">
          <caption className="sr-only">
            Masa başına ilgi ve satış durumu; seçili ölçüte göre sıralı. Masa adına odaklanmak masayı planda vurgular.
          </caption>
          <thead>
            <tr className="border-b border-slate-700">
              <th scope="col" className={cn(thClass, "pl-4 text-left sm:pl-5")}>
                Masa
              </th>
              <th scope="col" className={cn(thClass, "text-left")}>
                Durum
              </th>
              <th scope="col" className={thClass}>
                {METRICS[metric].label}
              </th>
              <th scope="col" className={thClass}>
                İnceleme
              </th>
              <th scope="col" className={thClass}>
                Tekil inceleyen
              </th>
              <th scope="col" className={thClass}>
                Toplam süre
              </th>
              <th scope="col" className={thClass}>
                Ort. süre
              </th>
              <th scope="col" className={thClass}>
                Seçim
              </th>
              <th scope="col" className={thClass}>
                Çıkarma
              </th>
              <th scope="col" className={thClass}>
                Net seçim
              </th>
              <th scope="col" className={cn(thClass, "pr-4 sm:pr-5")}>
                Tekil seçen
              </th>
            </tr>
          </thead>
          <tbody>
            {sorted.map((table) => {
              const isActive = table.tableId === activeId;
              return (
                <tr
                  key={table.tableId}
                  className={cn("border-b border-slate-800 last:border-b-0", isActive && "bg-yellow-400/10")}
                  onPointerEnter={(event) => {
                    // Fareyle gezinirken kat değiştirilmez; kat yalnız odak ve tıklamayla değişir.
                    if (event.pointerType === "mouse") setActiveId(table.tableId);
                  }}
                >
                  <th scope="row" className="py-1.5 pr-3 pl-4 text-left font-normal sm:pl-5">
                    <button
                      type="button"
                      aria-pressed={isActive}
                      onFocus={() => showFloor(table.tableId)}
                      onClick={() => showFloor(table.tableId)}
                      className={cn("min-h-9 rounded-sm text-left font-medium text-slate-100 max-sm:min-h-11", focusRing)}
                    >
                      {table.label}
                      <span className="sr-only"> masasını planda göster</span>
                    </button>
                    <span className="block text-xs text-slate-500">
                      {CATEGORY_LABELS[table.category]}
                      {table.seatPrice ? ` · ${moneyFormat.format(Number(table.seatPrice))}` : ""}
                      {table.matchedByLabel ? " · etiketle eşleşti" : ""}
                    </span>
                  </th>
                  <td className={cn(tdClass, "text-left")}>
                    {SALE_STATE_LABELS[table.saleState]}
                    <span className="block text-xs text-slate-500">
                      {numberFormat.format(table.soldSeats)}/{numberFormat.format(table.sellableSeats)} koltuk
                    </span>
                  </td>
                  <td className={cn(tdClass, "font-medium text-white")}>{formatMetric(values.get(table.tableId) ?? null, metric)}</td>
                  <td className={tdClass}>{numberFormat.format(table.views)}</td>
                  <td className={tdClass}>{numberFormat.format(table.uniqueViewers)}</td>
                  <td className={tdClass}>{formatSeconds(table.views > 0 ? table.totalEngagedMs : null)}</td>
                  <td className={tdClass}>{formatSeconds(table.avgEngagedMs)}</td>
                  <td className={tdClass}>{numberFormat.format(table.selects)}</td>
                  <td className={tdClass}>{numberFormat.format(table.deselects)}</td>
                  <td className={tdClass}>{numberFormat.format(table.netSelects)}</td>
                  <td className={cn(tdClass, "pr-4 sm:pr-5")}>{numberFormat.format(table.uniqueSelectors)}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
