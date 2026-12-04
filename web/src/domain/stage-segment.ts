import type { Department } from "../features/auth/departments";

/** Zaman çizgisi ekseni: planlama alt aşamaları ya da etkinlik durumu. */
export type StageAxis = "planning" | "status";

/**
 * Bir etkinliğin yaşam çizgisinde tek parça (bir aşamada ya da durumda geçen süre). Zamanlar ISO dizgedir.
 * Bilinmeyen zaman `null`'dır; süre hiçbir zaman tahmin edilmez.
 */
export type StageSegment = {
  axis: StageAxis;
  /** Planlama ekseninde `PlanningStage`, durum ekseninde `EventStatus`. */
  key: string;
  label: string;
  enteredAt: string | null;
  /** Sonraki parçanın başlangıcı; açık (mevcut) ya da bilinmeyen parçada null. */
  leftAt: string | null;
  durationMinutes: number | null;
  /** Aşamayı geçirmekten sorumlu departman; durum ekseninde ve `defined`'da null. */
  department: Department | null;
  /** Bu parçaya geçişi yapan kullanıcının adı; bilinmiyorsa (sistem, eski kayıt, silinmiş kullanıcı) null. */
  actorName: string | null;
  state: "done" | "current" | "pending";
};
