// Özet ekranı göstergeleri (saf): anlık görüntüden sahibin ilk bakışta okuyacağı beş rakamı çıkarır.
import { formatRate, isNegativeAmount } from "@/features/archive/format";
import { toCents } from "@/features/archive/money";
import { dateToZonedWallClock } from "@/lib/time-zone";
import { ATTENTION_THRESHOLDS } from "./attention";
import { formatCompactMoney } from "./format";
import type { EventMonitor } from "./snapshot";

export type IndicatorKey = "occupancy" | "pace" | "revenue" | "profit" | "readiness" | "gate" | "noshow";
export type IndicatorTone = "good" | "warn" | "bad" | "neutral";
export type SummaryIndicator = {
  key: IndicatorKey;
  label: string;
  value: string;
  delta: string | null;
  tone: IndicatorTone;
  /** 0..1, ilerleme çubuğu için; çubuk yoksa `null`. */
  progress: number | null;
};

const NONE = "—";
const clamp01 = (n: number) => Math.min(1, Math.max(0, n));
/** 0..1 oranı tam yüzde olarak yazar ("%66"); veri yoksa "—". */
const percentOf = (ratio: number | null) => (ratio === null || !Number.isFinite(ratio) ? NONE : formatRate(Math.round(ratio * 100)));

function occupancy(m: EventMonitor): SummaryIndicator {
  const { rate } = m.occupancy;
  const last = m.sales.curve.points.at(-1);
  let delta: string | null = null;
  if (last) {
    // Satış hızı kartıyla aynı kaynak (bilet eğrisi): iki kart birbiriyle çelişemez.
    const diff = last.cumulative - last.target;
    delta = diff === 0 ? "hedefte" : `hedefin ${Math.abs(diff)} ${diff > 0 ? "üstünde" : "altında"}`;
  }
  return {
    key: "occupancy",
    label: "Doluluk",
    value: percentOf(rate),
    delta,
    tone: last && last.cumulative < last.target ? "warn" : rate === null ? "neutral" : "good",
    progress: rate === null ? null : clamp01(rate),
  };
}

function pace(m: EventMonitor): SummaryIndicator {
  const p = m.sales.curve.pace;
  const { salesPaceCritical, salesPaceWarning } = ATTENTION_THRESHOLDS;
  if (p === null || !Number.isFinite(p)) {
    return { key: "pace", label: "Satış hızı", value: NONE, delta: null, tone: "neutral", progress: null };
  }
  return {
    key: "pace",
    label: "Satış hızı",
    value: percentOf(p),
    delta: "hedef %100",
    tone: p < salesPaceCritical ? "bad" : p < salesPaceWarning ? "warn" : "good",
    progress: clamp01(p),
  };
}

function revenue(m: EventMonitor): SummaryIndicator {
  const { actualIncome, estimatedIncome } = m.finance.revenue;
  const estimated = Number(estimatedIncome);
  return {
    key: "revenue",
    label: "Gelir",
    value: formatCompactMoney(actualIncome, m.currency),
    delta: `tahmini ${formatCompactMoney(estimatedIncome, m.currency)}`,
    tone: "neutral",
    progress: estimated > 0 ? clamp01(Number(actualIncome) / estimated) : null,
  };
}

function profit(m: EventMonitor): SummaryIndicator {
  const net = m.finance.revenue.estimatedNet;
  const target = m.finance.targetProfit;
  // Para karşılaştırması kuruş (bigint) üzerinden; Number yalnızca çubuk geometrisinde.
  const hasTarget = toCents(target) > BigInt(0);
  const tone: IndicatorTone = isNegativeAmount(net) ? "bad" : hasTarget && toCents(net) < toCents(target) ? "warn" : "good";
  const targetN = Number(target);
  return {
    key: "profit",
    label: "Tahmini kâr",
    value: formatCompactMoney(net, m.currency),
    delta: hasTarget ? `hedef ${formatCompactMoney(target, m.currency)}` : null,
    tone,
    progress: hasTarget ? clamp01(Number(net) / targetN) : null,
  };
}

function readiness(m: EventMonitor): SummaryIndicator {
  const { reached, total } = m.readiness.stage;
  const missing = m.readiness.staffing.unassignedPoints;
  return {
    key: "readiness",
    label: "Hazırlık",
    value: `${reached}/${total} aşama`,
    delta: missing > 0 ? `${missing} nokta eksik` : null,
    tone: missing > 0 ? "warn" : "good",
    progress: total > 0 ? clamp01(reached / total) : null,
  };
}

function gate(m: EventMonitor): SummaryIndicator {
  const { stats, entryRate } = m.gate;
  const arrived = stats.ticketsCheckedIn + stats.checkedInGuests;
  const expected = stats.ticketsIssued + stats.expectedGuests;
  return {
    key: "gate",
    label: "Kapı girişi",
    value: `${arrived} / ${expected}`,
    delta: entryRate === null ? null : `${percentOf(entryRate)} girdi`,
    tone: entryRate !== null && entryRate < ATTENTION_THRESHOLDS.liveEntryRateWarning ? "warn" : "good",
    progress: entryRate === null ? null : clamp01(entryRate),
  };
}

function noShow(m: EventMonitor): SummaryIndicator {
  const { notArrived, projected } = m.gate.noShow;
  return {
    key: "noshow",
    label: "No-show beklentisi",
    // Geçmiş oran yoksa beklenti yoktur: sıfır değil tire gösterilir.
    value: projected === null ? NONE : `~${projected}`,
    delta: `henüz gelmeyen ${notArrived}`,
    tone: "neutral",
    progress: null,
  };
}

/** Canlı değil: Doluluk, Satış hızı, Gelir, Tahmini kâr, Hazırlık. Canlı: Doluluk, No-show, Gelir, Tahmini kâr, Kapı girişi. */
export function summaryIndicators(m: EventMonitor): SummaryIndicator[] {
  return m.event.isLive
    ? [occupancy(m), noShow(m), revenue(m), profit(m), gate(m)]
    : [occupancy(m), pace(m), revenue(m), profit(m), readiness(m)];
}

const DAY_MS = 86_400_000;
const dayNumber = (instant: Date): number => {
  const [y, m, d] = dateToZonedWallClock(instant).slice(0, 10).split("-").map(Number) as [number, number, number];
  return Math.round(Date.UTC(y, m - 1, d) / DAY_MS);
};

/** Etkinliğe kalan gün (Asia/Famagusta takvim günü): >1 "N gün kaldı", 1 "Yarın", 0 "Bugün", geçmişse `null`. */
export function countdownLabel(startsAt: string, now: Date): string | null {
  const start = new Date(startsAt);
  if (Number.isNaN(start.getTime()) || Number.isNaN(now.getTime())) return null;
  const days = dayNumber(start) - dayNumber(now);
  if (days < 0) return null;
  if (days === 0) return "Bugün";
  if (days === 1) return "Yarın";
  return `${days} gün kaldı`;
}
