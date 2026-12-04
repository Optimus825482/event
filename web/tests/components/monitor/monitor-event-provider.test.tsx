// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, cleanup, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { MonitorEventProvider, useEventMonitor } from "@/features/monitor/components/monitor-event-provider";
import { LIVE_TIMINGS } from "@/features/monitor/live-controller";
import type { EventMonitor } from "@/features/monitor/snapshot";

class FakeEventSource {
  static readonly CLOSED = 2;
  static instances: FakeEventSource[] = [];
  onopen: (() => void) | null = null;
  onerror: (() => void) | null = null;
  readyState = 0;
  readonly listeners = new Map<string, (() => void)[]>();
  readonly close = vi.fn(() => {
    this.readyState = 2;
  });
  constructor(readonly url: string) {
    FakeEventSource.instances.push(this);
  }
  addEventListener(type: string, listener: () => void) {
    this.listeners.set(type, [...(this.listeners.get(type) ?? []), listener]);
  }
  emit(type: string) {
    for (const listener of this.listeners.get(type) ?? []) listener();
  }
}

const es = () => FakeEventSource.instances[FakeEventSource.instances.length - 1]!;
const SNAPSHOT_URL = "/api/oms/events/E/snapshot";

function Probe() {
  const { monitor, status, lastUpdatedAt, isError, notFound } = useEventMonitor();
  return (
    <dl>
      <dd data-testid="generated">{monitor?.generatedAt ?? "-"}</dd>
      <dd data-testid="status">{status}</dd>
      <dd data-testid="updated">{lastUpdatedAt ?? "-"}</dd>
      <dd data-testid="error">{String(isError)}</dd>
      <dd data-testid="notfound">{String(notFound)}</dd>
    </dl>
  );
}

function renderProvider() {
  const client = new QueryClient({ defaultOptions: { queries: { staleTime: 30_000, refetchOnWindowFocus: false, retry: 1 } } });
  return render(
    <QueryClientProvider client={client}>
      <MonitorEventProvider eventId="E">
        <Probe />
      </MonitorEventProvider>
    </QueryClientProvider>,
  );
}

let fetchMock: ReturnType<typeof vi.fn<(url: string) => Promise<Response>>>;
let assign: ReturnType<typeof vi.fn>;

