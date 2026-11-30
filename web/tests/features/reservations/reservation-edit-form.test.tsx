// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { AvailableTable } from "@/features/reservations/read-service";

const updateReservationAction = vi.fn();

vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }) }));
vi.mock("@/components/ui/toast", () => ({ useToast: () => ({ success: vi.fn(), error: vi.fn() }) }));
vi.mock("@/features/reservations/actions", () => ({
  updateReservationAction: (input: unknown) => updateReservationAction(input),
}));

import { ReservationEditForm } from "@/features/reservations/components/reservation-edit-form";

const table = (override: Partial<AvailableTable>): AvailableTable => ({
  id: "t1",
  label: "A1",
  capacity: 8,
  isLoca: false,
  tableTypeId: null,
  allocation: "casino",
  reservationId: null,
  available: true,
  ...override,
});

const RESERVATION = {
  id: "r1",
  tableId: "t1",
  guestCount: 4,
  guestName: "Ayşe Yılmaz",
  guestPhone: null,
  guestEmail: null,
  specialRequests: null,
};

const tableSelect = () => screen.getByLabelText("Masa") as HTMLSelectElement;
const submitForm = (container: HTMLElement) => fireEvent.submit(container.querySelector("form")!);

beforeEach(() => {
  updateReservationAction.mockResolvedValue({ ok: true, data: { id: "r1", tableId: "t1", guestCount: 4 } });
});
afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe("rezervasyon düzenleme formu masa seçimi", () => {
  it("müsait olmayan mevcut masa listede kalır, devre dışı ve 'Mevcut masa' olarak görünür", () => {
    render(
      <ReservationEditForm
        reservation={RESERVATION}
        tables={[
          table({ id: "t1", allocation: "closed", available: false }),
          table({ id: "t2", label: "B2", capacity: 6 }),
        ]}
      />,
    );

    const select = tableSelect();
    expect(select.value).toBe("t1");
    const current = Array.from(select.options).find((o) => o.value === "t1");
    expect(current?.disabled).toBe(true);
    expect(current?.textContent).toContain("Mevcut masa");
    expect(Array.from(select.options).filter((o) => o.value === "t1")).toHaveLength(1);
  });

  it("masa değişmediyse tableId göndermez", async () => {
    const { container } = render(<ReservationEditForm reservation={RESERVATION} tables={[table({})]} />);

    submitForm(container);
    await waitFor(() => expect(updateReservationAction).toHaveBeenCalledTimes(1));
    expect(updateReservationAction.mock.calls[0]?.[0]).toMatchObject({ id: "r1", tableId: undefined });
  });

  it("kullanıcı başka masa seçerse yeni tableId gönderir", async () => {
    const { container } = render(
      <ReservationEditForm
        reservation={RESERVATION}
        tables={[table({}), table({ id: "t2", label: "B2", capacity: 6 })]}
      />,
    );

    fireEvent.change(tableSelect(), { target: { value: "t2" } });
    submitForm(container);
    await waitFor(() => expect(updateReservationAction).toHaveBeenCalledTimes(1));
    expect(updateReservationAction.mock.calls[0]?.[0]).toMatchObject({ id: "r1", tableId: "t2" });
  });
});
