// @vitest-environment jsdom
import { cleanup, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { OmsTabBar } from "@/features/monitor/components/oms-tab-bar";

afterEach(cleanup);

describe("OmsTabBar", () => {
  it("Etkinlikler + altı sekme, doğru adresler, etkin sekme işaretli, 44 px hedef", () => {
    render(<OmsTabBar eventId="e1" active="finans" />);
    const nav = screen.getByRole("navigation", { name: "Etkinlik sekmeleri" });
    const links = within(nav).getAllByRole("link");
    expect(links.map((l) => l.textContent)).toEqual(["Etkinlikler", "Özet", "Salon", "Finans", "Satış", "Aşamalar", "Rapor"]);
    expect(links.map((l) => l.getAttribute("href"))).toEqual([
      "/oms",
      "/oms/e/e1",
      "/oms/e/e1/salon",
      "/oms/e/e1/finans",
      "/oms/e/e1/satis",
      "/oms/e/e1/asamalar",
      "/oms/e/e1/rapor",
    ]);
    expect(links[3]?.getAttribute("aria-current")).toBe("page");
    expect(links.filter((l) => l.hasAttribute("aria-current"))).toHaveLength(1);
    expect(links.every((l) => l.className.includes("min-h-11"))).toBe(true);
    expect(nav.className).not.toContain("lg:hidden");
    // Telefonda yedi öğe kaymadan sığar: Etkinlikler sabit 44 px, sekmeler kalan genişliği paylaşır.
    const items = within(nav).getAllByRole("listitem");
    expect(items[0]?.className).toContain("w-11 shrink-0");
    // 360 px altında Etkinlikler gizlenir (üst çubukta Geri var): altı sekme 320 px'te en az 48 px alır.
    expect(items[0]?.className).toContain("hidden");
    expect(items[0]?.className).toContain("min-[360px]:block");
    expect(items.slice(1).some((li) => li.className.includes("hidden"))).toBe(false);
    expect(items.slice(1).every((li) => li.className.includes("min-w-0 flex-1"))).toBe(true);
  });
});
