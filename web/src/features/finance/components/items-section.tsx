"use client";

import { useState } from "react";
import { SectionHeading } from "@/components/layout/section-heading";
import { ActionButton, ActionIconButton } from "@/components/ui/actions";
import { Badge } from "@/components/ui/badge";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import {
  DataTable,
  DataTableActions,
  DataTableActionsHead,
  DataTableBody,
  DataTableCell,
  DataTableEmpty,
  DataTableGroupRow,
  DataTableHead,
  DataTableHeader,
  DataTableRow,
  DataTableTotalRow,
} from "@/components/ui/data-table";
import { ENTITY_ICONS, STATUS_ICONS } from "@/components/ui/icons";
import { formatMoney as formatSignedMoney, isNegativeAmount } from "@/features/archive/format";
import { addMoney as addSigned, subMoney } from "@/features/archive/money";
import { cn } from "@/lib/utils";
import { deleteFinanceItemAction, deleteFnbCostAction } from "../actions";
import type { ArtistTaxKind } from "../artist-tax";
import {
  FINANCE_CATEGORY_LABELS,
  FINANCE_DIRECTION_LABELS,
  FINANCE_DIRECTIONS,
  type FinanceDirection,
  type FinanceSource,
} from "../constants";
import { type DialogItem, ItemDialog } from "./item-dialog";
import { useFinanceAction } from "./use-finance-action";

export type ItemRow = DialogItem & {
  actualAmount: string | null;
  actualIsAuto: boolean;
  source: FinanceSource;
  /** Sanatçı ücretinden türetilen vergi satırı; düzenlenmez, ana kalemle birlikte değişir. */
  tax?: ArtistTaxKind | null;
};

type DialogState = { kind: "create" } | { kind: "edit"; item: ItemRow } | null;


const GROUP_LABELS: Record<FinanceDirection, string> = { expense: "Giderler", income: "Gelirler" };

const dueFormat = new Intl.DateTimeFormat("tr-TR", { day: "numeric", month: "short", timeZone: "UTC" });
/** `YYYY-AA-GG` takvim günü; saat dilimi kayması olmasın diye UTC gün olarak biçimlenir. */
const formatDue = (date: string) => dueFormat.format(new Date(`${date}T00:00:00Z`));

function PaymentCell({ item, today }: { item: ItemRow; today: string }) {
  if (item.direction === "income") return <span className="text-muted-foreground">—</span>;
  if (item.paidAt !== null) {
    return (
      <Badge variant="success">
        <STATUS_ICONS.success aria-hidden />
        Ödendi
      </Badge>
    );
  }
  if (item.dueDate !== null && item.dueDate < today) {
    return (
      <Badge variant="destructive">
        <STATUS_ICONS.warning aria-hidden />
        Gecikti · {formatDue(item.dueDate)}
      </Badge>
    );
  }
  return (
    <span className="text-xs text-muted-foreground">
      {item.dueDate === null ? "Ödenmedi" : `Vade ${formatDue(item.dueDate)}`}
    </span>
  );
}

/** Gerçekleşen − tahmini. Giderde artı bütçe aşımıdır (kırmızı), gelirde artı iyidir (yeşil). */
function Variance({ item, currency }: { item: Pick<ItemRow, "direction" | "estimatedAmount" | "actualAmount">; currency: string }) {
  if (item.actualAmount === null) return <span className="text-muted-foreground">—</span>;
  const difference = subMoney(item.actualAmount, item.estimatedAmount);
  if (difference === "0.00") return <span className="text-muted-foreground">0</span>;
  const negative = isNegativeAmount(difference);
  const good = item.direction === "expense" ? negative : !negative;
  return (
    <span className={cn(good ? "text-emerald-400" : "text-red-400")}>
      {negative ? "" : "+"}
      {formatSignedMoney(difference, currency)}
    </span>
  );
}

/**
 * Gider ve gelir kalemleri tablosu; ekleme / düzenleme / silme. `variant="fnb"` F&B panelidir:
 * yalnızca F&B'nin kendi gider kalemleri listelenir ve F&B eylemleri kullanılır.
 */
