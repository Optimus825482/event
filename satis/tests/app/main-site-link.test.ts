import { afterEach, describe, expect, it, vi } from "vitest";

afterEach(() => {
  vi.unstubAllEnvs();
  vi.resetModules();
});

describe("Masamı bul bağlantısı", () => {
  it("NEXT_PUBLIC_MAIN_SITE_URL tanımlıysa menüde ve alt bilgide gösterilir", async () => {
    vi.stubEnv("NEXT_PUBLIC_MAIN_SITE_URL", "https://app.example.test/");
    vi.resetModules();
    const { NAV_ITEMS, FOOTER_EXPLORE, FIND_TABLE_LINK } = await import("@/content/site");
    expect(FIND_TABLE_LINK).toEqual({ href: "https://app.example.test/masam", label: "Masamı bul" });
    expect(NAV_ITEMS).toContainEqual(FIND_TABLE_LINK);
    expect(FOOTER_EXPLORE).toContainEqual(FIND_TABLE_LINK);
  });

  it("tanımsızsa bağlantı gösterilmez", async () => {
    vi.stubEnv("NEXT_PUBLIC_MAIN_SITE_URL", "");
    vi.resetModules();
    const { NAV_ITEMS, FOOTER_EXPLORE, FIND_TABLE_LINK } = await import("@/content/site");
    expect(FIND_TABLE_LINK).toBeNull();
    expect(NAV_ITEMS.some((item) => item.href.endsWith("/masam"))).toBe(false);
    expect(FOOTER_EXPLORE.some((item) => item.href.endsWith("/masam"))).toBe(false);
  });
});
