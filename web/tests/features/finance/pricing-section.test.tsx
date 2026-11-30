// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  saveCoefficientsAction: vi.fn(),
  computeRecommendationAction: vi.fn(),
  saveFinalPricesAction: vi.fn(),
}));

vi.mock("@/features/finance/actions", () => mocks);
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }) }));
vi.mock("@/components/ui/toast", () => ({
  useToast: () => ({ success: vi.fn(), error: vi.fn(), info: vi.fn() }),
}));

import { PricingSection } from "@/features/finance/components/pricing-section";
import { makeFinanceOverview } from "./fixtures";

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((done) => {
    resolve = done;
  });
  return { promise, resolve };
}

const onComputed = () => {};

afterEach(cleanup);

beforeEach(() => {
  for (const fn of Object.values(mocks)) fn.mockReset();
  mocks.saveCoefficientsAction.mockResolvedValue({ ok: true, data: {} });
  mocks.computeRecommendationAction.mockResolvedValue({ ok: true, data: {} });
  mocks.saveFinalPricesAction.mockResolvedValue({ ok: true, data: {} });
});

describe("PricingSection kaydetme sırasında girdi kaybı", () => {
  it("kayıt sürerken girdiler kilitlenir ve bölüm aria-busy olur", async () => {
    const pending = deferred<{ ok: true; data: Record<string, never> }>();
    mocks.saveCoefficientsAction.mockReturnValue(pending.promise);
    render(<PricingSection overview={makeFinanceOverview()} computed={null} onComputed={onComputed} />);

    const coefficient = screen.getByLabelText("Standart katsayı") as HTMLInputElement;
    const region = screen.getByRole("region", { name: "Fiyatlandırma" });
    expect(coefficient.readOnly).toBe(false);

    fireEvent.click(screen.getByRole("button", { name: "Katsayıları kaydet" }));
    await waitFor(() => expect(coefficient.readOnly).toBe(true));
    expect(region.getAttribute("aria-busy")).toBe("true");

    await act(async () => {
      pending.resolve({ ok: true, data: {} });
      await pending.promise;
    });
    await waitFor(() => expect(coefficient.readOnly).toBe(false));
    expect(region.getAttribute("aria-busy")).toBe("false");
  });

  it("sunucu değeri değişince kirli alan korunur, temiz alan güncellenir", () => {
    const { rerender } = render(
      <PricingSection overview={makeFinanceOverview()} computed={null} onComputed={onComputed} />,
    );
    fireEvent.change(screen.getByLabelText("Standart katsayı"), { target: { value: "1,5" } });

    // Sunucuda katsayı ve kesin fiyat değişti; kullanıcı yalnız katsayıyı düzenlemişti.
    rerender(
      <PricingSection
        overview={makeFinanceOverview({ prices: { standard: { coefficient: "2.000", finalPrice: "150.00" } } })}
        computed={null}
        onComputed={onComputed}
      />,
    );

    expect((screen.getByLabelText("Standart katsayı") as HTMLInputElement).value).toBe("1,5");
    expect((screen.getByLabelText("Standart kesin fiyat") as HTMLInputElement).value).toBe("150,00");
    expect(screen.getByRole("status").textContent).toContain("Sunucudaki değerler");
  });

  it("kirli alan yoksa yeni sunucu değerleri uygulanır", () => {
    const { rerender } = render(
      <PricingSection overview={makeFinanceOverview()} computed={null} onComputed={onComputed} />,
    );

    rerender(
      <PricingSection
        overview={makeFinanceOverview({ prices: { standard: { coefficient: "2.000", finalPrice: "150.00" } } })}
        computed={null}
        onComputed={onComputed}
      />,
    );

    expect((screen.getByLabelText("Standart katsayı") as HTMLInputElement).value).toBe("2.000");
    expect((screen.getByLabelText("Standart kesin fiyat") as HTMLInputElement).value).toBe("150,00");
    expect(screen.queryByRole("status")).toBeNull();
  });
});
