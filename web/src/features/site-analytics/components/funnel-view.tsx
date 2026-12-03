import Link from "next/link";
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
import type { DaysOutCurve, EventFunnelRow, ReportEventOption } from "../funnel";
import { funnelSteps, type DaysOutPoint } from "../report-math";
import type { InsightsState } from "../view-params";
import {
  Dash,
  EmptyNote,
  eventDateFormat,
  formatPercent,
  linkClass,
  numberFormat,
  Panel,
  percentFormat,
  PickerForm,
} from "./report-ui";

const STEP_LABELS = ["Görüntüleyen", "Plan açan", "Seçim yapan", "Ödemeye başlayan", "Satın alan"] as const;

/** Etkinlik hunisi: her adımda TEKİL ziyaretçi ve bir önceki adıma göre kayıp. Dar ekranda kendi içinde yatay kayar. */
export function EventFunnel({ events }: { events: readonly EventFunnelRow[] }) {
  return (
    <Panel
      id="event-funnel-heading"
      title="Etkinlik hunisi"
      icon={<ENTITY_ICONS.event />}
      description="Her adım o adıma ulaşan tekil ziyaretçidir; altındaki oran bir önceki adımdan kaybı gösterir. Dönüşüm = satın alan ÷ görüntüleyen. “Ödenen sipariş” ayrı bir ölçüdür: ziyaretçi değil sipariş sayar ve huninin parçası değildir."
    >
      {events.length === 0 ? (
        <EmptyNote>Bu dönemde etkinlik sayfası ziyareti yok.</EmptyNote>
      ) : (
        <DataTable label="Etkinlik hunisi tablosu" embedded minWidth="52rem" stickyFirst>
          <DataTableHeader>
            <DataTableRow>
              <DataTableHead>Etkinlik</DataTableHead>
              {STEP_LABELS.map((label) => (
                <DataTableHead key={label} numeric>
                  {label}
                </DataTableHead>
              ))}
              <DataTableHead numeric>Dönüşüm</DataTableHead>
              <DataTableHead numeric className="border-l border-border">
                Ödenen sipariş
              </DataTableHead>
            </DataTableRow>
          </DataTableHeader>
          <DataTableBody>
            {events.map((event) => {
              const steps = funnelSteps([event.viewers, event.planOpeners, event.selectors, event.checkoutStarters, event.purchasers]);
              return (
                <DataTableRow key={event.eventId}>
                  <DataTableCell primary className="max-w-64">
                    <Link href={`/sales-site/${event.eventId}`} title={event.name} className={cn("block truncate", linkClass)}>
                      {event.name}
                    </Link>
                    <span className="block truncate text-xs font-normal text-muted-foreground">
                      {eventDateFormat.format(new Date(event.startsAt))}
                    </span>
                  </DataTableCell>
                  {steps.map((step, index) => (
                    <DataTableCell key={STEP_LABELS[index]} numeric>
                      {numberFormat.format(step.count)}
                      {step.dropOff !== null && (
                        <span className="block text-xs text-muted-foreground">
                          <span className="sr-only">Önceki adımdan kayıp: </span>
                          <span aria-hidden="true">−</span>
                          {percentFormat.format(step.dropOff)}
                        </span>
                      )}
                    </DataTableCell>
                  ))}
                  <DataTableCell
                    numeric
                    className={cn("font-medium", event.conversionRate ? "text-emerald-400" : "text-muted-foreground")}
                  >
                    {event.conversionRate === null ? <Dash /> : formatPercent(event.conversionRate)}
                  </DataTableCell>
                  <DataTableCell numeric className="border-l border-border text-muted-foreground">
                    {numberFormat.format(event.paidOrders)}
                  </DataTableCell>
                </DataTableRow>
              );
            })}
          </DataTableBody>
        </DataTable>
      )}
    </Panel>
  );
}

const MILESTONES = [90, 60, 30, 14, 7, 3, 1, 0] as const;

