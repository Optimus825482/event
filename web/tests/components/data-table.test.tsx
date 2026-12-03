// @vitest-environment jsdom
import { cleanup, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import {
  DataTable,
  DataTableActions,
  DataTableActionsHead,
  DataTableBody,
  DataTableCell,
  DataTableEmpty,
  DataTableFooter,
  DataTableFooterRow,
  DataTableGroupRow,
  DataTableHead,
  DataTableHeader,
  DataTableRow,
  DataTableTotalRow,
  DATA_TABLE_CELL_LINK,
  SimpleDataTable,
  toAriaSort,
} from "@/components/ui/data-table";

afterEach(cleanup);

type Row = { id: string; name: string; total: number; city: string };
const ROWS: Row[] = [
  { id: "a", name: "Ayşe Yılmaz", total: 1200, city: "Girne" },
  { id: "b", name: "Mehmet Demir", total: 850, city: "Lefkoşa" },
];

function Basic({ rows = ROWS }: { rows?: Row[] }) {
  return (
    <DataTable label="Müşteriler" footer="2 kayıt" stickyFirst minWidth={640}>
      <DataTableHeader>
        <DataTableRow>
          <DataTableHead>Ad</DataTableHead>
          <DataTableHead hideBelow="md">Şehir</DataTableHead>
          <DataTableHead numeric>Tutar</DataTableHead>
          <DataTableActionsHead />
        </DataTableRow>
      </DataTableHeader>
      <DataTableBody>
        {rows.length === 0 ? (
          <DataTableEmpty colSpan={4} title="Henüz müşteri yok" description="İlk satıştan sonra burada görünür." />
        ) : (
          rows.map((row) => (
            <DataTableRow key={row.id} selected={row.id === "b"}>
              <DataTableCell primary>{row.name}</DataTableCell>
              <DataTableCell hideBelow="md">{row.city}</DataTableCell>
              <DataTableCell numeric>{row.total}</DataTableCell>
              <DataTableActions>
                <button type="button">Düzenle</button>
              </DataTableActions>
            </DataTableRow>
          ))
        )}
      </DataTableBody>
      <DataTableFooterRow>
        <DataTableCell>Toplam</DataTableCell>
        <DataTableCell hideBelow="md" />
        <DataTableCell numeric>2050</DataTableCell>
        <DataTableCell />
      </DataTableFooterRow>
    </DataTable>
  );
}

describe("DataTable", () => {
  it("anlamsal tablo: adlı tablo, thead/tbody/tfoot, scope'lu başlıklar, odaklanabilir adlı kaydırma alanı", () => {
    const { container } = render(<Basic />);
    const table = screen.getByRole("table", { name: "Müşteriler" });
    expect(table.querySelector("caption")).toBeNull();
    expect(table.getAttribute("aria-label")).toBe("Müşteriler");
    expect(table.querySelector("thead")).not.toBeNull();
    expect(table.querySelector("tbody")).not.toBeNull();
    expect(table.querySelector("tfoot")).not.toBeNull();
    const heads = screen.getAllByRole("columnheader");
    expect(heads.map((th) => th.getAttribute("scope"))).toEqual(["col", "col", "col", "col"]);
    const region = screen.getByRole("region", { name: "Müşteriler tablosu" });
    expect(region.getAttribute("tabindex")).toBe("0");
    expect(table.getAttribute("data-sticky-first")).toBe("true");
    expect((table as HTMLElement).style.minWidth).toBe("640px");
    expect(container.textContent).toContain("2 kayıt");
  });

  it("sayısal sütun sağa yaslı ve tabular-nums; hideBelow dar ekranda gizler", () => {
    render(<Basic />);
    const amountHead = screen.getByRole("columnheader", { name: "Tutar" });
    expect(amountHead.className).toContain("text-right");
    expect(amountHead.className).toContain("tabular-nums");
    const cell = screen.getByRole("cell", { name: "1200" });
    expect(cell.className).toContain("text-right");
    expect(cell.className).toContain("tabular-nums");
    expect(screen.getByRole("columnheader", { name: "Şehir" }).className).toContain("max-md:hidden");
    expect(screen.getByRole("cell", { name: "Girne" }).className).toContain("max-md:hidden");
  });

  it("eylem sütunu: görünmez başlık etiketi, sağa yaslı hücre; seçili satır işaretlenir", () => {
    render(<Basic />);
    expect(screen.getByRole("columnheader", { name: "İşlemler" }).className).toContain("text-right");
    const rows = screen.getAllByRole("row");
    const selected = rows.find((row) => row.getAttribute("data-state") === "selected");
    expect(selected && within(selected).getByText("Mehmet Demir")).toBeTruthy();
    const actions = within(rows[1]!).getByRole("button", { name: "Düzenle" }).closest("td");
    expect(actions?.getAttribute("data-slot")).toBe("data-table-actions");
    expect(actions?.className).toContain("text-right");
  });

  it("toplam satırı tfoot içinde çizilir", () => {
    const { container } = render(<Basic />);
    const tfoot = container.querySelector("tfoot");
    expect(tfoot?.textContent).toContain("Toplam");
    expect(tfoot?.textContent).toContain("2050");
  });

  it("boş durum tüm sütunları kaplar", () => {
    render(<Basic rows={[]} />);
    const cell = screen.getByText("Henüz müşteri yok").closest("td");
    expect(cell?.getAttribute("colspan")).toBe("4");
    expect(screen.getByText("İlk satıştan sonra burada görünür.")).toBeTruthy();
  });

  it("grup satırı colgroup başlığıdır", () => {
    render(
      <DataTable label="Gruplu">
        <DataTableBody>
          <DataTableGroupRow colSpan={3} title="VIP" count={2} />
        </DataTableBody>
      </DataTable>,
    );
    const th = screen.getByRole("columnheader", { name: /VIP/ });
    expect(th.getAttribute("scope")).toBe("colgroup");
    expect(th.getAttribute("colspan")).toBe("3");
  });

  it("toAriaSort yönü aria-sort değerine çevirir", () => {
    expect([toAriaSort("asc"), toAriaSort("desc"), toAriaSort(null)]).toEqual(["ascending", "descending", "none"]);
  });
});

describe("SimpleDataTable", () => {
  const columns = [
    { key: "name", header: "Ad", cell: (row: Row) => row.name },
    { key: "city", header: "Şehir", cell: (row: Row) => row.city, hideBelow: "md" as const },
    { key: "total", header: "Tutar", cell: (row: Row) => row.total, numeric: true },
  ];

  it("sütunları, satırları, eylemleri ve toplamı çizer; ilk sütun vurguludur", () => {
    render(
      <SimpleDataTable
        label="Satışlar"
        columns={columns}
        rows={ROWS}
        rowKey="id"
        actions={(row) => <button type="button">{`${row.name} sil`}</button>}
        totals={{ total: 2050 }}
      />,
    );
    const table = screen.getByRole("table", { name: "Satışlar" });
    expect(screen.getAllByRole("columnheader").map((th) => th.textContent)).toEqual(["Ad", "Şehir", "Tutar", "İşlemler"]);
    expect(within(table).getAllByRole("row")).toHaveLength(1 + ROWS.length + 1);
    expect(screen.getByRole("cell", { name: "Ayşe Yılmaz" }).className).toContain("font-medium");
    expect(screen.getByRole("cell", { name: "850" }).className).toContain("tabular-nums");
    expect(screen.getByRole("button", { name: "Mehmet Demir sil" })).toBeTruthy();
    const tfoot = table.querySelector("tfoot");
    expect(tfoot?.textContent).toContain("Toplam");
    expect(tfoot?.textContent).toContain("2050");
  });

  it("satır yokken boş durumu gösterir, toplamı çizmez", () => {
    render(
      <SimpleDataTable
        label="Satışlar"
        columns={columns}
        rows={[]}
        rowKey={(row) => row.id}
        totals={{ total: 0 }}
        empty={{ title: "Satış yok" }}
      />,
    );
    expect(screen.getByText("Satış yok").closest("td")?.getAttribute("colspan")).toBe("3");
    expect(screen.getByRole("table").querySelector("tfoot")).toBeNull();
  });
});

describe("DataTable ek özellikler", () => {
  it("embedded: dış panel gölgesi yok, ince kenar; varsayılan panel gölgeli", () => {
    const { rerender } = render(
      <DataTable label="Panel" embedded>
        <DataTableBody />
      </DataTable>,
    );
    const embedded = document.querySelector('[data-slot="data-table"]') as HTMLElement;
    expect(embedded.dataset.embedded).toBe("true");
    expect(embedded.className).toContain("rounded-lg");
    expect(embedded.className).not.toContain("shadow-surface");
    rerender(
      <DataTable label="Panel">
        <DataTableBody />
      </DataTable>,
    );
    const normal = document.querySelector('[data-slot="data-table"]') as HTMLElement;
    expect(normal.dataset.embedded).toBeUndefined();
    expect(normal.className).toContain("shadow-surface");
  });

  it("DataTableFooter tek tfoot içinde birden çok toplam satırı taşır; DataTableFooterRow tek satır için çalışır", () => {
    render(
      <DataTable label="Toplamlar">
        <DataTableBody>
          <DataTableRow>
            <DataTableCell>a</DataTableCell>
          </DataTableRow>
          <DataTableTotalRow data-testid="ara">
            <DataTableCell>Ara toplam</DataTableCell>
          </DataTableTotalRow>
        </DataTableBody>
        <DataTableFooter>
          <DataTableTotalRow>
            <DataTableCell>Tahmini</DataTableCell>
          </DataTableTotalRow>
          <DataTableTotalRow>
            <DataTableCell>Gerçekleşen</DataTableCell>
          </DataTableTotalRow>
        </DataTableFooter>
      </DataTable>,
    );
    const table = screen.getByRole("table");
    expect(table.querySelectorAll("tfoot")).toHaveLength(1);
    expect(table.querySelectorAll("tfoot tr")).toHaveLength(2);
    expect(table.querySelector("tbody")?.contains(screen.getByTestId("ara"))).toBe(true);
    expect(screen.getByTestId("ara").className).toContain("font-semibold");
  });

  it("DataTableFooterRow kendi tfoot'unu çizer", () => {
    render(
      <DataTable label="Tek">
        <DataTableBody />
        <DataTableFooterRow>
          <DataTableCell>Toplam</DataTableCell>
        </DataTableFooterRow>
      </DataTable>,
    );
    expect(screen.getByRole("table").querySelectorAll("tfoot")).toHaveLength(1);
  });

  it("DataTableCell as=th satır başlığıdır (scope=row)", () => {
    render(
      <DataTable label="Başlıklı">
        <DataTableBody>
          <DataTableRow>
            <DataTableCell as="th" primary>
              Ayşe
            </DataTableCell>
            <DataTableCell>Girne</DataTableCell>
          </DataTableRow>
        </DataTableBody>
      </DataTable>,
    );
    expect(screen.getByRole("rowheader", { name: "Ayşe" }).getAttribute("scope")).toBe("row");
    expect(screen.getAllByRole("cell")).toHaveLength(1);
  });

  it("SimpleDataTable: rowHeader işaretli sütun th çizer, işaretsizde çıktı değişmez", () => {
    const columns = [
      { key: "name", header: "Ad", cell: (r: Row) => r.name },
      { key: "city", header: "Şehir", cell: (r: Row) => r.city },
    ];
    const { rerender } = render(<SimpleDataTable label="L" columns={columns} rows={ROWS} rowKey="id" />);
    expect(screen.queryAllByRole("rowheader")).toHaveLength(0);
    expect(screen.getAllByRole("cell")).toHaveLength(4);
    rerender(
      <SimpleDataTable label="L" columns={[{ ...columns[0]!, rowHeader: true }, columns[1]!]} rows={ROWS} rowKey="id" />,
    );
    expect(screen.getAllByRole("rowheader")).toHaveLength(2);
    expect(screen.getAllByRole("cell")).toHaveLength(2);
  });

  it("DataTableRow current: aria-current + data-current, aria-selected değil", () => {
    render(
      <DataTable label="Geçerli">
        <DataTableBody>
          <DataTableRow current data-testid="r">
            <DataTableCell>x</DataTableCell>
          </DataTableRow>
        </DataTableBody>
      </DataTable>,
    );
    const row = screen.getByTestId("r");
    expect(row.getAttribute("aria-current")).toBe("true");
    expect(row.dataset.current).toBe("true");
    expect(row.getAttribute("aria-selected")).toBeNull();
  });

  it("DataTableActions gap=text metin düğmeleri arasına boşluk koyar", () => {
    render(
      <DataTable label="Eylemler">
        <DataTableBody>
          <DataTableRow>
            <DataTableActions gap="text" data-testid="a">
              <button type="button">Bir</button>
              <button type="button">İki</button>
            </DataTableActions>
            <DataTableActions data-testid="b">
              <button type="button">Üç</button>
            </DataTableActions>
          </DataTableRow>
        </DataTableBody>
      </DataTable>,
    );
    expect(screen.getByTestId("a").querySelector("div")?.className).toContain("gap-2");
    expect(screen.getByTestId("b").querySelector("div")?.className).toContain("gap-0.5");
  });

  it("DATA_TABLE_CELL_LINK hücre bağlantısı için odak halkası ve alt çizgili hover içerir", () => {
    expect(DATA_TABLE_CELL_LINK).toContain("hover:underline");
    expect(DATA_TABLE_CELL_LINK).toContain("focus-visible:ring-2");
  });
});
