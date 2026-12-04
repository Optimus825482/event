// "Dikkat" kuralları (saf): bir etkinliğin rakamlarından sahibin bakması gereken kısa listeyi üretir.
import type { EventStatus } from "@/domain/event-status";
import { PLANNING_STAGES, STAGE_LABELS, type PlanningStage } from "@/domain/planning-stage";
import { toCents } from "@/features/archive/money";
import { FINANCE_CATEGORY_LABELS } from "@/features/finance/constants";
import type { CategoryLine } from "@/features/finance/metrics";
import type { OmsTab } from "./constants";
import { entryRate } from "./gate-flow";

/** Tüm eşikler burada; sahibin rakamlarıyla değiştirilecek başlangıç değerleri (tasarım §9). */
export const ATTENTION_THRESHOLDS = {
  /** Satış hızı (gerçekleşen/hedef, 0..1) bunun altına inince uyarı verir. */
  salesPaceWarning: 0.85,
  /** Satış hızı (gerçekleşen/hedef, 0..1) bunun altına inince kritik olur. */
  salesPaceCritical: 0.7,
  /** Satış hâlâ açılmadıysa, etkinliğe bu kadar günden az kalınca kritik olur (birim: gün). */
  onSaleDeadlineDays: 14,
  /** Satış öncesi bir aşamada bu günden uzun beklenirse uyarı verir (birim: gün). */
  stageStallDays: 7,
  /** Gerçekleşen gider tahmini bu oranı aşınca uyarı verir (0.1 = %10). */
  expenseOverrunRatio: 0.1,
  /** Etkinliğe bu günden az kalıp hâlâ personel atanmamış nokta varsa uyarı verir (birim: gün). */
  unassignedPointsDays: 3,
  /** Giriş oranı, etkinlik başladıktan bu süre geçince kontrol edilir (birim: dakika). */
  liveEntryCheckMinutes: 60,
  /** Gelenlerin beklenene oranı (0..1) bunun altındaysa uyarı verir. */
  liveEntryRateWarning: 0.5,
} as const;

export type AttentionThresholds = { [K in keyof typeof ATTENTION_THRESHOLDS]: number };

export type AttentionLevel = "warning" | "critical";
export type AttentionCode =
  | "sales_pace" | "on_sale_late" | "stage_stalled" | "loss"
  | "profit_below_target" | "expense_overrun" | "unassigned_points" | "low_entry_rate";
export type AttentionItem = { code: AttentionCode; level: AttentionLevel; message: string; tab: OmsTab };

export type AttentionInput = {
  now: Date;
  startsAt: Date;
  status: EventStatus;
  stage: PlanningStage;
  /** Veritabanı sütunu boş olabilir; boşsa "aşama takıldı" kuralı atlanır. */
  stageChangedAt: Date | null;
  /** Gerçekleşen/hedef satış hızı (0..1); hesaplanamıyorsa `null`. */
  salesPace: number | null;
  estimatedNet: string;
  targetProfit: string;
  expenseByCategory: readonly CategoryLine[];
  unassignedPoints: number;
  entry: { arrived: number; expected: number };
};

const DAY_MS = 86_400_000;
const MINUTE_MS = 60_000;
const ZERO = BigInt(0);
const TWO = BigInt(2);
const HUNDRED = BigInt(100);
const RATIO_SCALE = BigInt(10_000);
const BEFORE_SALE = PLANNING_STAGES.indexOf("on_sale");

const percent = (ratio: number) => Math.round(ratio * 100);

/** Sınıra "tam eşit" değil, kesin aşım (kuruş, tamsayı hesap): actual > estimated × (1 + ratio). */
function overrunPercent(line: CategoryLine, ratio: number): number | null {
  if (line.variance === null) return null;
  const estimated = toCents(line.estimated);
  const actual = toCents(line.actual);
  if (estimated <= ZERO) return null;
  const ratioScaled = BigInt(Math.round(ratio * Number(RATIO_SCALE)));
  if (actual * RATIO_SCALE <= estimated * (RATIO_SCALE + ratioScaled)) return null;
  // (actual − estimated) / estimated × 100, tamsayıya yuvarlanmış.
  return Number(((actual - estimated) * HUNDRED * TWO + estimated) / (TWO * estimated));
}

export function evaluateAttention(input: AttentionInput, thresholds: AttentionThresholds = ATTENTION_THRESHOLDS): AttentionItem[] {
  if (input.status === "completed" || input.status === "cancelled") return [];

  const t = thresholds;
  const nowMs = input.now.getTime();
  const untilStartMs = input.startsAt.getTime() - nowMs;
  const daysToStart = untilStartMs / DAY_MS;
  const beforeSale = PLANNING_STAGES.indexOf(input.stage) < BEFORE_SALE;
  const critical: AttentionItem[] = [];
  const warning: AttentionItem[] = [];

  if (input.stage === "on_sale" && input.salesPace !== null) {
    const message = `Satış hızı hedefin %${percent(input.salesPace)}'i`;
    if (input.salesPace < t.salesPaceCritical) critical.push({ code: "sales_pace", level: "critical", message, tab: "finans" });
    else if (input.salesPace < t.salesPaceWarning) warning.push({ code: "sales_pace", level: "warning", message, tab: "finans" });
  }

  if (beforeSale && input.status !== "active" && daysToStart < t.onSaleDeadlineDays) {
    const days = Math.max(0, Math.ceil(daysToStart));
    critical.push({ code: "on_sale_late", level: "critical", message: `Etkinliğe ${days} gün kaldı, satış açılmadı`, tab: "asamalar" });
  }

  if (beforeSale && input.stageChangedAt !== null) {
    const stalledDays = (nowMs - input.stageChangedAt.getTime()) / DAY_MS;
    if (stalledDays > t.stageStallDays) {
      warning.push({
        code: "stage_stalled", level: "warning", tab: "asamalar",
        message: `"${STAGE_LABELS[input.stage]}" aşamasında ${Math.floor(stalledDays)} gündür bekleniyor`,
      });
    }
  }

  const net = toCents(input.estimatedNet);
  const target = toCents(input.targetProfit);
  if (net < ZERO) {
    critical.push({ code: "loss", level: "critical", message: "Tahmini zarar", tab: "finans" });
  } else if (target > ZERO && net < target) {
    warning.push({ code: "profit_below_target", level: "warning", message: "Tahmini kâr hedefin altında", tab: "finans" });
  }

  for (const line of input.expenseByCategory) {
    const over = overrunPercent(line, t.expenseOverrunRatio);
    if (over === null) continue;
    warning.push({
      code: "expense_overrun", level: "warning", tab: "finans",
      message: `${FINANCE_CATEGORY_LABELS[line.category]} tahmini %${over} aştı`,
    });
  }

  if (untilStartMs >= 0 && daysToStart < t.unassignedPointsDays && input.unassignedPoints > 0) {
    warning.push({
      code: "unassigned_points", level: "warning", tab: "asamalar",
      message: `${input.unassignedPoints} görev noktasına personel atanmadı`,
    });
  }

  if (input.status === "active" && nowMs >= input.startsAt.getTime() + t.liveEntryCheckMinutes * MINUTE_MS) {
    const rate = entryRate(input.entry);
    if (rate !== null && rate < t.liveEntryRateWarning) {
      warning.push({ code: "low_entry_rate", level: "warning", message: `Giriş oranı %${percent(rate)}`, tab: "ozet" });
    }
  }

  return [...critical, ...warning];
}
