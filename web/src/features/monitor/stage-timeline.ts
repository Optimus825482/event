// Aşama zaman çizgisi: planlama alt aşamaları ve etkinlik durumu geçmişinden saf hesap. `now` parametredir.
// "Aşamada bekleme" süresinin tek kaynağı burasıdır; ekranlar süreyi yeniden hesaplamaz.
import { EVENT_STATUSES, type EventStatus } from "@/domain/event-status";
import { PLANNING_STAGES, STAGE_LABELS, STAGE_RULES, type PlanningStage } from "@/domain/planning-stage";
import type { StageSegment } from "@/domain/stage-segment";
import { DEPARTMENT_LABELS, type Department } from "@/features/auth/departments";
import { EVENT_STATUS_LABELS } from "@/features/events/labels";
import { ATTENTION_THRESHOLDS } from "./attention";

export type StageTimeline = { planning: StageSegment[]; status: StageSegment[] };

export type PlanningTransitionInput = { from: PlanningStage; to: PlanningStage; at: Date; actorName?: string | null };
export type StatusTransitionInput = { from: EventStatus; to: EventStatus; at: Date; actorName?: string | null };

const MINUTE_MS = 60_000;
const DAY_MINUTES = 24 * 60;

/** İleri akış sırası; `cancelled` bunun dışında, yalnızca son parça olarak gelir. */
const STATUS_FLOW = EVENT_STATUSES.filter((s): s is Exclude<EventStatus, "cancelled"> => s !== "cancelled");

const minutesBetween = (from: Date, to: Date) => Math.max(0, Math.floor((to.getTime() - from.getTime()) / MINUTE_MS));
const byTime = <T extends { at: Date }>(rows: readonly T[]) => [...rows].sort((a, b) => a.at.getTime() - b.at.getTime());

type Visit<K extends string> = { key: K; enteredAt: Date | null; actorName: string | null };

/** Parçaların `leftAt`/süre/durum alanlarını, sıradaki parçanın başlangıcından türetir. */
function finish<K extends string>(
  axis: StageSegment["axis"],
  visits: readonly Visit<K>[],
  currentIndex: number,
  now: Date,
  describe: (key: K) => { label: string; department: Department | null },
): StageSegment[] {
  return visits.map((v, i) => {
    const state: StageSegment["state"] = i < currentIndex ? "done" : i === currentIndex ? "current" : "pending";
    const next = visits[i + 1];
    const leftAt = state === "done" && next ? next.enteredAt : null;
    let durationMinutes: number | null = null;
    if (v.enteredAt) {
      if (state === "current") durationMinutes = minutesBetween(v.enteredAt, now);
      else if (state === "done" && leftAt) durationMinutes = minutesBetween(v.enteredAt, leftAt);
    }
    return {
      axis,
      key: v.key,
      ...describe(v.key),
      enteredAt: v.enteredAt ? v.enteredAt.toISOString() : null,
      leftAt: leftAt ? leftAt.toISOString() : null,
      durationMinutes,
      actorName: v.actorName,
      state,
    };
  });
}

function planningAxis(input: Parameters<typeof buildStageTimeline>[0]): StageSegment[] {
  const transitions = byTime(input.planningTransitions);
  const currentIndex = PLANNING_STAGES.indexOf(input.stage);
  const visits: Visit<PlanningStage>[] = PLANNING_STAGES.map((key, i) => {
    if (key === "defined") return { key, enteredAt: input.createdAt, actorName: null };
    const last = transitions.filter((t) => t.to === key).at(-1);
    if (last) return { key, enteredAt: last.at, actorName: last.actorName ?? null };
    // Kayıt yoksa yalnızca mevcut aşamanın bilinen son geçiş zamanı kullanılır.
    return { key, enteredAt: i === currentIndex ? input.stageChangedAt : null, actorName: null };
  }).map((v, i) => {
    // Geri alınmış (yeniden bekleyen) aşama eski girişini taşımaz.
    return i > currentIndex ? { ...v, enteredAt: null, actorName: null } : v;
  });
  return finish("planning", visits, currentIndex, input.now, (key) => ({
    label: STAGE_LABELS[key],
    department: key === "defined" ? null : STAGE_RULES[key].department,
  }));
}

