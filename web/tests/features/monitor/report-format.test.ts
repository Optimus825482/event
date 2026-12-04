import { describe, expect, it } from "vitest";
import { estimatesAvailable, fitGateFlow } from "@/features/monitor/report-format";

const slots = (n: number) => Array.from({ length: n }, (_, i) => ({ start: new Date(Date.UTC(2026, 11, 4, 17) + i * 900_000).toISOString(), people: 1 }));

describe("fitGateFlow", () => {
  it("sığıyorsa olduğu gibi, 15 dk", () => {
    const r = fitGateFlow(slots(60), 100);
    expect(r.buckets).toHaveLength(60);
    expect(r.minutes).toBe(15);
  });
  it("300 dilim 100'e sığmaz: 60 dk'lık dilimlere birleşir, toplam korunur", () => {
    const r = fitGateFlow(slots(300), 100);
    expect(r.minutes).toBe(60);
    expect(r.buckets).toHaveLength(75);
    expect(r.buckets.reduce((s, b) => s + b.people, 0)).toBe(300);
    expect(r.buckets[0]!.people).toBe(4);
  });
  it("boş akış çökmez", () => expect(fitGateFlow([], 10)).toEqual({ buckets: [], minutes: 15 }));
});

describe("estimatesAvailable", () => {
  it("yoksa true, false ise false", () => {
    expect(estimatesAvailable({})).toBe(true);
    expect(estimatesAvailable({ finance: { estimatesAvailable: false } })).toBe(false);
  });
});
