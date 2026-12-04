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

import { isValidElement, type ReactNode } from "react";
import { ReportDocument } from "@/features/monitor/report-pdf";

/** Saf işlev bileşenlerini açıp belge ağacındaki bütün metinleri toplar. */
function texts(node: ReactNode, out: string[] = []): string[] {
  if (node === null || node === undefined || typeof node === "boolean") return out;
  if (typeof node === "string" || typeof node === "number") {
    out.push(String(node));
    return out;
  }
  if (Array.isArray(node)) {
    node.forEach((n) => texts(n, out));
    return out;
  }
  if (isValidElement(node)) {
    const { type, props } = node as { type: unknown; props: { children?: ReactNode } };
    if (typeof type === "function") return texts((type as (p: unknown) => ReactNode)(props), out);
    return texts(props.children, out);
  }
  return out;
}

describe("PDF: tahmin kayıtlı değil", () => {
  it("estimatesAvailable false: tahmini rakamlar basılmaz, açık not basılır", () => {
    const all = texts(<ReportDocument report={reportFixture({ finance: { estimatesAvailable: false } })} />).join("");
    expect(all).toContain("Tahmin kayıtlı değil");
    expect(all).not.toMatch(/(?<![d.])500.000,00 TRY/);
    expect(all).not.toMatch(/Tahmini \d/);
  });

  it("varsayılan: tahmini net basılır", () => {
    const all = texts(<ReportDocument report={reportFixture()} />).join("");
    expect(all).toMatch(/(?<![d.])500.000,00 TRY/);
    expect(all).not.toContain("Tahmin kayıtlı değil");
  });

  it("300 kapı dilimi birleştirilir ve dilim uzunluğu yazılır", () => {
    const start = Date.parse("2026-12-04T17:00:00Z");
    const flow = Array.from({ length: 800 }, (_, i) => ({ start: new Date(start + i * 900_000).toISOString(), people: 1 }));
    const all = texts(<ReportDocument report={reportFixture({ gateFlow: flow })} />).join("");
    expect(all).toContain("Dilim: 60 dk");
  });
});
