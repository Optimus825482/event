// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("@/features/finance/actions", () => ({
  saveFinancePlanAction: vi.fn(),
  saveCoefficientsAction: vi.fn(),
  computeRecommendationAction: vi.fn(),
  saveFinalPricesAction: vi.fn(),
}));
vi.mock("@/features/finance/components/items-section", () => ({ ItemsSection: () => null }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }) }));
vi.mock("@/components/ui/toast", () => ({
  useToast: () => ({ success: vi.fn(), error: vi.fn(), info: vi.fn() }),
}));

import { FinanceView } from "@/features/finance/components/finance-view";
import { makeFinanceOverview } from "./fixtures";

globalThis.ResizeObserver ??= class {
  observe() {}
  unobserve() {}
  disconnect() {}
};

afterEach(() => {
  cleanup();
  window.history.replaceState(null, "", "/");
});

const tab = (name: string) => screen.getByRole("tab", { name: new RegExp(name) });
// Radix sekme tetikleyicisi fare basışında (mousedown) etkinleşir.
const select = (element: HTMLElement) => fireEvent.mouseDown(element, { button: 0, ctrlKey: false });

describe("FinanceView sekmeleri", () => {
  it("varsayılan olarak Grafikler açılır ve diğer sekmeler gizlidir", () => {
    render(<FinanceView overview={makeFinanceOverview()} />);
    expect(screen.getByRole("tablist", { name: "Finans bölümleri" })).toBeTruthy();
    expect(tab("Grafikler").getAttribute("aria-selected")).toBe("true");
    expect(screen.getByRole("region", { name: "Özet" })).toBeTruthy();
    expect(screen.queryByRole("region", { name: "Fiyatlandırma" })).toBeNull();
  });

  it("initialTab fiyatlandirma ise Fiyatlandırma sekmesi açılır", () => {
    render(<FinanceView overview={makeFinanceOverview()} initialTab="fiyatlandirma" />);
    expect(tab("Fiyatlandırma").getAttribute("aria-selected")).toBe("true");
    expect(screen.getByRole("region", { name: "Fiyatlandırma" })).toBeTruthy();
    expect(screen.queryByRole("region", { name: "Özet" })).toBeNull();
  });

  it("sekme değişince adres replaceState ile güncellenir", () => {
    const spy = vi.spyOn(window.history, "replaceState");
    render(<FinanceView overview={makeFinanceOverview()} />);

    select(tab("Gelir – Gider"));
    expect(window.location.search).toBe("?sekme=gelir-gider");
    select(tab("Grafikler"));
    expect(window.location.search).toBe("");
    expect(spy).toHaveBeenCalled();
    spy.mockRestore();
  });

  it("plan formundaki girdi sekme değişince korunur ve kaydedilmedi işareti görünür", () => {
    render(<FinanceView overview={makeFinanceOverview()} initialTab="fiyatlandirma" />);

    const target = screen.getByLabelText("Hedef kâr") as HTMLInputElement;
    fireEvent.change(target, { target: { value: "12000,00" } });
    expect(tab("Fiyatlandırma").textContent).not.toContain("kaydedilmedi");

    select(tab("Grafikler"));
    expect(tab("Fiyatlandırma").textContent).toContain("kaydedilmedi");

    select(tab("Fiyatlandırma"));
    const again = screen.getByLabelText("Hedef kâr") as HTMLInputElement;
    expect(again).toBe(target);
    expect(again.value).toBe("12000,00");
    expect(tab("Fiyatlandırma").textContent).not.toContain("kaydedilmedi");
  });
});
