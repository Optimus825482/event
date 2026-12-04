// Hazırlık (saf): planlama aşaması ilerlemesi ve personel hazırlığı tipi.
import { PLANNING_STAGES, type PlanningStage } from "@/domain/planning-stage";

export type StaffingReadiness = {
  servicePoints: number;
  staffedPoints: number;
  unassignedPoints: number;
  requiredStaff: number;
  assignedStaff: number;
};

export function planningProgress(stage: PlanningStage): { reached: number; total: number } {
  return { reached: PLANNING_STAGES.indexOf(stage) + 1, total: PLANNING_STAGES.length };
}
