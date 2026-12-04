import { beforeEach, describe, expect, it, vi } from "vitest";
import { ownerActor } from "../../helpers/actors";
import { reportFixture } from "../../helpers/monitor-report-fixture";

const mocks = vi.hoisted(() => ({ monitorActorFromRequest: vi.fn(), getMonitorReport: vi.fn() }));

vi.mock("@/features/monitor/access", () => ({ monitorActorFromRequest: mocks.monitorActorFromRequest }));
const render = vi.hoisted(() => ({ fail: false }));
vi.mock("@/features/monitor/report-pdf", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/features/monitor/report-pdf")>();
  return { ...actual, renderMonitorReportPdf: (r: Parameters<typeof actual.renderMonitorReportPdf>[0]) => (render.fail ? Promise.reject(new Error("render")) : actual.renderMonitorReportPdf(r)) };
});
vi.mock("@/features/monitor/report", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/features/monitor/report")>()),
  getMonitorReport: mocks.getMonitorReport,
}));

import { db } from "@/db/client";
import { GET } from "@/app/api/oms/events/[eventId]/report.pdf/route";
import { ForbiddenError } from "@/features/auth/errors";
import { DomainError } from "@/lib/action";

const ID = "6f1c2d3e-4a5b-4c6d-8e7f-0a1b2c3d4e5f";
const call = (eventId: string) => GET(new Request("http://x"), { params: Promise.resolve({ eventId }) });

beforeEach(() => {
  vi.clearAllMocks();
  mocks.monitorActorFromRequest.mockResolvedValue(ownerActor());
});

describe("GET /api/oms/events/[eventId]/report.pdf", () => {
  it("bozuk uuid → 404", async () => {
    const res = await call("abc");
    expect(res.status).toBe(404);
    expect(mocks.getMonitorReport).not.toHaveBeenCalled();
  });

  it("200: PDF, %PDF başlığı, no-store, ASCII + filename* içeren Content-Disposition", async () => {
    const actor = ownerActor();
    mocks.monitorActorFromRequest.mockResolvedValue(actor);
    const report = reportFixture({ event: { id: ID, name: "Yılbaşı Galası", startsAt: "2026-12-04T17:00:00.000Z", venueName: null, currency: "TRY" } });
    mocks.getMonitorReport.mockResolvedValue(report);
    const res = await call(ID);
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toBe("application/pdf");
    expect(res.headers.get("cache-control")).toBe("no-store");
    const bytes = new Uint8Array(await res.arrayBuffer());
    expect(new TextDecoder().decode(bytes.slice(0, 5))).toBe("%PDF-");
    const cd = res.headers.get("content-disposition") ?? "";
    expect(cd).toContain('filename="rapor-yilbasi-galasi-2026-12-04.pdf"');
    expect(cd).toContain("filename*=UTF-8''rapor-yilbasi-galasi-2026-12-04.pdf");
    expect(cd).toMatch(/^inline;/);
    expect(mocks.getMonitorReport).toHaveBeenCalledWith(db, actor, ID);
  });

  it("Türkçe karakterli ad gerekirse filename* ile kodlanır, filename ASCII kalır", async () => {
    mocks.getMonitorReport.mockResolvedValue(reportFixture({ kind: "interim" }));
    const cd = (await call(ID)).headers.get("content-disposition") ?? "";
    expect(cd).toMatch(/^inline; filename="[\x20-\x7e]+"; filename\*=UTF-8''/);
    expect(cd).toContain("ara-rapor-");
  });

  it("not_found (olmayan ya da demo) → 404", async () => {
    mocks.getMonitorReport.mockRejectedValue(new DomainError("not_found", "x"));
    expect((await call(ID)).status).toBe(404);
  });

  it("ForbiddenError → 403", async () => {
    mocks.getMonitorReport.mockRejectedValue(new ForbiddenError());
    expect((await call(ID)).status).toBe(403);
  });

  it("aktör çözülemezse yanıt aynen döner", async () => {
    const denied = Response.json({ message: "Oturum gerekli" }, { status: 401 });
    mocks.monitorActorFromRequest.mockResolvedValue(denied);
    expect(await call(ID)).toBe(denied);
  });

  it("renderer hata verirse 500 JSON, no-store", async () => {
    mocks.getMonitorReport.mockResolvedValue(reportFixture());
    render.fail = true;
    const res = await call(ID);
    expect(res.status).toBe(500);
    expect(res.headers.get("cache-control")).toBe("no-store");
    expect(await res.json()).toEqual({ message: "PDF oluşturulamadı" });
  });

  it("yalnızca GET dışa açılır", async () => {
    const mod = await import("@/app/api/oms/events/[eventId]/report.pdf/route");
    expect(Object.keys(mod).filter((k) => ["POST", "PUT", "PATCH", "DELETE"].includes(k))).toEqual([]);
  });
});
