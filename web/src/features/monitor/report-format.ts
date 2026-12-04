// Rapor ekranı ve PDF'in ortak, saf biçimleri. Tutarlar dizgeden biçimlenir; `Number` yalnızca geometri/oran içindir.
import type { StageSegment } from "@/domain/stage-segment";
import { formatRate } from "@/features/archive/format";
import type { MonitorReport } from "./report";
import { formatStageMoment } from "./stage-format";

export const NO_RECORD = "Kayıt yok";
export const INTERIM_NOTE = "Rakamlar ara değerdir ve etkinlik sürdükçe değişebilir. Etkinlik tamamlanınca sonuç raporu dondurulmuş veriden üretilir.";

export const channelLabel = (channel: "online" | "casino"): string => (channel === "online" ? "Online" : "Casino");

export const kindLabel = (kind: MonitorReport["kind"]): string => (kind === "final" ? "Kesin rapor" : "Ara rapor");

/** 0..1 oran → "%42,9"; null → "—". Bir ondalığa yuvarlanır. */
export function formatFraction(rate: number | null): string {
  return rate === null ? "—" : formatRate(Math.round(rate * 1000) / 10);
}

/** ISO → "4 Ara 2026 14:05" (Asia/Famagusta). */
export const formatMoment = (iso: string): string => formatStageMoment(iso);

/** Çubuk uzunluğu için 0..1 pay; tavan 0 ise 0. Yalnızca geometri. */
export function share(value: number, max: number): number {
  return max > 0 && Number.isFinite(value) ? Math.min(1, Math.max(0, value / max)) : 0;
}

export type TableRecord = NonNullable<MonitorReport["floor"]>["tables"][number];

/** Masa doluluğu 0..1: (satılan + Casino misafiri) / kapasite. */
export function tableFill(t: Pick<TableRecord, "capacity" | "sold" | "casinoGuests">): number {
  return share(t.sold + t.casinoGuests, t.capacity);
}

/** Aşama parçaları eksene göre gruplanır (planlama, sonra durum). */
export function groupSegments(segments: readonly StageSegment[]): { axis: StageSegment["axis"]; title: string; items: StageSegment[] }[] {
  const planning = segments.filter((s) => s.axis === "planning");
  const status = segments.filter((s) => s.axis === "status");
  return [
    ...(planning.length > 0 ? [{ axis: "planning" as const, title: "Planlama aşamaları", items: planning }] : []),
    ...(status.length > 0 ? [{ axis: "status" as const, title: "Durum geçmişi", items: status }] : []),
  ];
}

/** Bitmiş durumda son parçanın "süresi" anlamsızdır (ekranla aynı kural). */
export const isTerminalSegment = (s: StageSegment): boolean => s.axis === "status" && (s.key === "completed" || s.key === "cancelled");

/** 15 dakikalık dilimin saat etiketi ("14:15"), Asia/Famagusta. */
export function bucketClock(iso: string): string {
  const moment = formatStageMoment(iso);
  return moment.slice(-5);
}

export function peakBucket(flow: readonly { start: string; people: number }[]): { start: string; people: number } | null {
  let best: { start: string; people: number } | null = null;
  for (const b of flow) if (best === null || b.people > best.people) best = b;
  return best;
}

export const NO_ESTIMATE = "Tahmin kayıtlı değil";

/** Tahmini rakamlar kayıtlı mı: yoksa (eski arşiv) tahmin gerçekleşenden türetilmiştir ve gösterilmez. */
export const estimatesAvailable = (report: Pick<MonitorReport, "finance">): boolean => report.finance?.estimatesAvailable !== false;

export type GateBucketView = { start: string; people: number };

/**
 * Sığmayan kapı akışı: dilim sayısı `maxSlots`'u aşarsa bitişik dilimler 2'nin kuvvetiyle (30/60/120 dk) toplanır.
 * Dönen `minutes` dilim uzunluğudur (etiket için).
 */
export function fitGateFlow(flow: readonly GateBucketView[], maxSlots: number): { buckets: GateBucketView[]; minutes: number } {
  let factor = 1;
  while (Math.ceil(flow.length / factor) > maxSlots) factor *= 2;
  if (factor === 1) return { buckets: [...flow], minutes: 15 };
  const buckets: GateBucketView[] = [];
  for (let i = 0; i < flow.length; i += factor) {
    const group = flow.slice(i, i + factor);
    buckets.push({ start: group[0]!.start, people: group.reduce((sum, b) => sum + b.people, 0) });
  }
  return { buckets, minutes: 15 * factor };
}
