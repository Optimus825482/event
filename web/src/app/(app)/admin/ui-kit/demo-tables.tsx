import { ActionButton, ActionIconButton } from "@/components/ui/actions";
import { Badge } from "@/components/ui/badge";
import {
  DATA_TABLE_CELL_LINK,
  DataTable,
  DataTableActions,
  DataTableActionsHead,
  DataTableBody,
  DataTableCell,
  DataTableFooter,
  DataTableFooterRow,
  DataTableGroupRow,
  DataTableHead,
  DataTableHeader,
  DataTableRow,
  DataTableSortButton,
  DataTableToolbar,
  DataTableTotalRow,
  SimpleDataTable,
  toAriaSort,
} from "@/components/ui/data-table";
import { ENTITY_ICONS, STATUS_ICONS } from "@/components/ui/icons";
import { Input } from "@/components/ui/input";
import { SURFACE, SURFACE_PADDING } from "@/components/ui/surface";
import { formatCurrency } from "@/lib/money-format";
import { cn } from "@/lib/utils";

type Status = "paid" | "pending" | "cancelled";

type Sale = {
  id: string;
  buyer: string;
  table: string;
  zone: "VIP" | "Salon";
  seats: number;
  amount: string;
  status: Status;
};

const SALES: Sale[] = [
  { id: "S-1041", buyer: "Ayşe Yılmaz", table: "A-12", zone: "VIP", seats: 8, amount: "24000.00", status: "paid" },
  { id: "S-1042", buyer: "Mehmet Demir", table: "A-14", zone: "VIP", seats: 6, amount: "18000.00", status: "pending" },
  { id: "S-1043", buyer: "Elif Şahin Karaoğlu", table: "B-03", zone: "Salon", seats: 4, amount: "7200.00", status: "paid" },
  { id: "S-1044", buyer: "Can Öztürk", table: "B-07", zone: "Salon", seats: 2, amount: "3600.00", status: "cancelled" },
  { id: "S-1045", buyer: "Zeynep Arslan", table: "B-09", zone: "Salon", seats: 10, amount: "18000.00", status: "paid" },
];

const STATUS: Record<Status, { label: string; variant: "success" | "warning" | "destructive"; icon: keyof typeof STATUS_ICONS }> = {
  paid: { label: "Ödendi", variant: "success", icon: "success" },
  pending: { label: "Bekliyor", variant: "warning", icon: "pending" },
  cancelled: { label: "İptal", variant: "destructive", icon: "cancelled" },
};

function StatusBadge({ status }: { status: Status }) {
  const meta = STATUS[status];
  const Icon = STATUS_ICONS[meta.icon];
  return (
    <Badge variant={meta.variant}>
      <Icon aria-hidden="true" />
      {meta.label}
    </Badge>
  );
}

const sum = (rows: Sale[]) => rows.reduce((total, row) => total + Number(row.amount), 0).toFixed(2);
const money = (amount: string) => formatCurrency(amount, "TRY");

