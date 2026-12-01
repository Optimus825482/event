// @vitest-environment jsdom
import { describe, expect, it, vi } from "vitest";

const { govdeler } = vi.hoisted(() => ({ govdeler: [] as string[] }));
vi.mock("@/features/olcum/gonder", async (asil) => ({
  ...(await asil<typeof import("@/features/olcum/gonder")>()),
  tarayiciGonder: (govde: string) => void govdeler.push(govde),
}));

import { izle, masaIncelemeBaslat, masaIzle, masaSecimEsitle, sayfaIzle } from "@/features/olcum/izle";

const E = "3f2b8c1e-9a4d-4e6f-8b7a-1c2d3e4f5a6b";
const T = "11111111-1111-4111-8111-111111111111";

describe("Global Privacy Control açıkken", () => {
  it("hiçbir olay gönderilmez ve hiçbir dinleyici kurulmaz", () => {
    vi.useFakeTimers();
    Object.defineProperty(navigator, "globalPrivacyControl", { configurable: true, get: () => true });
    Object.defineProperty(navigator, "webdriver", { configurable: true, get: () => true });
    const dinle = vi.spyOn(document, "addEventListener");

    sayfaIzle("/");
    izle("plan_open", E);
    izle("purchase", E);
    masaIzle("table_select", E, T);
    masaSecimEsitle(E, new Set(), new Set([T]));
    const bitir = masaIncelemeBaslat(E, T, "detail");
    vi.advanceTimersByTime(5000);
    bitir();
    document.body.innerHTML = '<div data-hm="hero"><button id="h">x</button></div>';
    (document.querySelector("#h") as Element).dispatchEvent(new MouseEvent("click", { bubbles: true }));
    document.dispatchEvent(new Event("visibilitychange"));
    window.dispatchEvent(new Event("pagehide"));
    vi.advanceTimersByTime(5000);

    expect(govdeler).toEqual([]);
    expect(dinle).not.toHaveBeenCalled();
    vi.useRealTimers();
  });
});