function statusAxis(input: Parameters<typeof buildStageTimeline>[0]): StageSegment[] {
  const transitions = byTime(input.statusTransitions);
  const describe = (key: EventStatus) => ({ label: EVENT_STATUS_LABELS[key], department: null });
  const visits: Visit<EventStatus>[] = [];

  if (transitions.length === 0) {
    // Geçmiş kaydı yok: taslak yaratılıştan beri bilinir; diğer durumların başlangıcı bilinmez.
    const flowIndex = STATUS_FLOW.findIndex((s) => s === input.status);
    if (input.status === "cancelled") {
      visits.push({ key: "cancelled", enteredAt: null, actorName: null });
      return finish("status", visits, 0, input.now, describe);
    }
    STATUS_FLOW.forEach((key) => {
      visits.push({ key, enteredAt: key === "draft" ? input.createdAt : null, actorName: null });
    });
    return finish("status", visits, flowIndex, input.now, describe);
  }

  // Kayıtlı geçişler: her geçiş yeni bir ziyarettir (geri dönüşler "Taslak" gibi tekrar eden parça üretir).
  const first = transitions[0]!;
  const startIndex = STATUS_FLOW.findIndex((s) => s === first.from);
  if (first.from !== "draft" && startIndex > 0) {
    // Özellikten önce yaratılmış etkinlik: ilk kaydın öncesindeki ileri durumlar bilinmez.
    STATUS_FLOW.slice(0, startIndex).forEach((key) =>
      visits.push({ key, enteredAt: key === "draft" ? input.createdAt : null, actorName: null }),
    );
  }
  visits.push({ key: first.from, enteredAt: first.from === "draft" ? input.createdAt : null, actorName: null });
  for (const t of transitions) visits.push({ key: t.to, enteredAt: t.at, actorName: t.actorName ?? null });

  const currentIndex = visits.length - 1;
  const last = visits[currentIndex]!.key;
  if (last !== "cancelled" && last !== "completed") {
    // Henüz ulaşılmamış ileri durumlar bekleyen olarak sıralanır.
    const from = STATUS_FLOW.findIndex((s) => s === last);
    STATUS_FLOW.slice(from + 1).forEach((key) => visits.push({ key, enteredAt: null, actorName: null }));
  }
  return finish("status", visits, currentIndex, input.now, describe);
}

export function buildStageTimeline(input: {
  createdAt: Date;
  now: Date;
  stage: PlanningStage;
  status: EventStatus;
  stageChangedAt: Date | null;
  planningTransitions: readonly PlanningTransitionInput[];
  statusTransitions: readonly StatusTransitionInput[];
}): StageTimeline {
  return { planning: planningAxis(input), status: statusAxis(input) };
}

/**
 * "Aşamada bekliyor" uyarısı yalnızca satıştan önce ve etkinlik bitmemişken geçerlidir (`attention.ts` ile aynı kapı).
 * Planlama rozeti ve departman satırları bu tek koşulu kullanır.
 */
export function stageStallApplies(timeline: StageTimeline): boolean {
  const stage = timeline.planning.find((s) => s.state === "current");
  const status = timeline.status.find((s) => s.state === "current");
  if (!stage || !status) return false;
  if (status.key === "completed" || status.key === "cancelled") return false;
  return PLANNING_STAGES.indexOf(stage.key as PlanningStage) < PLANNING_STAGES.indexOf("on_sale");
}

export type DepartmentRow = {
  department: Department;
  label: string;
  /** Ulaşılmış (tamamlanan ya da mevcut) aşama sayısı. */
  done: number;
  pending: StageSegment[];
  overdue: boolean;
};

/**
 * Departman hazırlığı. `overdue`: departmanın bekleyen ilk aşaması mevcut aşamadan hemen sonraki ise ve mevcut
 * aşama `ATTENTION_THRESHOLDS.stageStallDays` günden uzun süredir bekliyorsa.
 */
export function departmentRows(timeline: StageTimeline, now: Date): DepartmentRow[] {
  const segments = timeline.planning;
  const currentIndex = segments.findIndex((s) => s.state === "current");
  const current = currentIndex >= 0 ? segments[currentIndex]! : null;
  const stalledMinutes = current?.enteredAt ? minutesBetween(new Date(current.enteredAt), now) : null;
  const stalled = stageStallApplies(timeline) && stalledMinutes !== null && stalledMinutes > ATTENTION_THRESHOLDS.stageStallDays * DAY_MINUTES;

  const order: Department[] = [];
  for (const s of segments) if (s.department && !order.includes(s.department)) order.push(s.department);
  return order.map((department) => {
    const own = segments.filter((s) => s.department === department);
    const pending = own.filter((s) => s.state === "pending");
    const nextAfterCurrent = currentIndex >= 0 ? segments[currentIndex + 1] : undefined;
    return {
      department,
      label: DEPARTMENT_LABELS[department],
      done: own.length - pending.length,
      pending,
      overdue: stalled && pending[0] !== undefined && pending[0] === nextAfterCurrent,
    };
  });
}
