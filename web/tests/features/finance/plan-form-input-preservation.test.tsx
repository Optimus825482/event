// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  saveFinancePlanAction: vi.fn(),
  saveCoefficientsAction: vi.fn(),
  computeRecommendationAction: vi.fn(),
  saveFinalPricesAction: vi.fn(),
}));

vi.mock("@/features/finance/actions", () => mocks);
vi.mock("@/features/finance/components/items-section", () => ({ ItemsSection: () => null }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }) }));
vi.mock("@/components/ui/toast", () => ({
  useToast: () => ({ success: vi.fn(), error: vi.fn(), info: vi.fn() }),
}));

import { FinanceView } from "@/features/finance/components/finance-view";
import { PlanForm } from "@/features/finance/components/plan-form";
import { makeFinanceOverview } from "./fixtures";

globalThis.ResizeObserver ??= class {
  observe() {}
  unobserve() {}
  disconnect() {}
};

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((done) => {
    resolve = done;
  });
  return { promise, resolve };
}

afterEach(cleanup);

beforeEach(() => {
  for (const fn of Object.values(mocks)) fn.mockReset();
  mocks.saveFinancePlanAction.mockResolvedValue({ ok: true, data: {} });
  mocks.saveCoefficientsAction.mockResolvedValue({ ok: true, data: {} });
  mocks.computeRecommendationAction.mockResolvedValue({ ok: true, data: {} });
  mocks.saveFinalPricesAction.mockResolvedValue({ ok: true, data: {} });
});

describe("PlanForm kaydetme sırasında girdi kaybı", () => {
  it("kayıt sürerken hedef kâr, plan seçimi ve form kilitlenir", async () => {
    const pending = deferred<{ ok: true; data: Record<string, never> }>();
    mocks.saveFinancePlanAction.mockReturnValue(pending.promise);
    render(<PlanForm overview={makeFinanceOverview()} serverChanged={false} onDirtyChange={() => {}} />);

    const target = screen.getByLabelText("Hedef kâr") as HTMLInputElement;
    const mode = screen.getByRole("combobox");
    expect(target.readOnly).toBe(false);

    fireEvent.click(screen.getByRole("button", { name: "Planı kaydet" }));
    await waitFor(() => expect(target.readOnly).toBe(true));
    expect(mode.hasAttribute("disabled")).toBe(true);
    expect(target.closest("form")?.getAttribute("aria-busy")).toBe("true");

    await act(async () => {
      pending.resolve({ ok: true, data: {} });
      await pending.promise;
    });
    await waitFor(() => expect(target.readOnly).toBe(false));
    expect(target.closest("form")?.getAttribute("aria-busy")).toBe("false");
  });
});

describe("FinanceView plan formu sunucu yenilemesi", () => {
  it("kaydedilmemiş girdi sunucu değeri değişince korunur ve uyarı gösterilir", () => {
    const { rerender } = render(<FinanceView overview={makeFinanceOverview()} initialTab="fiyatlandirma" />);
    const target = screen.getByLabelText("Hedef kâr") as HTMLInputElement;
    fireEvent.change(target, { target: { value: "12000,00" } });

    rerender(<FinanceView overview={makeFinanceOverview({ plan: { targetProfit: "9000.00" } })} initialTab="fiyatlandirma" />);

    expect((screen.getByLabelText("Hedef kâr") as HTMLInputElement).value).toBe("12000,00");
    expect(screen.getByRole("status").textContent).toContain("Sunucudaki plan değerleri değişti");
  });

  it("kirli girdi yoksa form yeni sunucu değerleriyle yeniden kurulur", () => {
    const { rerender } = render(<FinanceView overview={makeFinanceOverview()} initialTab="fiyatlandirma" />);
    expect((screen.getByLabelText("Hedef kâr") as HTMLInputElement).value).toBe("5000,00");

    rerender(<FinanceView overview={makeFinanceOverview({ plan: { targetProfit: "9000.00" } })} initialTab="fiyatlandirma" />);

    expect((screen.getByLabelText("Hedef kâr") as HTMLInputElement).value).toBe("9000,00");
    expect(screen.queryByRole("status")).toBeNull();
  });
});
