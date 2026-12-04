import { describe, expect, it, vi } from "vitest";
import { ownerActor } from "../../helpers/actors";

vi.mock("@/features/auth/session", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/features/auth/session")>()),
  getActorFromHeaders: vi.fn(async () => ownerActor()),
}));
vi.mock("@/features/events/service", () => ({ getEventOrThrow: vi.fn(async () => ({})) }));

import { authorizeStream } from "@/features/realtime/access";

describe("OMS canlı akış erişimi", () => {
  it("owner etkinlik akışına bağlanabilir", async () => {
    const res = await authorizeStream(new Headers(), "6f1c2d3e-4a5b-4c6d-8e7f-0a1b2c3d4e5f");
    expect(res.ok).toBe(true);
  });
});
