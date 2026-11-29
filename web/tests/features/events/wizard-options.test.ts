import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Actor } from "@/features/auth/session";
import { adminActor, managerActor, memberActor } from "../../helpers/actors";
import { truncateAll } from "../../helpers/db";

let current: Actor;
vi.mock("@/features/auth/permissions", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/features/auth/permissions")>()),
  requirePolicyActor: async () => current,
}));

const { loadWizardOptions } = await import("@/features/events/queries");

describe("yeni etkinlik sihirbazı seçenekleri", () => {
  beforeEach(async () => {
    await truncateAll();
  });

  it("Entertainment yöneticisi salon şablonu listesini ve düzenleme iznini alır", async () => {
    current = managerActor("entertainment");
    const options = await loadWizardOptions();
    expect(options.venueTemplates).toEqual([]);
    expect(options.canApplyVenue).toBe(false);
    expect(options.canEditSalesSite).toBe(true);
  });

  it("bilet satış sitesi düzenleme izni yalnızca events düzenleme yetkisi olanlara açıktır", async () => {
    current = memberActor("entertainment", { events: "c" });
    expect((await loadWizardOptions()).canEditSalesSite).toBe(false);
    current = adminActor();
    expect((await loadWizardOptions()).canEditSalesSite).toBe(true);
  });
});
