// @vitest-environment jsdom
// Salon rezervasyonları: Casino masaları, durum süzgeci, sayfalama, masa sayfası bloğu, yükleme / hata / boş durum.
import "@testing-library/jest-dom/vitest";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { EventMonitorValue } from "@/features/monitor/components/monitor-event-provider";
import { buildReservationsModel, type RawReservationRow, type RawTableRow } from "@/features/monitor/reservations-model";
import { monitorFixture } from "../../helpers/monitor-fixtures";

const state = vi.hoisted(() => ({ value: null as unknown as EventMonitorValue }));

vi.mock("@/features/monitor/components/monitor-event-provider", () => ({ useEventMonitor: () => state.value }));
vi.mock("@/features/venue/components/floor-plan-view", () => ({ FloorPlanView: () => <div data-testid="plan-2d" /> }));
vi.mock("@/features/venue/components/floor-plan-3d", () => ({ FloorPlan3D: () => null }));

import { SalonView } from "@/features/monitor/components/salon-view";

const monitor = monitorFixture();
const firstTable = monitor.tables[0]!;
const secondTable = monitor.tables[1]!;

function model(rows: Array<Partial<RawReservationRow> & { id: string; tableId: string; status: RawReservationRow["status"] }>) {
  const tables: RawTableRow[] = monitor.tables.map((t) => ({
    id: t.id,
    label: t.label,
    capacity: t.capacity,
    saleCategory: t.category,
    allocation: t.id === firstTable.id ? "casino" : t.allocation === "casino" ? "online" : t.allocation,
  }));
  const full: RawReservationRow[] = rows.map((r) => ({ guestCount: 2, guestName: null, createdAt: new Date("2027-01-09T10:00:00.000Z"), checkedInAt: null, ...r }));
  return JSON.parse(JSON.stringify(buildReservationsModel(tables, full)));
}

function mockFetch(impl: () => Promise<Response>) {
  const fn = vi.fn(impl);
  vi.stubGlobal("fetch", fn);
  return fn;
}
const ok = (body: unknown) => Promise.resolve(new Response(JSON.stringify(body), { status: 200, headers: { "content-type": "application/json" } }));

