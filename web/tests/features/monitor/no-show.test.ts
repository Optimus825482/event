import { describe, expect, it } from "vitest";
import { projectNoShow } from "@/features/monitor/no-show";

describe("no-show", () => {
  it("geçmiş oranla", () => expect(projectNoShow({ expected: 100, arrived: 60, historicalRate: 0.1 })).toEqual({ notArrived: 40, historicalRate: 0.1, projected: 10 }));
  it("geçmiş yok", () => expect(projectNoShow({ expected: 10, arrived: 12, historicalRate: null })).toEqual({ notArrived: 0, historicalRate: null, projected: null }));
  it("geçmiş oran 0 ise beklenti 0 (null değil)", () => expect(projectNoShow({ expected: 50, arrived: 10, historicalRate: 0 }).projected).toBe(0));
  it("tahmin gelmeyenden fazla olamaz", () => expect(projectNoShow({ expected: 100, arrived: 95, historicalRate: 0.5 }).projected).toBe(5));
  it("beklenen 0", () => expect(projectNoShow({ expected: 0, arrived: 0, historicalRate: 0.2 })).toEqual({ notArrived: 0, historicalRate: 0.2, projected: 0 }));
});