/** Eğrinin `daysOut` gün kaladaki birikimli değeri; eğri o kadar geriye gitmiyorsa sıfır. */
function valueAt(points: readonly DaysOutPoint[], daysOut: number): DaysOutPoint {
  return points.find((point) => point.daysOut === daysOut) ?? { daysOut, viewers: 0, purchases: 0 };
}

function linePath(points: readonly DaysOutPoint[], span: number, max: number): string {
  if (points.length === 0 || max === 0) return "";
  const x = (daysOut: number) => (span === 0 ? 100 : ((span - daysOut) / span) * 100);
  const y = (value: number) => 100 - (value / max) * 100;
  // Eğri, kendi ilk gününden önce sıfırdadır: karşılaştırılan eğriler aynı eksende başlar.
  const head = points[0]!.daysOut < span ? `M0,100 L${x(points[0]!.daysOut + 1)},100 ` : "";
  return `${head}${points.map((point, index) => `${index === 0 && !head ? "M" : "L"}${x(point.daysOut).toFixed(2)},${y(point.viewers).toFixed(2)}`).join(" ")}`;
}

function optionLabel(option: ReportEventOption): string {
  return `${option.name} · ${eventDateFormat.format(new Date(option.startsAt))}`;
}

/**
 * Kalan gün eğrisi: etkinliğe aynı uzaklıkta, birikimli tekil görüntüleyen ve satın alma. İkinci etkinlik kesikli
 * çizgiyle kıyaslanır (yalnız renkle ayrılmaz). Grafiğin sayısal karşılığı alttaki tablodur.
 */