function renderSalon() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <SalonView />
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  state.value = { monitor, status: "live", lastUpdatedAt: null, isError: false, notFound: false, refresh: vi.fn() };
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("Salon rezervasyonları", () => {
  it("normal: Casino masası satırı, durum özeti ve liste", async () => {
    const fetchMock = mockFetch(() =>
      ok(
        model([
          { id: "r1", tableId: firstTable.id, status: "confirmed", guestCount: 4, guestName: "Ayşe Yılmaz" },
          { id: "r2", tableId: firstTable.id, status: "checked_in", guestCount: 2 },
          { id: "r3", tableId: secondTable.id, status: "cancelled", guestCount: 3 },
        ]),
      ),
    );
    renderSalon();
    await screen.findByTestId("reservation-list");
    const casino = screen.getByTestId("casino-tables");
    expect(fetchMock).toHaveBeenCalledWith(expect.stringContaining(`/api/oms/events/${monitor.event.id}/reservations`), expect.anything());
    const row = within(casino).getByRole("button", { name: new RegExp(firstTable.label) });
    expect(row).toHaveTextContent("Rezervasyonlu kişi: 6");
    expect(row).toHaveTextContent("Giriş yapan (rez.): 2");
    expect(row).toHaveTextContent(`Kapasite: ${firstTable.capacity}`);
    // yalnızca Casino masası listelenir
    expect(within(casino).getAllByRole("listitem")).toHaveLength(1);

    const section = screen.getByTestId("salon-reservations");
    expect(within(section).getByText("Ayşe Yılmaz")).toBeInTheDocument();
    const cancelled = within(section).getByRole("button", { name: /İptal edildi/ });
    expect(cancelled).toHaveTextContent("1 rezervasyon · 3 kişi");
    expect(within(section).getByRole("button", { name: /Gelmedi/ })).toHaveTextContent("0 rezervasyon · 0 kişi");
    expect(section.querySelectorAll("[data-reservation]")).toHaveLength(3);
  });

  it("Tümü çipi yalnızca etkin rezervasyonların kişi sayısını gösterir (iptal ve gelmedi hariç)", async () => {
    mockFetch(() =>
      ok(
        model([
          { id: "r1", tableId: firstTable.id, status: "confirmed", guestCount: 4 },
          { id: "r2", tableId: firstTable.id, status: "cancelled", guestCount: 6 },
          { id: "r3", tableId: secondTable.id, status: "no_show", guestCount: 4 },
        ]),
      ),
    );
    renderSalon();
    await screen.findByTestId("reservation-list");
    const all = within(screen.getByTestId("salon-reservations")).getByRole("button", { name: /Tümü/ });
    expect(all).toHaveTextContent("3 rezervasyon · 4 kişi");
  });

  it("ilk getirme bitmeden gelen anlık görüntü tiki yinelenen istek atmaz", async () => {
    const fetchMock = mockFetch(() => ok(model([{ id: "r1", tableId: firstTable.id, status: "pending" }])));
    const view = renderSalon();
    state.value = { ...state.value, lastUpdatedAt: "2027-01-09T10:05:00.000Z" };
    view.rerender(
      <QueryClientProvider client={new QueryClient()}>
        <SalonView />
      </QueryClientProvider>,
    );
    await screen.findByTestId("reservation-list");
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("boş etkinlik: Casino masası yok ve rezervasyon yok mesajı", async () => {
    mockFetch(() => ok(model([])));
    renderSalon();
    expect(await screen.findByText("Bu etkinlikte rezervasyon yok")).toBeInTheDocument();
  });

  it("yükleme iskeleti sonra veri", async () => {
    mockFetch(() => ok(model([{ id: "r1", tableId: firstTable.id, status: "pending" }])));
    renderSalon();
    expect(screen.getAllByText("Rezervasyonlar yükleniyor").length).toBeGreaterThan(0);
    await screen.findByTestId("reservation-list");
    expect(screen.queryByText("Rezervasyonlar yükleniyor")).toBeNull();
  });

  it("hata: Yeniden dene yeniden çeker ve veriyi gösterir", async () => {
    let calls = 0;
    mockFetch(() => (++calls <= 2 ? Promise.resolve(new Response(JSON.stringify({ message: "x" }), { status: 500 })) : ok(model([{ id: "r1", tableId: firstTable.id, status: "pending" }]))));
    renderSalon();
    const alerts = await screen.findAllByRole("alert", {}, { timeout: 4000 });
    expect(alerts.length).toBe(2);
    const retry = within(screen.getByTestId("salon-reservations")).getByRole("button", { name: "Yeniden dene" });
    fireEvent.click(retry);
    await screen.findByTestId("reservation-list");
    expect(calls).toBe(3);
  });

  it("durum çipi süzgeçtir: aria-pressed, yalnızca o durum, tekrar basınca kalkar", async () => {
    mockFetch(() =>
      ok(
        model([
          { id: "r1", tableId: firstTable.id, status: "confirmed" },
          { id: "r2", tableId: firstTable.id, status: "cancelled" },
          { id: "r3", tableId: secondTable.id, status: "no_show" },
        ]),
      ),
    );
    renderSalon();
    await screen.findByTestId("reservation-list");
    const section = screen.getByTestId("salon-reservations");
    const chip = within(section).getByRole("button", { name: /İptal edildi/ });
    expect(chip).toHaveAttribute("aria-pressed", "false");
    fireEvent.click(chip);
    expect(chip).toHaveAttribute("aria-pressed", "true");
    expect(section.querySelectorAll("[data-reservation]")).toHaveLength(1);
    expect(section.querySelector('[data-reservation="r2"]')).not.toBeNull();
    fireEvent.click(chip);
    expect(chip).toHaveAttribute("aria-pressed", "false");
    expect(section.querySelectorAll("[data-reservation]")).toHaveLength(3);
  });

  it("Casino masasına dokunmak mevcut masa sayfasını rezervasyon bloğuyla açar", async () => {
    mockFetch(() =>
      ok(
        model([
          { id: "r1", tableId: firstTable.id, status: "confirmed", guestCount: 5 },
          { id: "r2", tableId: secondTable.id, status: "pending", guestCount: 9 },
        ]),
      ),
    );
    renderSalon();
    await screen.findByTestId("reservation-list");
    const casino = screen.getByTestId("casino-tables");
    expect(screen.queryByTestId("table-sheet")).toBeNull();
    fireEvent.click(within(casino).getByRole("button", { name: new RegExp(firstTable.label) }));
    const sheet = await screen.findByTestId("table-sheet");
    const block = within(sheet).getByTestId("table-reservations");
    expect(within(block).getByText("5 kişi")).toBeInTheDocument();
    expect(within(block).getByText("Onaylı")).toBeInTheDocument();
    expect(within(block).queryByText("9 kişi")).toBeNull();
  });

  it("500 rezervasyon 50'şer sayfalanır", async () => {
    const rows = Array.from({ length: 500 }, (_, i) => ({ id: `r${i}`, tableId: firstTable.id, status: "pending" as const, guestCount: 1 }));
    mockFetch(() => ok(model(rows)));
    renderSalon();
    const section = await screen.findByTestId("salon-reservations");
    await waitFor(() => expect(section.querySelectorAll("[data-reservation]")).toHaveLength(50));
    fireEvent.click(within(section).getByRole("button", { name: /Daha fazla göster/ }));
    expect(section.querySelectorAll("[data-reservation]")).toHaveLength(100);
    for (let i = 0; i < 8; i++) fireEvent.click(within(section).getByRole("button", { name: /Daha fazla göster/ }));
    expect(section.querySelectorAll("[data-reservation]")).toHaveLength(500);
    expect(within(section).queryByRole("button", { name: /Daha fazla göster/ })).toBeNull();
  });
});
