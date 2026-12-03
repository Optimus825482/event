// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("@/features/finance/actions", () => ({ saveFinancePlanAction: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }) }));
vi.mock("@/components/ui/toast", () => ({
  useToast: () => ({ success: vi.fn(), error: vi.fn(), info: vi.fn() }),
}));

import { PlanForm } from "@/features/finance/components/plan-form";
import { makeFinanceOverview } from "./fixtures";

globalThis.ResizeObserver ??= class {
  observe() {}
  unobserve() {}
  disconnect() {}
};

afterEach(cleanup);

describe("PlanForm Casino payı seçimi", () => {
  it("plan satırı olmayan etkinlikte varsayılan kip etiketini gösterir", () => {
    const base = makeFinanceOverview();
    const overview = {
      ...base,
      plan: { targetProfit: "0.00", casinoCostMode: "free" as const, casinoTransferPrice: "0.00", recommendedAt: null },
    };
    render(<PlanForm overview={overview} serverChanged={false} onDirtyChange={() => {}} />);
    expect(screen.getByRole("combobox").textContent).toContain("Bedelsiz");
  });

  it("gizli (hidden) bir kapsayıcıda bağlansa da etiketi gösterir", () => {
    render(
      <div hidden>
        <PlanForm overview={makeFinanceOverview()} serverChanged={false} onDirtyChange={() => {}} />
      </div>,
    );
    expect(document.querySelector("[data-slot=select-trigger]")?.textContent).toContain("Bedelsiz");
  });
});