export function DaysOutPanel({
  state,
  options,
  curve,
  compare,
}: {
  state: InsightsState;
  options: readonly ReportEventOption[];
  curve: DaysOutCurve | null;
  compare: DaysOutCurve | null;
}) {
  const pickerOptions = options.map((option) => ({ value: option.eventId, label: optionLabel(option) }));
  const curves = [curve, compare].filter((item): item is DaysOutCurve => item !== null);
  const span = Math.max(0, ...curves.map((item) => item.points[0]?.daysOut ?? 0));
  const max = Math.max(0, ...curves.flatMap((item) => item.points.map((point) => point.viewers)));
  const milestones = MILESTONES.filter((day) => day <= Math.max(span, 7));

  return (
    <Panel
      id="days-out-heading"
      title="Etkinliğe kalan güne göre ilgi"
      icon={<ENTITY_ICONS.chart />}
      description="Birikimli tekil görüntüleyen ve satın alma, etkinlik tarihine kalan güne göre dizilir; böylece farklı tarihli etkinlikler aynı uzaklıkta kıyaslanır. Saklanan tüm kayıtlar kullanılır, dönem seçiminden bağımsızdır."
    >
      <div className="grid gap-3 lg:grid-cols-2">
        <PickerForm state={state} name="etkinlik" label="Etkinlik" options={pickerOptions} value={state.eventId} placeholder="Etkinlik seçin" />
        {curve && (
          <PickerForm
            state={state}
            name="kiyas"
            label="Kıyaslanacak etkinlik (isteğe bağlı)"
            options={pickerOptions.filter((option) => option.value !== curve.eventId)}
            value={compare?.eventId ?? null}
            placeholder="Kıyas yok"
          />
        )}
      </div>

      <div className="mt-5">
        {!curve ? (
          <EmptyNote>Eğriyi görmek için bir etkinlik seçin.</EmptyNote>
        ) : max === 0 ? (
          <EmptyNote>Bu etkinlik için henüz görüntüleme kaydı yok.</EmptyNote>
        ) : (
          <div className="space-y-5">
            <figure className="min-w-0">
              <figcaption className="mb-2 flex flex-wrap gap-x-5 gap-y-1 text-xs text-slate-300">
                <span className="flex min-w-0 items-center gap-2">
                  <svg aria-hidden="true" width="24" height="6" className="shrink-0">
                    <line x1="0" y1="3" x2="24" y2="3" stroke="#60a5fa" strokeWidth="2" />
                  </svg>
                  <span className="truncate">{curve.name}</span>
                </span>
                {compare && (
                  <span className="flex min-w-0 items-center gap-2">
                    <svg aria-hidden="true" width="24" height="6" className="shrink-0">
                      <line x1="0" y1="3" x2="24" y2="3" stroke="#cbd5e1" strokeWidth="2" strokeDasharray="5 4" />
                    </svg>
                    <span className="truncate">{compare.name}</span>
                  </span>
                )}
              </figcaption>
              <div className="flex gap-2">
                <div aria-hidden="true" className="flex w-10 shrink-0 flex-col justify-between text-right text-[11px] text-slate-500 tabular-nums">
                  <span>{numberFormat.format(max)}</span>
                  <span>0</span>
                </div>
                <svg
                  role="img"
                  aria-label={`Birikimli tekil görüntüleyen, etkinliğe ${span} gün kaladan etkinlik gününe. Sayılar aşağıdaki tabloda.`}
                  viewBox="0 0 100 100"
                  preserveAspectRatio="none"
                  className="h-44 min-w-0 flex-1 overflow-visible border-b border-l border-slate-700"
                >
                  <line x1="0" y1="50" x2="100" y2="50" stroke="#1e293b" strokeWidth="1" vectorEffect="non-scaling-stroke" />
                  {compare && (
                    <path
                      d={linePath(compare.points, span, max)}
                      fill="none"
                      stroke="#cbd5e1"
                      strokeWidth="2"
                      strokeDasharray="5 4"
                      vectorEffect="non-scaling-stroke"
                    />
                  )}
                  <path d={linePath(curve.points, span, max)} fill="none" stroke="#60a5fa" strokeWidth="2" vectorEffect="non-scaling-stroke" />
                </svg>
              </div>
              <div aria-hidden="true" className="mt-1 flex justify-between pl-12 text-[11px] text-slate-500">
                <span>{span} gün kala</span>
                <span>Etkinlik günü</span>
              </div>
            </figure>

            <DataTable label="Kalan güne göre birikimli sayılar" embedded>
              <DataTableHeader>
                <DataTableRow>
                  <DataTableHead>Kalan gün</DataTableHead>
                  {curves.map((item) => (
                    <DataTableHead key={item.eventId} scope="colgroup" colSpan={2} className="max-w-48 truncate" title={item.name}>
                      {item.name}
                    </DataTableHead>
                  ))}
                </DataTableRow>
                <DataTableRow>
                  <DataTableHead aria-hidden="true" />
                  {curves.map((item) => (
                    <FragmentHeaders key={item.eventId} />
                  ))}
                </DataTableRow>
              </DataTableHeader>
              <DataTableBody>
                {milestones.map((day) => (
                  <DataTableRow key={day}>
                    <DataTableCell primary className="whitespace-nowrap">
                      {day === 0 ? "Etkinlik günü" : `${day} gün kala`}
                    </DataTableCell>
                    {curves.map((item) => {
                      const point = valueAt(item.points, day);
                      return <FragmentCells key={item.eventId} viewers={point.viewers} purchases={point.purchases} />;
                    })}
                  </DataTableRow>
                ))}
              </DataTableBody>
            </DataTable>
          </div>
        )}
      </div>
    </Panel>
  );
}

function FragmentHeaders() {
  return (
    <>
      <DataTableHead numeric>Görüntüleyen</DataTableHead>
      <DataTableHead numeric>Satın alma</DataTableHead>
    </>
  );
}

function FragmentCells({ viewers, purchases }: { viewers: number; purchases: number }) {
  return (
    <>
      <DataTableCell numeric>{numberFormat.format(viewers)}</DataTableCell>
      <DataTableCell numeric>{numberFormat.format(purchases)}</DataTableCell>
    </>
  );
}