/** Ana demo: araç çubuğu, sıralama başlığı, gruplu satırlar, durum rozetleri, satır eylemleri, toplam satırı. */
export function SalesTableDemo() {
  const groups = (["VIP", "Salon"] as const).map((zone) => ({ zone, rows: SALES.filter((s) => s.zone === zone) }));
  const TicketIcon = ENTITY_ICONS.ticket;
  return (
    <DataTable
      label="Masa satışları"
      minWidth={760}
      stickyFirst
      toolbar={
        <DataTableToolbar
          title="Masa satışları"
          icon={<TicketIcon />}
          count={SALES.length}
          description="Gala Gecesi · 31 Aralık"
        >
          <form role="search" className="flex items-center gap-2" action="#tablolar">
            <Input name="q" placeholder="Alıcı ya da masa ara" aria-label="Alıcı ya da masa ara" className="h-8 w-44" />
            <ActionButton action="search" type="submit" size="sm" iconOnly />
          </form>
          <ActionButton action="export" size="sm" />
          <ActionButton action="create" size="sm" href="#tablolar">
            Yeni satış
          </ActionButton>
        </DataTableToolbar>
      }
      footer="Örnek veri · 5 kayıt gösteriliyor"
    >
      <DataTableHeader>
        <DataTableRow>
          <DataTableHead aria-sort={toAriaSort("asc")}>
            <DataTableSortButton direction="asc" href="#tablolar">
              Alıcı
            </DataTableSortButton>
          </DataTableHead>
          <DataTableHead>Masa</DataTableHead>
          <DataTableHead numeric hideBelow="sm">
            Kişi
          </DataTableHead>
          <DataTableHead aria-sort={toAriaSort(null)} numeric>
            <DataTableSortButton href="#tablolar">Tutar</DataTableSortButton>
          </DataTableHead>
          <DataTableHead>Durum</DataTableHead>
          <DataTableActionsHead />
        </DataTableRow>
      </DataTableHeader>
      <DataTableBody>
        {groups.map(({ zone, rows }) => [
          <DataTableGroupRow
            key={`g-${zone}`}
            colSpan={6}
            title={zone}
            count={`${rows.length} masa`}
            aside={money(sum(rows))}
          />,
          ...rows.map((sale) => (
            <DataTableRow key={sale.id} selected={sale.id === "S-1042"}>
              <DataTableCell primary>
                <span className="block">{sale.buyer}</span>
                <span className="block text-xs font-normal text-muted-foreground">{sale.id}</span>
              </DataTableCell>
              <DataTableCell>{sale.table}</DataTableCell>
              <DataTableCell numeric hideBelow="sm">
                {sale.seats}
              </DataTableCell>
              <DataTableCell numeric>{money(sale.amount)}</DataTableCell>
              <DataTableCell>
                <StatusBadge status={sale.status} />
              </DataTableCell>
              <DataTableActions>
                <ActionIconButton action="view" label={`${sale.buyer} satışını incele`} href="#tablolar" />
                <ActionIconButton action="edit" label={`${sale.buyer} satışını düzenle`} href="#tablolar" />
                <ActionIconButton action="delete" label={`${sale.buyer} satışını sil`} />
              </DataTableActions>
            </DataTableRow>
          )),
        ])}
      </DataTableBody>
      <DataTableFooterRow>
        <DataTableCell>Toplam</DataTableCell>
        <DataTableCell />
        <DataTableCell numeric hideBelow="sm">
          {SALES.reduce((n, s) => n + s.seats, 0)}
        </DataTableCell>
        <DataTableCell numeric>{money(sum(SALES))}</DataTableCell>
        <DataTableCell />
        <DataTableCell />
      </DataTableFooterRow>
    </DataTable>
  );
}

type Shift = { id: string; name: string; role: string; dept: string; phone: string; start: string; end: string; hours: number; rate: string };

const SHIFTS: Shift[] = [
  { id: "1", name: "Deniz Kaya", role: "Şef garson", dept: "F&B", phone: "0533 412 11 20", start: "18:00", end: "02:00", hours: 8, rate: "450.00" },
  { id: "2", name: "Burak Aydın", role: "Barmen", dept: "F&B", phone: "0542 880 31 05", start: "19:00", end: "03:00", hours: 8, rate: "400.00" },
  { id: "3", name: "Selin Çelik", role: "Karşılama", dept: "Entertainment", phone: "0548 220 90 44", start: "17:30", end: "23:30", hours: 6, rate: "380.00" },
  { id: "4", name: "Ömer Güneş", role: "Güvenlik", dept: "Operasyon", phone: "0533 600 17 81", start: "16:00", end: "04:00", hours: 12, rate: "350.00" },
];

/** Geniş tablo: SimpleDataTable + sabit ilk sütun + dar ekranda gizlenen sütunlar + zebra. */
export function WideTableDemo() {
  return (
    <SimpleDataTable
      label="Vardiya planı"
      toolbar={<DataTableToolbar title="Vardiya planı (geniş tablo)" count={SHIFTS.length} description="Yatay kaydırın: ad sütunu sabit kalır." />}
      minWidth={1100}
      stickyFirst
      zebra
      rows={SHIFTS}
      rowKey="id"
      columns={[
        { key: "name", header: "Personel", cell: (s) => s.name },
        { key: "role", header: "Görev", cell: (s) => s.role },
        { key: "dept", header: "Departman", cell: (s) => s.dept, hideBelow: "md" },
        { key: "phone", header: "Telefon", cell: (s) => s.phone, muted: true, hideBelow: "lg" },
        { key: "start", header: "Başlangıç", cell: (s) => s.start, numeric: true },
        { key: "end", header: "Bitiş", cell: (s) => s.end, numeric: true },
        { key: "hours", header: "Saat", cell: (s) => s.hours, numeric: true },
        { key: "rate", header: "Saatlik", cell: (s) => money(s.rate), numeric: true },
        { key: "total", header: "Tutar", cell: (s) => money((Number(s.rate) * s.hours).toFixed(2)), numeric: true },
      ]}
      totals={{
        hours: SHIFTS.reduce((n, s) => n + s.hours, 0),
        total: money(SHIFTS.reduce((n, s) => n + Number(s.rate) * s.hours, 0).toFixed(2)),
      }}
      actions={(s) => (
        <>
          <ActionIconButton action="edit" label={`${s.name} vardiyasını düzenle`} />
          <ActionIconButton action="remove" label={`${s.name} vardiyadan kaldır`} />
        </>
      )}
    />
  );
}

