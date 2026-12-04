import { beforeEach, describe, expect, it, vi } from "vitest";
import { ownerActor } from "../../helpers/actors";

const mocks = vi.hoisted(() => ({ monitorActorFromRequest: vi.fn(), getMonitorSalesSite: vi.fn() }));

vi.mock("@/features/monitor/access", () => ({ monitorActorFromRequest: mocks.monitorActorFromRequest }));
vi.mock("@/features/monitor/sales-site", async (orig) => ({
  ...(await orig<typeof import("@/features/monitor/sales-site")>()),
  getMonitorSalesSite: mocks.getMonitorSalesSite,
}));

import { db } from "@/db/client";
import { ForbiddenError } from "@/features/auth/errors";
import { DomainError } from "@/lib/action";
import { GET } from "@/app/api/oms/events/[eventId]/sales-site/route";

const ID = "6f1c2d3e-4a5b-4c6d-8e7f-0a1b2c3d4e5f";
const call = (eventId: string, qs = "") => GET(new Request(`http://x/${qs}`), { params: Promise.resolve({ eventId }) });

beforeEach(() => {
  vi.clearAllMocks();
  mocks.monitorActorFromRequest.mockResolvedValue(ownerActor());
});

describe("GET /api/oms/events/[eventId]/sales-site", () => {
  it("bozuk uuid → 404, okuma yapılmaz", async () => {
    const res = await call("abc");
    expect(res.status).toBe(404);
    expect(res.headers.get("cache-control")).toBe("no-store");
    expect(mocks.getMonitorSalesSite).not.toHaveBeenCalled();
  });

  it("200: önbelleksiz; db, aktör, kimlik ve dönemle çağrılır", async () => {
    const actor = ownerActor();
    mocks.monitorActorFromRequest.mockResolvedValue(actor);
    mocks.getMonitorSalesSite.mockResolvedValue({ event: { id: ID } });
    const res = await call(ID, "?days=30");
    expect(res.status).toBe(200);
    expect(res.headers.get("cache-control")).toBe("no-store");
    expect(await res.json()).toEqual({ event: { id: ID } });
    expect(mocks.getMonitorSalesSite).toHaveBeenCalledWith(db, actor, ID, 30);
  });

  it("geçersiz dönem varsayılana düşer", async () => {
    mocks.getMonitorSalesSite.mockResolvedValue({});
    await call(ID, "?days=3");
    expect(mocks.getMonitorSalesSite).toHaveBeenCalledWith(db, expect.anything(), ID, 7);
  });

  it("not_found → 404", async () => {
    mocks.getMonitorSalesSite.mockRejectedValue(new DomainError("not_found", "Etkinlik bulunamadı"));
    const res = await call(ID);
    expect(res.status).toBe(404);
    expect(res.headers.get("cache-control")).toBe("no-store");
  });

  it("ForbiddenError → 403, no-store", async () => {
    mocks.getMonitorSalesSite.mockRejectedValue(new ForbiddenError());
    const res = await call(ID);
    expect(res.status).toBe(403);
    expect(res.headers.get("cache-control")).toBe("no-store");
  });

  it("aktör yanıtı (401/403) aynen döner", async () => {
    const denied = Response.json({ message: "Oturum gerekli" }, { status: 401 });
    mocks.monitorActorFromRequest.mockResolvedValue(denied);
    expect(await call(ID)).toBe(denied);
    expect(mocks.getMonitorSalesSite).not.toHaveBeenCalled();
  });
});
