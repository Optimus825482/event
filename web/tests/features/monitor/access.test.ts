import { beforeEach, describe, expect, it, vi } from "vitest";
import { adminActor, managerActor, ownerActor } from "../../helpers/actors";

const mocks = vi.hoisted(() => ({ getActorFromHeaders: vi.fn() }));
vi.mock("@/features/auth/session", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/features/auth/session")>()),
  getActorFromHeaders: mocks.getActorFromHeaders,
}));

import { canMonitor, isMonitorOnly, monitorActorFromRequest, operationRedirect, rejectMonitorOnly } from "@/features/monitor/access";
import { OMS_TABS, omsHref } from "@/features/monitor/constants";

describe("OMS erişim sınırı", () => {
  it("owner operasyon kabuğundan /oms'e yönlenir", () => expect(operationRedirect(ownerActor())).toBe("/oms"));
  it.each([adminActor(), managerActor("fnb")])("diğerleri yönlenmez", (a) =>
    expect(operationRedirect(a)).toBeNull(),
  );
  it("canMonitor", () => {
    expect(canMonitor(ownerActor())).toBe(true);
    expect(canMonitor(adminActor())).toBe(true);
    expect(canMonitor(managerActor("entertainment"))).toBe(false);
  });
  it("isMonitorOnly yalnızca owner için doğrudur", () => {
    expect(isMonitorOnly(ownerActor())).toBe(true);
    expect(isMonitorOnly(adminActor())).toBe(false);
    expect(isMonitorOnly(managerActor("fnb"))).toBe(false);
  });
  it("rejectMonitorOnly", async () => {
    const res = rejectMonitorOnly(ownerActor());
    expect(res?.status).toBe(403);
    expect(await res?.json()).toEqual({ message: "Bu işlem için yetkiniz yok" });
    expect(rejectMonitorOnly(adminActor())).toBeNull();
    expect(rejectMonitorOnly(managerActor("casino"))).toBeNull();
  });
  it("omsHref", () => {
    expect(omsHref("e1", "ozet")).toBe("/oms/e/e1");
    expect(omsHref("e1", "finans")).toBe("/oms/e/e1/finans");
    expect(omsHref("e1", "salon")).toBe("/oms/e/e1/salon");
  });
  it("OMS_TABS sırası", () => expect(OMS_TABS.map((t) => t.key)).toEqual(["ozet", "salon", "finans", "satis", "asamalar", "rapor"]));
});

describe("monitorActorFromRequest", () => {
  beforeEach(() => mocks.getActorFromHeaders.mockReset());
  const req = () => new Request("http://localhost/api/oms/x");

  it("oturum yoksa 401", async () => {
    mocks.getActorFromHeaders.mockResolvedValue(null);
    const res = await monitorActorFromRequest(req());
    expect(res).toBeInstanceOf(Response);
    expect((res as Response).status).toBe(401);
    expect(await (res as Response).json()).toEqual({ message: "Oturum gerekli" });
    expect((res as Response).headers.get("cache-control")).toBe("no-store");
  });
  it("izlemeyi göremeyen rol 403", async () => {
    mocks.getActorFromHeaders.mockResolvedValue(managerActor("fnb"));
    const res = (await monitorActorFromRequest(req())) as Response;
    expect(res.status).toBe(403);
    expect(await res.json()).toEqual({ message: "Bu işlem için yetkiniz yok" });
    expect(res.headers.get("cache-control")).toBe("no-store");
  });
  it("owner ve admin için aynı aktör nesnesi döner", async () => {
    const owner = ownerActor();
    mocks.getActorFromHeaders.mockResolvedValue(owner);
    expect(await monitorActorFromRequest(req())).toBe(owner);
    const admin = adminActor();
    mocks.getActorFromHeaders.mockResolvedValue(admin);
    expect(await monitorActorFromRequest(req())).toBe(admin);
  });
});
