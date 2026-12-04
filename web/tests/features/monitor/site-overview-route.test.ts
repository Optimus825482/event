import { beforeEach, describe, expect, it, vi } from "vitest";
import { managerActor, ownerActor } from "../../helpers/actors";

// Gerçek `monitorActorFromRequest` çalışır; yalnız oturum çözümü ve okuma modeli taklit edilir.
const mocks = vi.hoisted(() => ({ getActorFromHeaders: vi.fn(), getMonitorSiteOverview: vi.fn(), getMonitorSiteLive: vi.fn() }));

vi.mock("@/features/auth/session", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/features/auth/session")>()),
  getActorFromHeaders: mocks.getActorFromHeaders,
}));
vi.mock("@/features/monitor/site-overview", () => ({
  getMonitorSiteOverview: mocks.getMonitorSiteOverview,
  getMonitorSiteLive: mocks.getMonitorSiteLive,
}));

import { db } from "@/db/client";
import { ForbiddenError } from "@/features/auth/errors";
import { GET as overviewGET } from "@/app/api/oms/sales-site/route";
import { GET as liveGET } from "@/app/api/oms/sales-site/live/route";

beforeEach(() => {
  vi.clearAllMocks();
});

describe.each([
  { name: "GET /api/oms/sales-site", GET: overviewGET, read: () => mocks.getMonitorSiteOverview },
  { name: "GET /api/oms/sales-site/live", GET: liveGET, read: () => mocks.getMonitorSiteLive },
])("$name", ({ GET, read }) => {
  const call = () => GET(new Request("http://x/"));

  it("oturum yok → 401, okuma yapılmaz", async () => {
    mocks.getActorFromHeaders.mockResolvedValue(null);
    const res = await call();
    expect(res.status).toBe(401);
    expect(res.headers.get("cache-control")).toBe("no-store");
    expect(read()).not.toHaveBeenCalled();
  });

  it("izleme rolü olmayan → 403, okuma yapılmaz", async () => {
    mocks.getActorFromHeaders.mockResolvedValue(managerActor("entertainment"));
    const res = await call();
    expect(res.status).toBe(403);
    expect(res.headers.get("cache-control")).toBe("no-store");
    expect(read()).not.toHaveBeenCalled();
  });

  it("owner → 200, önbelleksiz; db ve aktörle çağrılır", async () => {
    const owner = ownerActor();
    mocks.getActorFromHeaders.mockResolvedValue(owner);
    read().mockResolvedValue({ activeNow: 3 });
    const res = await call();
    expect(res.status).toBe(200);
    expect(res.headers.get("cache-control")).toBe("no-store");
    expect(await res.json()).toEqual({ activeNow: 3 });
    expect(read()).toHaveBeenCalledWith(db, owner);
  });

  it("okuma modeli ForbiddenError → 403, no-store", async () => {
    mocks.getActorFromHeaders.mockResolvedValue(ownerActor());
    read().mockRejectedValue(new ForbiddenError());
    const res = await call();
    expect(res.status).toBe(403);
    expect(res.headers.get("cache-control")).toBe("no-store");
  });
});