beforeEach(() => {
  FakeEventSource.instances = [];
  vi.stubGlobal("EventSource", FakeEventSource);
  fetchMock = vi.fn();
  vi.stubGlobal("fetch", fetchMock);
  window.history.pushState({}, "", "/oms/e/E");
  assign = vi.fn();
  vi.stubGlobal("location", { ...window.location, pathname: "/oms/e/E", assign });
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const monitorAt = (generatedAt: string) => ({ generatedAt }) as unknown as EventMonitor;

describe("MonitorEventProvider", () => {
  it("anlık görüntüyü çeker; akış açılıp taze veri varken canlı; iş olayında yeniden çeker", async () => {
    fetchMock.mockImplementation(async () => Response.json(monitorAt("2026-12-04T12:05:00.000Z")));
    renderProvider();
    await waitFor(() => expect(screen.getByTestId("generated")).toHaveTextContent("2026-12-04T12:05:00.000Z"));
    expect(fetchMock).toHaveBeenCalledWith(SNAPSHOT_URL, expect.objectContaining({ cache: "no-store" }));
    expect(screen.getByTestId("updated")).toHaveTextContent("2026-12-04T12:05:00.000Z");
    expect(es().url).toBe("/api/events/E/stream");
    expect(screen.getByTestId("status")).toHaveTextContent("connecting");

    // Akıştan önce çekilen görüntü canlı sayılmaz: açılışta bir kez daha çekilir, o gelince canlı.
    const beforeOpen = fetchMock.mock.calls.length;
    act(() => es().onopen!());
    expect(screen.getByTestId("status")).toHaveTextContent("reconnecting");
    expect(fetchMock.mock.calls.length).toBe(beforeOpen + 1);
    await waitFor(() => expect(screen.getByTestId("status")).toHaveTextContent("live"));
    await new Promise((r) => setTimeout(r, LIVE_TIMINGS.minRefetchGapMs));

    const calls = fetchMock.mock.calls.length;
    fetchMock.mockImplementation(async () => Response.json(monitorAt("2026-12-04T12:06:00.000Z")));
    act(() => es().emit("sales.changed"));
    await waitFor(() => expect(screen.getByTestId("generated")).toHaveTextContent("2026-12-04T12:06:00.000Z"));
    expect(fetchMock.mock.calls.length).toBe(calls + 1);
  });

  it("başarısız çekme: canlı denmez, son güncelleme saatiyle yoklama gösterilir ve 30 sn'de yeniden denenir", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    try {
      fetchMock.mockImplementation(async () => Response.json(monitorAt("2026-12-04T12:05:00.000Z")));
      renderProvider();
      await waitFor(() => expect(screen.getByTestId("generated")).toHaveTextContent("2026-12-04T12:05:00.000Z"));
      act(() => es().onopen!());
      await waitFor(() => expect(screen.getByTestId("status")).toHaveTextContent("live"));
      fetchMock.mockImplementation(async () => new Response("<html>", { status: 500 }));
      act(() => es().emit("finance.changed"));
      await waitFor(() => expect(screen.getByTestId("error")).toHaveTextContent("true"), { timeout: 6_000 });
      expect(screen.getByTestId("status")).toHaveTextContent("polling");
      // Eski veri ve saati gösterilmeye devam eder.
      expect(screen.getByTestId("generated")).toHaveTextContent("2026-12-04T12:05:00.000Z");
      expect(screen.getByTestId("updated")).toHaveTextContent("2026-12-04T12:05:00.000Z");

      const calls = fetchMock.mock.calls.length;
      fetchMock.mockImplementation(async () => Response.json(monitorAt("2026-12-04T12:07:00.000Z")));
      await act(async () => {
        await vi.advanceTimersByTimeAsync(LIVE_TIMINGS.pollMs);
      });
      await waitFor(() => expect(screen.getByTestId("generated")).toHaveTextContent("2026-12-04T12:07:00.000Z"));
      expect(fetchMock.mock.calls.length).toBeGreaterThan(calls);
      expect(screen.getByTestId("error")).toHaveTextContent("false");
      expect(screen.getByTestId("status")).toHaveTextContent("live");
    } finally {
      vi.useRealTimers();
    }
  }, 15_000);

  it("401: tek bir giriş yönlendirmesi; akış kapanır, yeniden deneme ve yoklama yok", async () => {
    fetchMock.mockImplementation(async () => new Response("{}", { status: 401 }));
    renderProvider();
    await waitFor(() => expect(assign).toHaveBeenCalledTimes(1));
    expect(assign).toHaveBeenCalledWith("/login?next=%2Foms%2Fe%2FE");
    expect(FakeEventSource.instances.every((s) => s.close.mock.calls.length > 0)).toBe(true);
    const source = es();
    act(() => {
      source.emit("sales.changed");
      window.dispatchEvent(new Event("online"));
    });
    await new Promise((r) => setTimeout(r, 700));
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(assign).toHaveBeenCalledTimes(1);
    expect(FakeEventSource.instances.filter((s) => s.close.mock.calls.length === 0)).toHaveLength(0);
  });

  it("404: bulunamadı durumu; canlı güncelleme durur", async () => {
    fetchMock.mockImplementation(async () => Response.json({ message: "Etkinlik bulunamadı" }, { status: 404 }));
    renderProvider();
    expect(await screen.findByText("Etkinlik bulunamadı")).toBeInTheDocument();
    expect(screen.queryByTestId("status")).toBeNull();
    expect(FakeEventSource.instances.every((s) => s.close.mock.calls.length > 0)).toBe(true);
    act(() => window.dispatchEvent(new Event("online")));
    await new Promise((r) => setTimeout(r, 700));
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(FakeEventSource.instances.filter((s) => s.close.mock.calls.length === 0)).toHaveLength(0);
    expect(assign).not.toHaveBeenCalled();
  });

  it("sağlayıcı dışında useEventMonitor hata verir", () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    expect(() => render(<Probe />)).toThrow(/MonitorEventProvider/);
  });
});