/** Boş durum + sıkışık (dense) tablo. */
export function EmptyAndDenseDemo() {
  const InvitationIcon = ENTITY_ICONS.invitation;
  return (
    <div className="grid items-start gap-4 lg:grid-cols-2">
      <SimpleDataTable
        label="Davetiyeler"
        toolbar={<DataTableToolbar title="Davetiyeler" count={0} icon={<InvitationIcon />} />}
        rows={[] as { id: string; name: string }[]}
        rowKey="id"
        columns={[
          { key: "name", header: "Misafir", cell: (r) => r.name },
          { key: "sent", header: "Gönderim", cell: () => "—" },
        ]}
        empty={{
          title: "Henüz davetiye yok",
          description: "İlk davetiyeyi oluşturduğunuzda burada listelenir.",
          icon: <InvitationIcon />,
          action: <ActionButton action="create" size="sm">Yeni davetiye</ActionButton>,
        }}
      />
      <SimpleDataTable
        label="Fiyat listesi"
        toolbar={<DataTableToolbar title="Fiyat listesi (dense)" count={3} />}
        dense
        rows={[
          { id: "vip", name: "VIP masa", price: "3000.00" },
          { id: "salon", name: "Salon masa", price: "1800.00" },
          { id: "bar", name: "Bar sandalye", price: "900.00" },
        ]}
        rowKey="id"
        columns={[
          { key: "name", header: "Kategori", cell: (r) => r.name },
          { key: "price", header: "Kişi başı", cell: (r) => money(r.price), numeric: true },
        ]}
        actions={(r) => <ActionIconButton action="edit" label={`${r.name} fiyatını düzenle`} />}
      />
    </div>
  );
}

/** Panel içinde panel olmayan tablo: `embedded`, satır başlığı, geçerli satır, hücre bağlantısı, ara toplam ve çok satırlı toplam bandı. */
export function EmbeddedTableDemo() {
  const money = (n: number) => formatCurrency(n.toFixed(2), "TRY");
  return (
    <section className={cn(SURFACE, SURFACE_PADDING.md, "space-y-3")} aria-labelledby="embedded-demo-heading">
      <h3 id="embedded-demo-heading" className="text-sm font-semibold text-slate-300">
        Panel içinde tablo · <code className="font-mono text-xs">embedded</code>
      </h3>
      <DataTable label="Gider kalemleri" embedded minWidth={520}>
        <DataTableHeader>
          <DataTableRow>
            <DataTableHead>Kalem</DataTableHead>
            <DataTableHead numeric>Tutar</DataTableHead>
            <DataTableActionsHead />
          </DataTableRow>
        </DataTableHeader>
        <DataTableBody>
          <DataTableGroupRow colSpan={3} title="Sahne" count="2 kalem" />
          <DataTableRow current>
            <DataTableCell as="th" primary>
              <a href="#tablolar" className={DATA_TABLE_CELL_LINK}>
                Işık sistemi
              </a>
              <span className="block text-xs font-normal text-muted-foreground">Geçerli satır · current</span>
            </DataTableCell>
            <DataTableCell numeric>{money(18000)}</DataTableCell>
            <DataTableActions gap="text">
              <ActionButton action="edit" size="sm" href="#tablolar" />
              <ActionButton action="remove" size="sm" />
            </DataTableActions>
          </DataTableRow>
          <DataTableRow>
            <DataTableCell as="th" primary>
              Ses sistemi
            </DataTableCell>
            <DataTableCell numeric>{money(12500)}</DataTableCell>
            <DataTableActions gap="text">
              <ActionButton action="edit" size="sm" href="#tablolar" />
              <ActionButton action="remove" size="sm" />
            </DataTableActions>
          </DataTableRow>
          <DataTableTotalRow>
            <DataTableCell>Sahne toplamı</DataTableCell>
            <DataTableCell numeric>{money(30500)}</DataTableCell>
            <DataTableCell />
          </DataTableTotalRow>
        </DataTableBody>
        <DataTableFooter>
          <DataTableTotalRow>
            <DataTableCell>Tahmini toplam</DataTableCell>
            <DataTableCell numeric>{money(30500)}</DataTableCell>
            <DataTableCell />
          </DataTableTotalRow>
          <DataTableTotalRow>
            <DataTableCell>Gerçekleşen</DataTableCell>
            <DataTableCell numeric>{money(29800)}</DataTableCell>
            <DataTableCell />
          </DataTableTotalRow>
        </DataTableFooter>
      </DataTable>
    </section>
  );
}
