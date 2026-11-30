import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Actor } from "@/features/auth/session";
import { adminActor, managerActor } from "../../helpers/actors";
import { truncateAll } from "../../helpers/db";

const current = vi.hoisted(() => ({ actor: null as unknown }));
vi.mock("@/features/auth/session", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/features/auth/session")>()),
  getActorFromHeaders: async () => current.actor as Actor | null,
}));

const { GET } = await import("@/app/api/site-analytics/live/route");
const request = () => new Request("http://localhost/api/site-analytics/live");

describe("GET /api/site-analytics/live", () => {
  beforeEach(async () => {
    await truncateAll();
  });

  it("oturum yoksa 401", async () => {
    current.actor = null;
    const res = await GET(request());
    expect(res.status).toBe(401);
    expect(res.headers.get("cache-control")).toBe("no-store");
  });

  it("yetkisiz departman 403", async () => {
    current.actor = managerActor("fnb");
    const res = await GET(request());
    expect(res.status).toBe(403);
    expect(res.headers.get("cache-control")).toBe("no-store");
  });

  it("yetkili kullanıcıya özeti önbelleksiz döner", async () => {
    current.actor = adminActor();
    const res = await GET(request());
    expect(res.status).toBe(200);
    expect(res.headers.get("cache-control")).toBe("no-store");
    expect(await res.json()).toMatchObject({
      activeNow: 0,
      visitorsToday: 0,
      pageViewsToday: 0,
      checkoutStartsToday: 0,
      paidOrdersToday: 0,
      topEvents: [],
      updatedAt: expect.any(String),
    });
  });
});
