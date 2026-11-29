// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { SeatingTableList } from "@/features/seating/components/seating-table-list";
import type { SeatingTable } from "@/features/seating/queries";

afterEach(cleanup);

const t = (o: Partial<SeatingTable>): SeatingTable => ({
  id: "x",
  label: "X",
  capacity: 8,
  sellableSeats: null,
  effectiveSellable: 8,
  category: "standard",
  allocation: "pending",
  isLoca: false,
  hasActiveReservation: false,
  releasedFromCasinoAt: null,
  ...o,
});

const renderList = (tables: SeatingTable[], emptyMessage?: string) =>
  render(
    <SeatingTableList
      tables={tables}
      selectedIds={new Set()}
      canEdit={false}
      busy={false}
      onToggle={() => {}}
      onToggleAll={() => {}}
      onClassifyOne={async () => true}
      onInvalidInput={() => {}}
      emptyMessage={emptyMessage}
    />,
  );

describe("masa listesi Casino işareti", () => {
  it("rozetsiz masada çıkmaz, Casino'dan bırakılanda çıkar", () => {
    renderList([
      t({ id: "a", label: "A1", releasedFromCasinoAt: new Date("2026-11-29T10:00:00Z") }),
      t({ id: "b", label: "A2" }),
    ]);
    expect(screen.getAllByText("Casino'dan bırakıldı")).toHaveLength(1);
    expect(screen.getByText("A1").closest("tr")?.textContent).toContain("Casino'dan bırakıldı");
    expect(screen.getByText("A2").closest("tr")?.textContent).not.toContain("Casino'dan bırakıldı");
  });

  it("boş liste için verilen mesajı gösterir", () => {
    renderList([], "Casino'dan yeni bırakılmış masa yok.");
    expect(screen.getByText("Casino'dan yeni bırakılmış masa yok.")).toBeTruthy();
  });
});
