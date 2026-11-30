// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ReservationRowData } from "@/features/reservations/components/reservation-detail-dialog";

const bulkCancelReservationsAction = vi.fn();

vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }) }));
vi.mock("@/components/ui/toast", () => ({ useToast: () => ({ success: vi.fn(), error: vi.fn() }) }));
vi.mock("@/features/reservations/actions", () => ({
  bulkCancelReservationsAction: (input: unknown) => bulkCancelReservationsAction(input),
  cancelReservationAction: vi.fn(),
  changeReservationStatusAction: vi.fn(),
  markReservationSeatedAction: vi.fn(),
}));

import { ReservationList } from "@/features/reservations/components/reservation-list";

const row = (override: Partial<ReservationRowData>): ReservationRowData => ({
  id: "r1",
  bookingCode: "ABC123",
  status: "pending",
  guestName: "Ayşe Yılmaz",
  customerName: null,
  guestPhone: null,
  guestEmail: null,
  tableLabel: "A1",
  tableCapacity: 8,
  guestCount: 4,
  specialRequests: null,
  isBlacklisted: false,
  seatedAt: null,
  ...override,
});

const list = (items: ReservationRowData[]) => (
  <ReservationList eventId="e1" items={items} canEdit canOverrideBlacklist={false} />
);

beforeEach(() => {
  bulkCancelReservationsAction.mockResolvedValue({ ok: true, data: {} });
});
afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe("rezervasyon listesi çoklu seçim", () => {
  it("sayfa değişince görünmeyen seçimler temizlenir, sayaç 'Bu sayfada' der", () => {
    const { rerender } = render(list([row({ id: "r1", guestName: "Ayşe" }), row({ id: "r2", guestName: "Mehmet" })]));
    fireEvent.click(screen.getByLabelText("Tümünü seç"));
    expect(screen.getByText("Bu sayfada 2 seçili")).toBeTruthy();

    rerender(list([row({ id: "r2", guestName: "Mehmet" }), row({ id: "r3", guestName: "Zeynep" })]));
    expect(screen.getByText("Bu sayfada 1 seçili")).toBeTruthy();
    expect(screen.getByLabelText("Mehmet rezervasyonunu seç").getAttribute("aria-checked")).toBe("true");
    expect(screen.getByLabelText("Zeynep rezervasyonunu seç").getAttribute("aria-checked")).toBe("false");

    // Geri dönüşte görünmeyen sayfadaki seçim geri gelmemeli.
    rerender(list([row({ id: "r1", guestName: "Ayşe" }), row({ id: "r2", guestName: "Mehmet" })]));
    expect(screen.getByLabelText("Ayşe rezervasyonunu seç").getAttribute("aria-checked")).toBe("false");
    expect(screen.getByText("Bu sayfada 1 seçili")).toBeTruthy();
  });

  it("toplu iptal yalnız görünen seçimleri gönderir", async () => {
    const { rerender } = render(list([row({ id: "r1", guestName: "Ayşe" }), row({ id: "r2", guestName: "Mehmet" })]));
    fireEvent.click(screen.getByLabelText("Tümünü seç"));

    // Sayfa 2: r1 artık görünmüyor; seçim yalnız r2'ye daralmalı.
    rerender(list([row({ id: "r2", guestName: "Mehmet" }), row({ id: "r3", guestName: "Zeynep" })]));

    fireEvent.click(screen.getByRole("button", { name: "Toplu İptal (1)" }));
    fireEvent.click(screen.getByRole("button", { name: "Toplu İptal" }));

    await waitFor(() => expect(bulkCancelReservationsAction).toHaveBeenCalledTimes(1));
    expect(bulkCancelReservationsAction.mock.calls[0]?.[0]).toEqual({ ids: ["r2"] });
  });
});
