import { describe, expect, it } from "vitest";
import { renderMonitorReportPdf } from "@/features/monitor/report-pdf";
import { legacyReport, lossReport, reportFixture } from "../../helpers/monitor-report-fixture";

const magic = (bytes: Uint8Array) => new TextDecoder().decode(bytes.slice(0, 5));

describe("renderMonitorReportPdf", () => {
  it("kesin rapordan PDF üretir", async () => {
    const bytes = await renderMonitorReportPdf(reportFixture());
    expect(magic(bytes)).toBe("%PDF-");
    expect(bytes.byteLength).toBeGreaterThan(3000);
  });

  it("ara rapordan PDF üretir", async () => {
    const bytes = await renderMonitorReportPdf(reportFixture({ kind: "interim" }));
    expect(magic(bytes)).toBe("%PDF-");
  });

  it("eski arşivle (bütün isteğe bağlı bölümler null) çökmeden üretir", async () => {
    const bytes = await renderMonitorReportPdf(legacyReport());
    expect(magic(bytes)).toBe("%PDF-");
    expect(bytes.byteLength).toBeGreaterThan(1000);
  });

  it("zarar ve yedi haneli tutarlarla üretir", async () => {
    expect(magic(await renderMonitorReportPdf(lossReport()))).toBe("%PDF-");
  });

  it("uç veriyle üretir: 120 karakterli ad, sıfır katılım, 60 kapı dilimi, 30 aşama parçası, boş listeler", async () => {
    const start = Date.parse("2026-12-04T17:00:00Z");
    const bytes = await renderMonitorReportPdf(
      reportFixture({
        event: { id: "x", name: "Çok Uzun Etkinlik Adı ".repeat(6).slice(0, 120), startsAt: "2026-12-04T17:00:00.000Z", venueName: null, currency: "TRY" },
        attendance: { expected: 0, checkedIn: 0, noShow: 0, rate: null },
        summary: { ticketsSold: 0, capacity: 0, occupancyRate: null, incomeActual: "0.00", expenseActual: "0.00", netActual: "0.00", netEstimated: "0.00" },
        gateFlow: Array.from({ length: 60 }, (_, i) => ({ start: new Date(start + i * 900_000).toISOString(), people: i % 7 })),
        stageDurations: Array.from({ length: 30 }, (_, i) => ({
          axis: i < 15 ? ("planning" as const) : ("status" as const),
          key: `k${i}`,
          label: `Aşama ${i}`,
          enteredAt: null,
          leftAt: null,
          durationMinutes: i === 3 ? null : i * 90,
          department: null,
          actorName: null,
          state: "done" as const,
        })),
        sales: { byCategory: [], channels: [] },
        profitLoss: { income: [], expense: [], net: "0.00" },
        budgetVariance: [],
        floor: { canvas: { width: 800, height: 600 }, tables: [] },
      }),
    );
    expect(magic(bytes)).toBe("%PDF-");
  });
});
