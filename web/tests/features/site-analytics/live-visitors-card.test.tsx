// @vitest-environment jsdom
import { act, cleanup, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { LIVE_POLL_MS, LiveVisitorsCard } from "@/features/site-analytics/components/live-visitors-card";
import type { SiteLiveSummary } from "@/features/site-analytics/queries";

const EVENT = "11111111-1111-4111-8111-111111111111";

function summary(o: Partial<SiteLiveSummary> = {}): SiteLiveSummary {
  return {
    activeNow: 3,
    visitorsToday: 40,
    pageViewsToday: 120,
    checkoutStartsToday: 5,
    paidOrdersToday: 2,
    topEvents: [{ eventId: EVENT, name: "Yılbaşı Gecesi", coverImage: null, views: 17 }],
    updatedAt: "2027-06-15T10:00:00.000Z",
    ...o,
  };
}

const fetchMock = vi.fn<(input: string, init?: RequestInit) => Promise<Response>>();

function setVisibility(state: "visible" | "hidden") {
  Object.defineProperty(document, "visibilityState", { configurable: true, get: () => state });
  document.dispatchEvent(new Event("visibilitychange"));
}

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });
const activeNow = () => screen.getByText("Şu an sitede").parentElement!.querySelector("[aria-live]")!;

async function tick(ms: number) {
  await act(async () => {
    await vi.advanceTimersByTimeAsync(ms);
  });
}

describe("LiveVisitorsCard", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    fetchMock.mockReset();
    vi.stubGlobal("fetch", fetchMock);
    Object.defineProperty(document, "visibilityState", { configurable: true, get: () => "visible" });
  });

  afterEach(() => {
    cleanup();
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it("ilk değerle çizilir: sayılar, etkinlik bağlantısı ve Ayrıntılar", () => {
    render(<LiveVisitorsCard initial={summary()} />);
    expect(activeNow().textContent).toContain("3");
    expect(activeNow().getAttribute("aria-live")).toBe("polite");
    expect(document.querySelectorAll("[aria-live]")).toHaveLength(1);
    for (const label of ["Bugün ziyaretçi", "Görüntüleme", "Ödemeye başlayan", "Bugün satış"]) {
      expect(screen.getByText(label)).toBeTruthy();
    }
    expect(screen.getByRole("link", { name: "Yılbaşı Gecesi" }).getAttribute("href")).toBe(`/sales-site/${EVENT}`);
    expect(screen.getByRole("link", { name: "Ayrıntılar" }).getAttribute("href")).toBe("/sales-site/insights");
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("kapak görseli varsa afişi /api/uploads yolundan çizer", () => {
    const { container } = render(
      <LiveVisitorsCard
        initial={summary({ topEvents: [{ eventId: EVENT, name: "Yılbaşı Gecesi", coverImage: "event/abc.webp", views: 17 }] })}
      />,
    );
    const img = container.querySelector("ol img");
    expect(img?.getAttribute("src")).toBe("/api/uploads/event/abc.webp");
    expect(screen.getByRole("link", { name: "Yılbaşı Gecesi" }).getAttribute("href")).toBe(`/sales-site/${EVENT}`);
  });

  it("kapak görseli yoksa kırık görsel yerine yer tutucu çizer", () => {
    const { container } = render(<LiveVisitorsCard initial={summary()} />);
    expect(container.querySelector("ol img")).toBeNull();
    expect(container.querySelector("ol [data-poster-placeholder]")?.textContent).toBe("Y");
  });

  it("veri yokken boş durum gösterir", () => {
    render(
      <LiveVisitorsCard
        initial={summary({ activeNow: 0, visitorsToday: 0, pageViewsToday: 0, checkoutStartsToday: 0, topEvents: [] })}
      />,
    );
    expect(screen.getByText(/Henüz ziyaret kaydı yok/)).toBeTruthy();
    expect(activeNow().textContent).toContain("0");
  });

  it("görünür sekmede 10 sn'de bir çeker ve değeri günceller", async () => {
    fetchMock.mockImplementation(async () => json(summary({ activeNow: 8 })));
    render(<LiveVisitorsCard initial={summary()} />);
    await tick(LIVE_POLL_MS - 1);
    expect(fetchMock).not.toHaveBeenCalled();
    await tick(1);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock.mock.calls[0]![0]).toBe("/api/site-analytics/live");
    expect(activeNow().textContent).toContain("8");
    await tick(LIVE_POLL_MS);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("sekme gizliyken durur, geri gelince hemen çeker", async () => {
    fetchMock.mockImplementation(async () => json(summary({ activeNow: 5 })));
    render(<LiveVisitorsCard initial={summary()} />);
    act(() => setVisibility("hidden"));
    await tick(LIVE_POLL_MS * 3);
    expect(fetchMock).not.toHaveBeenCalled();

    act(() => setVisibility("visible"));
    await tick(0);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(activeNow().textContent).toContain("5");
    await tick(LIVE_POLL_MS);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("hata olursa son değeri korur ve yeniden dener", async () => {
    fetchMock.mockRejectedValueOnce(new Error("ağ yok"));
    fetchMock.mockResolvedValueOnce(json({ message: "hata" }, 500));
    fetchMock.mockImplementation(async () => json(summary({ activeNow: 9 })));
    render(<LiveVisitorsCard initial={summary()} />);

    await tick(LIVE_POLL_MS);
    expect(activeNow().textContent).toContain("3");
    expect(screen.getByText(/son değer gösteriliyor/)).toBeTruthy();
    await tick(LIVE_POLL_MS);
    expect(activeNow().textContent).toContain("3");
    await tick(LIVE_POLL_MS);
    expect(fetchMock).toHaveBeenCalledTimes(3);
    expect(activeNow().textContent).toContain("9");
    expect(screen.queryByText(/son değer gösteriliyor/)).toBeNull();
  });

  it("oturum bittiyse (401) yoklamayı bırakır ve son değeri gösterir", async () => {
    fetchMock.mockImplementation(async () => json({ message: "Oturum gerekli" }, 401));
    render(<LiveVisitorsCard initial={summary()} />);
    await tick(LIVE_POLL_MS);
    await tick(LIVE_POLL_MS * 3);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(activeNow().textContent).toContain("3");
  });

  it("kaldırılınca yoklama durur", async () => {
    fetchMock.mockImplementation(async () => json(summary()));
    const view = render(<LiveVisitorsCard initial={summary()} />);
    view.unmount();
    await tick(LIVE_POLL_MS * 2);
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