export function ItemsSection({
  eventId,
  currency,
  items,
  expectedPeople,
  today,
  permissions,
  variant = "finance",
  footnote,
}: {
  eventId: string;
  currency: string;
  items: ItemRow[];
  expectedPeople: number;
  /** Bugünün tarihi (`YYYY-AA-GG`, uygulama saat dilimi); vadesi geçenleri işaretler. */
  today: string;
  permissions: { create: boolean; edit: boolean; delete: boolean };
  variant?: "finance" | "fnb";
  footnote?: string;
}) {
  const [dialog, setDialog] = useState<DialogState>(null);
  const [toDelete, setToDelete] = useState<ItemRow | null>(null);
  const { busy, error, run } = useFinanceAction();
  const fnb = variant === "fnb";

  async function confirmDelete() {
    if (!toDelete) return;
    const id = toDelete.id;
    await run(() => (fnb ? deleteFnbCostAction({ id }) : deleteFinanceItemAction({ id })), "Kalem silindi");
    setToDelete(null);
  }

  const showActions = permissions.edit || permissions.delete;
  const columnCount = showActions ? 7 : 6;
  const groups = FINANCE_DIRECTIONS.map((direction) => ({
    direction,
    rows: items.filter((item) => item.direction === direction),
  })).filter((group) => group.rows.length > 0);

  const title = fnb ? "F&B gider kalemleri" : "Gider ve gelir kalemleri";

  return (
    <section role="region" aria-labelledby="finance-items-heading" className="min-w-0 space-y-3">
      <SectionHeading
        id="finance-items-heading"
        title={title}
        icon={<ENTITY_ICONS.budget />}
        actions={
          permissions.create ? (
            <ActionButton action="add" onClick={() => setDialog({ kind: "create" })}>
              Kalem ekle
            </ActionButton>
          ) : null
        }
      />

      {error ? (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      ) : null}

      <DataTable
        label={`${title} tablosu`}
        minWidth="56rem"
        stickyFirst
        footer={footnote}
      >
        <DataTableHeader>
          <DataTableRow>
            <DataTableHead>Kalem</DataTableHead>
            <DataTableHead>Kategori</DataTableHead>
            <DataTableHead numeric>Tahmini</DataTableHead>
            <DataTableHead numeric>Gerçekleşen</DataTableHead>
            <DataTableHead numeric>Fark</DataTableHead>
            <DataTableHead>Ödeme</DataTableHead>
            {showActions ? <DataTableActionsHead /> : null}
          </DataTableRow>
        </DataTableHeader>
        <DataTableBody>
          {items.length === 0 ? (
            <DataTableEmpty
              colSpan={columnCount}
              icon={<ENTITY_ICONS.budget />}
              title="Henüz kalem yok."
              description={
                fnb ? "Menü, içecek ve personel maliyetlerini buradan ekleyin." : undefined
              }
            />
          ) : null}
          {groups.map((group) => {
            const estimated = addSigned(...group.rows.map((item) => item.estimatedAmount));
            const actualRows = group.rows.flatMap((item) => (item.actualAmount === null ? [] : [item.actualAmount]));
            const actual = actualRows.length === 0 ? null : addSigned(...actualRows);
            return [
              fnb ? null : (
                <DataTableGroupRow
                  key={`${group.direction}-head`}
                  colSpan={columnCount}
                  title={GROUP_LABELS[group.direction]}
                  count={group.rows.length}
                />
              ),
              ...group.rows.map((item) => (
                <DataTableRow key={item.id}>
                  <DataTableCell primary className="max-w-72 min-w-44 whitespace-normal">
                    <p className="font-medium break-words">{item.label}</p>
                    <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">
                      {item.basis === "per_guest" && item.unitAmount !== null ? (
                        <span className="tabular-nums">
                          Kişi başı {formatSignedMoney(item.unitAmount, currency)} × {expectedPeople}
                        </span>
                      ) : null}
                      {!fnb && item.source === "fnb" ? <Badge variant="info">F&amp;B girdi</Badge> : null}
                      {item.tax ? <Badge variant="warning">Otomatik · net ücretten hesaplanır</Badge> : null}
                      {item.vendor && !item.tax ? <span className="break-words">{item.vendor}</span> : null}
                    </div>
                    {item.note ? <p className="mt-1 text-xs break-words text-muted-foreground">{item.note}</p> : null}
                  </DataTableCell>
                  <DataTableCell>{FINANCE_CATEGORY_LABELS[item.category]}</DataTableCell>
                  <DataTableCell numeric>{formatSignedMoney(item.estimatedAmount, currency)}</DataTableCell>
                  <DataTableCell numeric>
                    {item.actualAmount === null ? (
                      <>
                        <span aria-hidden="true">—</span>
                        <span className="sr-only">Girilmedi</span>
                      </>
                    ) : (
                      <>
                        {formatSignedMoney(item.actualAmount, currency)}
                        {item.actualIsAuto ? (
                          <span className="block text-xs font-normal text-muted-foreground">gelen kişiyle hesaplandı</span>
                        ) : null}
                      </>
                    )}
                  </DataTableCell>
                  <DataTableCell numeric>
                    <Variance item={item} currency={currency} />
                  </DataTableCell>
                  <DataTableCell>
                    <PaymentCell item={item} today={today} />
                  </DataTableCell>
                  {showActions ? (
                    <DataTableActions>
                      {item.tax ? null : (
                        <>
                          {permissions.edit ? (
                            <ActionIconButton
                              action="edit"
                              label={`${item.label} kalemini düzenle`}
                              onClick={() => setDialog({ kind: "edit", item })}
                            />
                          ) : null}
                          {permissions.delete ? (
                            <ActionIconButton
                              action="delete"
                              label={`${item.label} kalemini sil`}
                              onClick={() => setToDelete(item)}
                              disabled={busy}
                            />
                          ) : null}
                        </>
                      )}
                    </DataTableActions>
                  ) : null}
                </DataTableRow>
              )),
              <DataTableTotalRow key={`${group.direction}-total`}>
                <DataTableCell>{fnb ? "Toplam" : `${FINANCE_DIRECTION_LABELS[group.direction]} toplamı`}</DataTableCell>
                <DataTableCell />
                <DataTableCell numeric>{formatSignedMoney(estimated, currency)}</DataTableCell>
                <DataTableCell numeric>{actual === null ? "—" : formatSignedMoney(actual, currency)}</DataTableCell>
                <DataTableCell colSpan={showActions ? 3 : 2} />
              </DataTableTotalRow>,
            ];
          })}
        </DataTableBody>
      </DataTable>

      {dialog ? (
        <ItemDialog
          key={dialog.kind === "edit" ? dialog.item.id : "create"}
          eventId={eventId}
          currency={currency}
          expectedPeople={expectedPeople}
          variant={variant}
          item={dialog.kind === "edit" ? dialog.item : null}
          onClose={() => setDialog(null)}
        />
      ) : null}
      <ConfirmDialog
        action="delete"
        open={toDelete !== null}
        onOpenChange={(open) => {
          if (!open) setToDelete(null);
        }}
        title="Kalemi sil"
        description={toDelete ? `"${toDelete.label}" kalemi silinsin mi?` : ""}
        confirmText="Sil"
        variant="destructive"
        loading={busy}
        onConfirm={confirmDelete}
      />
    </section>
  );
}
