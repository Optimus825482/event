import { describe, expect, it } from "vitest";
import { PLANNING_STAGES } from "@/domain/planning-stage";
import { planningProgress } from "@/features/monitor/readiness";

describe("readiness", () => {
  it("aşama ilerlemesi", () => {
    expect(planningProgress("defined")).toEqual({ reached: 1, total: 8 });
    expect(planningProgress("priced")).toEqual({ reached: 6, total: 8 });
  });
  it("her aşama sırasıyla artar, toplam aşama sayısına eşit", () => {
    PLANNING_STAGES.forEach((s, i) => expect(planningProgress(s)).toEqual({ reached: i + 1, total: PLANNING_STAGES.length }));
    expect(PLANNING_STAGES.length).toBe(8);
  });
});
