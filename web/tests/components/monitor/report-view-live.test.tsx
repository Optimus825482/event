// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { cloneElement, type ReactElement } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ReportContent, ReportView } from "@/features/monitor/components/report-view";
import { reportFixture } from "../../helpers/monitor-report-fixture";

vi.mock("recharts", async (importOriginal) => {
  const actual = await importOriginal<typeof import("recharts")>();
  return { ...actual, ResponsiveContainer: ({ children }: { children: ReactElement<{ width?: number; height?: number }> }) => cloneElement(children, { width: 343, height: 300 }) };
});

let current: { lastUpdatedAt: string | null } = { lastUpdatedAt: "t0" };
vi.mock("@/features/monitor/components/monitor-event-provider", () => ({ useEventMonitor: () => current }));

const ID = "6f1c2d3e-4a5b-4c6d-8e7f-0a1b2c3d4e5f";
let jsonCalls = 0;
let pdfCalls = 0;
let jsonMode: "ok" | "fail" | "404" | "401" = "ok";
let kind: "final" | "interim" = "interim";

function renderView() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const view = (n: number) => (
    <QueryClientProvider client={client}>
      <ReportView key="v" eventId={ID} />
      <i hidden>{n}</i>
    </QueryClientProvider>
  );
  const r = render(view(0));
  return { ...r, bump: (ts: string) => { current = { lastUpdatedAt: ts }; r.rerender(view(Math.random())); } };
}

const flush = () => act(async () => { await vi.advanceTimersByTimeAsync(0); });
const advance = (ms: number) => act(async () => { await vi.advanceTimersByTimeAsync(ms); });

beforeEach(() => {
  vi.useFakeTimers();
  current = { lastUpdatedAt: "t0" };
  jsonCalls = 0;
  pdfCalls = 0;
  jsonMode = "ok";
  kind = "interim";
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string) => {
      if (String(url).endsWith("report.pdf")) {
        pdfCalls++;
        return new Response(new Blob(["%PDF-1.4"]), { status: 200 });
      }
      jsonCalls++;
      if (jsonMode === "fail") return new Response(JSON.stringify({ message: "x" }), { status: 500 });
      if (jsonMode === "404") return new Response(JSON.stringify({ message: "yok" }), { status: 404 });
      if (jsonMode === "401") return new Response("{}", { status: 401 });
      return new Response(JSON.stringify(reportFixture({ kind, generatedAt: new Date(Date.now()).toISOString(), event: { ...reportFixture().event, id: ID } })), { status: 200 });
    }),
  );
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("ReportView yenileme politikası", () => {
  it("30 canlı güncelleme 60 sn içinde yalnızca bir ek JSON çekimi; PDF yeniden çekilmez; düğme açık kalır", async () => {
    const v = renderView();
    await flush();
    expect(jsonCalls).toBe(1);
    expect(pdfCalls).toBe(1);
    jsonCalls = 0;
    pdfCalls = 0;
    for (let i = 0; i < 30; i++) {
      v.bump(`u${i}`);
      await advance(2000 - 1);
      expect(screen.getByRole("button", { name: "PDF paylaş" })).toBeEnabled();
    }
    await advance(1000);
    expect(jsonCalls).toBe(1);
    expect(pdfCalls).toBe(0);
  });

  it("5 dakika sonra tek arka plan PDF tazelemesi", async () => {
    const v = renderView();
    await flush();
    v.bump("a");
    await advance(61_000);
    pdfCalls = 0;
    await advance(5 * 60_000);
    expect(pdfCalls).toBe(1);
    expect(screen.getByRole("button", { name: "PDF paylaş" })).toBeEnabled();
  });

  it("kesin rapor canlı güncellemede yeniden çekilmez", async () => {
    kind = "final";
    const v = renderView();
    await flush();
    jsonCalls = 0;
    v.bump("x");
    await advance(120_000);
    expect(jsonCalls).toBe(0);
  });

  it("'Yenile' düğmesi hemen çeker", async () => {
    renderView();
    await flush();
    jsonCalls = 0;
    fireEvent.click(screen.getByRole("button", { name: "Yenile" }));
    await flush();
    expect(jsonCalls).toBe(1);
  });
});

describe("ReportView durumları", () => {
  it("yükleniyor", () => {
    renderView();
    expect(screen.getByRole("status")).toHaveTextContent("Rapor yükleniyor");
  });

  it("veri yokken hata: tam sayfa hata ve 'Yeniden dene' yeniden çeker", async () => {
    jsonMode = "fail";
    renderView();
    await advance(2000);
    expect(screen.getByRole("alert")).toHaveTextContent("Rapor yüklenemedi");
    jsonMode = "ok";
    jsonCalls = 0;
    fireEvent.click(screen.getByRole("button", { name: "Yeniden dene" }));
    await flush();
    expect(jsonCalls).toBe(1);
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("Yılbaşı Galası");
  });

  it("veri varken arka plan hatası raporu silmez, not düşer", async () => {
    renderView();
    await flush();
    jsonMode = "fail";
    fireEvent.click(screen.getByRole("button", { name: "Yenile" }));
    await advance(2000);
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("Yılbaşı Galası");
    expect(screen.getByText(/Güncellenemedi, son başarılı: \d\d:\d\d/)).toBeInTheDocument();
  });

  it("404: bulunamadı", async () => {
    jsonMode = "404";
    renderView();
    await flush();
    expect(screen.getByText("Etkinlik bulunamadı")).toBeInTheDocument();
  });

  it("401: girişe yönlendirir", async () => {
    const assign = vi.fn();
    vi.stubGlobal("location", { ...window.location, assign, pathname: "/oms/e/x/rapor" });
    jsonMode = "401";
    renderView();
    await flush();
    expect(assign).toHaveBeenCalledWith(`/login?next=${encodeURIComponent("/oms/e/x/rapor")}`);
  });
});

describe("tahmin kayıtlı değil", () => {
  it("estimatesAvailable false: tahmini rakamlar yerine 'Tahmin kayıtlı değil'", () => {
    cleanup();
    render(<ReportContent report={reportFixture({ finance: { estimatesAvailable: false } })} />);
    expect(screen.getAllByText(/Tahmin kayıtlı değil/).length).toBeGreaterThan(0);
    expect(screen.queryByText(/Tahmini ₺/)).toBeNull();
    expect(screen.queryByText("₺500.000,00")).toBeNull();
  });
  it("yoksa (varsayılan) tahminler gösterilir", () => {
    render(<ReportContent report={reportFixture()} />);
    expect(screen.queryByText(/Tahmin kayıtlı değil/)).toBeNull();
    expect(screen.getAllByText(/₺500\.000,00/).length).toBeGreaterThan(0);
  });
});
