import { beforeEach, describe, expect, it, vi } from "vitest";
import { ownerActor } from "../../helpers/actors";

const mocks = vi.hoisted(() => ({
  monitorActorFromRequest: vi.fn(),
  getMonitorReservations: vi.fn(),
}));

vi.mock("@/features/monitor/access", () => ({ monitorActorFromRequest: mocks.monitorActorFromRequest }));
vi.mock("@/features/monitor/reservations", () => ({ getMonitorReservations: mocks.getMonitorReservations }));

import { db } from "@/db/client";
import { ForbiddenError } from "@/features/auth/errors";
import { DomainError } from "@/lib/action";
import { GET } from "@/app/api/oms/events/[eventId]/reservations/route";

const ID = "6f1c2d3e-4a5b-4c6d-8e7f-0a1b2c3d4e5f";
const call = (eventId: string) => GET(new Request("http://x"), { params: Promise.resolve({ eventId }) });

beforeEach(() => {
  vi.clearAllMocks();
  mocks.monitorActorFromRequest.mockResolvedValue(ownerActor());
});

describe("GET /api/oms/events/[eventId]/reservations", () => {
  it("bozuk uuid → 404, okuma yapılmaz", async () => {
    const res = await call("abc");
    expect(res.status).toBe(404);
    expect(res.headers.get("cache-control")).toBe("no-store");
    expect(await res.json()).toEqual({ message: "Etkinlik bulunamadı" });
    expect(mocks.getMonitorReservations).not.toHaveBeenCalled();
  });

  it("200: model, önbelleksiz; okuma modeli db, aktör ve kimlikle çağrılır", async () => {
    const actor = ownerActor();
    mocks.monitorActorFromRequest.mockResolvedValue(actor);
    const report = { generatedAt: "2027-01-09T10:00:00.000Z", event: { id: ID } };
    mocks.getMonitorReservations.mockResolvedValue(report);
    const res = await call(ID);
    expect(res.status).toBe(200);
    expect(res.headers.get("cache-control")).toBe("no-store");
    expect(await res.json()).toEqual(report);
    expect(mocks.getMonitorReservations).toHaveBeenCalledWith(db, actor, ID);
  });

  it("not_found (olmayan ya da demo etkinlik) → 404", async () => {
    mocks.getMonitorReservations.mockRejectedValue(new DomainError("not_found", "Etkinlik bulunamadı"));
    const res = await call(ID);
    expect(res.status).toBe(404);
    expect(res.headers.get("cache-control")).toBe("no-store");
    expect(await res.json()).toEqual({ message: "Etkinlik bulunamadı" });
  });

  it("ForbiddenError → 403", async () => {
    mocks.getMonitorReservations.mockRejectedValue(new ForbiddenError());
    const res = await call(ID);
    expect(res.status).toBe(403);
    expect(res.headers.get("cache-control")).toBe("no-store");
  });

  it("aktör çözülemezse access yanıtı aynen döner", async () => {
    const denied = Response.json({ message: "Oturum gerekli" }, { status: 401 });
    mocks.monitorActorFromRequest.mockResolvedValue(denied);
    const res = await call(ID);
    expect(res).toBe(denied);
    expect(mocks.getMonitorReservations).not.toHaveBeenCalled();
  });

  it("beklenmeyen hata yukarı çıkar", async () => {
    mocks.getMonitorReservations.mockRejectedValue(new Error("boom"));
    await expect(call(ID)).rejects.toThrow("boom");
  });
});
