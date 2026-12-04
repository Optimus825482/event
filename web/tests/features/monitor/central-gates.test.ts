import { beforeEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";
import { UnauthenticatedError } from "@/features/auth/errors";
import { adminActor, managerActor, ownerActor } from "../../helpers/actors";

const mocks = vi.hoisted(() => ({
  requireActor: vi.fn(),
  getActor: vi.fn(),
  getActorFromHeaders: vi.fn(),
  redirect: vi.fn((to: string): never => {
    throw new Error(`NEXT_REDIRECT:${to}`);
  }),
  notFound: vi.fn((): never => {
    throw new Error("NEXT_NOT_FOUND");
  }),
}));

vi.mock("next/navigation", async (importOriginal) => ({
  ...(await importOriginal<typeof import("next/navigation")>()),
  redirect: mocks.redirect,
  notFound: mocks.notFound,
}));
// Tam sahte: gerçek oturum modülü `permissions` ile döngüsel içe aktarım yaptığı için kısmi sahte işe yaramaz.
vi.mock("@/features/auth/session", () => ({
  requireActor: mocks.requireActor,
  getActor: mocks.getActor,
  getActorFromHeaders: mocks.getActorFromHeaders,
}));

import { loadPolicyActor, requirePolicyActor } from "@/features/auth/permissions";
import { checkInActionDefs } from "@/features/check-in/action-defs";
import { requireMonitorActor } from "@/features/monitor/access";
import { notificationActionDefs } from "@/features/notifications/action-defs";
import { createAction } from "@/lib/action";

beforeEach(() => vi.clearAllMocks());

describe("createAction owner'ı reddeder", () => {
  const actionFor = (actor: unknown) =>
    createAction({ getActor: async () => actor as never }).defineAction;

  it("view kapılı gerçek check-in eylemi", async () => {
    const run = actionFor(ownerActor())(checkInActionDefs.stats);
    const res = await run({ eventId: "6f1c2d3e-4a5b-4c6d-8e7f-0a1b2c3d4e5f" });
    expect(res).toMatchObject({ ok: false, code: "forbidden" });
  });
  it("notifications.markRead", async () => {
    const run = actionFor(ownerActor())(notificationActionDefs.markRead);
    const res = await run({ id: "6f1c2d3e-4a5b-4c6d-8e7f-0a1b2c3d4e5f" });
    expect(res).toMatchObject({ ok: false, code: "forbidden" });
  });
  it("owner handler'ı çalıştırmaz; admin çalıştırır", async () => {
    const handler = vi.fn(async () => "x");
    const def = { module: "events", verb: "view", input: z.object({}), handler } as const;
    expect(await actionFor(ownerActor())(def)({})).toMatchObject({ ok: false, code: "forbidden" });
    expect(handler).not.toHaveBeenCalled();
    expect(await actionFor(adminActor())(def)({})).toEqual({ ok: true, data: "x" });
    expect(await actionFor(managerActor("fnb"))(def)({})).toEqual({ ok: true, data: "x" });
  });
});

describe("sayfa aktör koruması", () => {
  it("requirePolicyActor owner'ı /oms'e yönlendirir", async () => {
    mocks.requireActor.mockResolvedValue(ownerActor());
    await expect(requirePolicyActor()).rejects.toThrow("NEXT_REDIRECT:/oms");
  });
  it("requirePolicyActor diğer rolleri etkilemez", async () => {
    const admin = adminActor();
    mocks.requireActor.mockResolvedValue(admin);
    expect(await requirePolicyActor()).toBe(admin);
    const manager = managerActor("fnb");
    mocks.requireActor.mockResolvedValue(manager);
    expect(await requirePolicyActor()).toBe(manager);
  });
  it("oturum yoksa UnauthenticatedError geçer", async () => {
    mocks.requireActor.mockRejectedValue(new UnauthenticatedError());
    await expect(requirePolicyActor()).rejects.toBeInstanceOf(UnauthenticatedError);
  });
  it("loadPolicyActor owner'ı yönlendirmeden döner", async () => {
    const owner = ownerActor();
    mocks.requireActor.mockResolvedValue(owner);
    expect(await loadPolicyActor()).toBe(owner);
    expect(mocks.redirect).not.toHaveBeenCalled();
  });
});

describe("requireMonitorActor", () => {
  it("oturum yoksa /login?next=/oms", async () => {
    mocks.requireActor.mockRejectedValue(new UnauthenticatedError());
    await expect(requireMonitorActor()).rejects.toThrow("NEXT_REDIRECT:/login?next=/oms");
  });
  it("owner ve admin için aktörü döner", async () => {
    const owner = ownerActor();
    mocks.requireActor.mockResolvedValue(owner);
    expect(await requireMonitorActor()).toBe(owner);
    const admin = adminActor();
    mocks.requireActor.mockResolvedValue(admin);
    expect(await requireMonitorActor()).toBe(admin);
  });
  it("owner/admin olmayan için notFound", async () => {
    mocks.requireActor.mockResolvedValue(managerActor("casino"));
    await expect(requireMonitorActor()).rejects.toThrow("NEXT_NOT_FOUND");
  });
});

describe("operasyon rota işleyicileri owner için 403", () => {
  const url = "http://localhost/x";
  beforeEach(() => {
    mocks.getActor.mockResolvedValue(ownerActor());
    mocks.getActorFromHeaders.mockResolvedValue(ownerActor());
  });

  it("reports/export", async () => {
    const { GET } = await import("@/app/(app)/reports/export/route");
    expect((await GET(new Request(url))).status).toBe(403);
  });
  it("sales-site insights export", async () => {
    const { GET } = await import("@/app/(app)/sales-site/insights/export/route");
    expect((await GET(new Request(url))).status).toBe(403);
  });
  it("archive export", async () => {
    const { GET } = await import("@/app/(app)/archive/[eventId]/export/route");
    expect((await GET(new Request(url), { params: Promise.resolve({ eventId: "e1" }) })).status).toBe(403);
  });
  it("import template", async () => {
    const { GET } = await import("@/app/(app)/import/template/[kind]/route");
    expect((await GET(new Request(url), { params: Promise.resolve({ kind: "reservations" }) })).status).toBe(403);
  });
  it("organization pdf", async () => {
    const { GET } = await import("@/app/api/reports/organization/[eventId]/pdf/route");
    expect((await GET(new Request(url), { params: Promise.resolve({ eventId: "e1" }) })).status).toBe(403);
  });
  it("site-analytics live", async () => {
    const { GET } = await import("@/app/api/site-analytics/live/route");
    expect((await GET(new Request(url))).status).toBe(403);
  });
  it("check-in", async () => {
    const { POST } = await import("@/app/api/check-in/route");
    const res = await POST(
      new Request(url, { method: "POST", headers: { "content-type": "application/json" }, body: "{}" }),
    );
    expect(res.status).toBe(403);
  });
});
