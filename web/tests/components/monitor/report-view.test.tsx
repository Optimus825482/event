// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { cloneElement, type ReactElement } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ReportContent } from "@/features/monitor/components/report-view";
import { legacyReport, lossReport, reportFixture } from "../../helpers/monitor-report-fixture";

vi.mock("recharts", async (importOriginal) => {
  const actual = await importOriginal<typeof import("recharts")>();
  return { ...actual, ResponsiveContainer: ({ children }: { children: ReactElement<{ width?: number; height?: number }> }) => cloneElement(children, { width: 343, height: 300 }) };
});
vi.mock("@/features/monitor/components/share-report-button", () => ({ ShareReportButton: () => <button type="button">PDF paylaş</button> }));

afterEach(cleanup);

describe("ReportContent", () => {
  it("kesin rapor: rozet, ad, bölümler; ara rapor notu yok", () => {
    render(<ReportContent report={reportFixture()} />);
    expect(screen.getByText("Kesin rapor")).toBeInTheDocument();
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("Yılbaşı Galası");
    expect(screen.queryByRole("note")).toBeNull();
    for (const name of ["Özet", "Satış ve kanallar", "Salon ve katılım", "Finans", "Aşama süreleri"]) {
      expect(screen.getByRole("region", { name })).toBeInTheDocument();
    }
    expect(screen.getByText("PDF paylaş")).toBeInTheDocument();
  });

  it("ara rapor: 'Ara rapor' rozeti ve rakamların değişebileceği not", () => {
    render(<ReportContent report={reportFixture({ kind: "interim" })} />);
    expect(screen.getByText("Ara rapor")).toBeInTheDocument();
    expect(screen.getByRole("note")).toHaveTextContent(/ara değerdir ve etkinlik sürdükçe değişebilir/);
  });

  it("eski arşiv: null bölümler 'Kayıt yok' der, çökmez", () => {
    render(<ReportContent report={legacyReport()} />);
    expect(screen.getAllByText("Kayıt yok").length).toBeGreaterThanOrEqual(4);
    expect(screen.getByRole("region", { name: "Aşama süreleri" })).toHaveTextContent("Kayıt yok");
  });

  it("zarar: negatif net ayrışır, yedi haneli tutar tam yazılır", () => {
    render(<ReportContent report={lossReport()} />);
    expect(screen.getAllByText("-₺8.641.976,21").length).toBeGreaterThan(0);
    expect(screen.getByText("₺9.876.543,21")).toBeInTheDocument();
  });

  it("sıfır katılım ve 120 karakterli ad", () => {
    const name = "A".repeat(120);
    render(
      <ReportContent
        report={reportFixture({
          event: { ...reportFixture().event, name },
          attendance: { expected: 0, checkedIn: 0, noShow: 0, rate: null },
          summary: { ...reportFixture().summary, occupancyRate: null },
        })}
      />,
    );
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent(name);
    expect(screen.getAllByText("—").length).toBeGreaterThan(0);
  });

  it("60 kapı dilimi ve 30 aşama parçası çizilir", () => {
    const start = Date.parse("2026-12-04T17:00:00Z");
    render(
      <ReportContent
        report={reportFixture({
          gateFlow: Array.from({ length: 60 }, (_, i) => ({ start: new Date(start + i * 900_000).toISOString(), people: i })),
          stageDurations: Array.from({ length: 30 }, (_, i) => ({
            axis: "planning" as const, key: `k${i}`, label: `Aşama ${i}`, enteredAt: null, leftAt: null, durationMinutes: i * 10, department: null, actorName: null, state: "done" as const,
          })),
        })}
      />,
    );
    expect(screen.getByRole("list", { name: "15 dakikalık kapı girişleri" }).children).toHaveLength(60);
    expect(screen.getByText("Aşama 29")).toBeInTheDocument();
  });
});
