"use client";

import { Plus } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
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
      <span className="inline-flex rounded-full bg-emerald-500/15 px-2 py-0.5 text-xs font-medium text-emerald-700 dark:text-emerald-300">
        Ödendi
      </span>
    );
  }
  if (item.dueDate !== null && item.dueDate < today) {
    return (
      <span className="inline-flex rounded-full bg-red-500/15 px-2 py-0.5 text-xs font-medium text-red-700 dark:text-red-300">
        Gecikti · {formatDue(item.dueDate)}
      </span>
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
    <span className={cn(good ? "text-emerald-700 dark:text-emerald-400" : "text-red-700 dark:text-red-400")}>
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

  return (
    <section
      role="region"
      aria-labelledby="finance-items-heading"
      className="min-w-0 space-y-4 rounded-xl border border-border bg-card p-4 text-card-foreground"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="finance-items-heading" className="text-lg font-semibold">
          {fnb ? "F&B gider kalemleri" : "Gider ve gelir kalemleri"}
        </h2>
        {permissions.create ? (
          <Button type="button" className="h-11" onClick={() => setDialog({ kind: "create" })}>
            <Plus aria-hidden />
            Kalem ekle
          </Button>
        ) : null}
      </div>

      {error ? (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      ) : null}

      {items.length === 0 ? (
        <p className="text-sm text-muted-foreground">
          {fnb
            ? "Henüz gider kalemi yok. Menü, içecek ve personel maliyetlerini buradan ekleyin."
            : "Henüz kalem yok."}
        </p>
      ) : (
        <Table className="min-w-[56rem]">
          <TableHeader>
            <TableRow>
              <TableHead className="sticky left-0 z-10 bg-card">Kalem</TableHead>
              <TableHead>Kategori</TableHead>
              <TableHead className="text-right">Tahmini</TableHead>
              <TableHead className="text-right">Gerçekleşen</TableHead>
              <TableHead className="text-right">Fark</TableHead>
              <TableHead>Ödeme</TableHead>
              {showActions ? (
                <TableHead>
                  <span className="sr-only">İşlemler</span>
                </TableHead>
              ) : null}
            </TableRow>
          </TableHeader>
          <TableBody>
            {groups.map((group) => {
              const estimated = addSigned(...group.rows.map((item) => item.estimatedAmount));
              const actualRows = group.rows.flatMap((item) => (item.actualAmount === null ? [] : [item.actualAmount]));
              const actual = actualRows.length === 0 ? null : addSigned(...actualRows);
              return [
                fnb ? null : (
                  <TableRow key={`${group.direction}-head`} className="hover:bg-transparent">
                    <TableCell
                      colSpan={columnCount}
                      className="bg-muted/40 py-2 text-xs font-semibold tracking-wide text-muted-foreground uppercase"
                    >
                      {GROUP_LABELS[group.direction]}
                    </TableCell>
                  </TableRow>
                ),
                ...group.rows.map((item) => (
                  <TableRow key={item.id}>
                    <TableCell className="sticky left-0 z-10 max-w-72 min-w-44 bg-card whitespace-normal">
                      <p className="font-medium break-words">{item.label}</p>
                      <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">
                        {item.basis === "per_guest" && item.unitAmount !== null ? (
                          <span className="tabular-nums">
                            Kişi başı {formatSignedMoney(item.unitAmount, currency)} × {expectedPeople}
                          </span>
                        ) : null}
                        {!fnb && item.source === "fnb" ? (
                          <span className="rounded-full bg-cyan-500/15 px-2 py-0.5 font-medium text-cyan-700 dark:text-cyan-300">
                            F&amp;B girdi
                          </span>
                        ) : null}
                        {item.tax ? (
                          <span className="rounded-full bg-amber-500/15 px-2 py-0.5 font-medium text-amber-700 dark:text-amber-300">
                            Otomatik · net ücretten hesaplanır
                          </span>
                        ) : null}
                        {item.vendor && !item.tax ? <span className="break-words">{item.vendor}</span> : null}
                      </div>
                      {item.note ? <p className="mt-1 text-xs break-words text-muted-foreground">{item.note}</p> : null}
                    </TableCell>
                    <TableCell>{FINANCE_CATEGORY_LABELS[item.category]}</TableCell>
                    <TableCell className="text-right tabular-nums">
                      {formatSignedMoney(item.estimatedAmount, currency)}
                    </TableCell>
                    <TableCell className="text-right tabular-nums">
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
                    </TableCell>
                    <TableCell className="text-right tabular-nums">
                      <Variance item={item} currency={currency} />
                    </TableCell>
                    <TableCell>
                      <PaymentCell item={item} today={today} />
                    </TableCell>
                    {showActions ? (
                      <TableCell>
                        {item.tax ? null : (
                        <div className="flex gap-2">
                          {permissions.edit ? (
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              className="h-9"
                              onClick={() => setDialog({ kind: "edit", item })}
                              aria-label={`${item.label} kalemini düzenle`}
                            >
                              Düzenle
                            </Button>
                          ) : null}
                          {permissions.delete ? (
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              className="h-9 border-destructive text-destructive"
                              onClick={() => setToDelete(item)}
                              disabled={busy}
                              aria-label={`${item.label} kalemini sil`}
                            >
                              Sil
                            </Button>
                          ) : null}
                        </div>
                        )}
                      </TableCell>
                    ) : null}
                  </TableRow>
                )),
                <TableRow key={`${group.direction}-total`} className="hover:bg-transparent">
                  <TableCell className="sticky left-0 z-10 bg-card font-semibold">
                    {fnb ? "Toplam" : `${FINANCE_DIRECTION_LABELS[group.direction]} toplamı`}
                  </TableCell>
                  <TableCell />
                  <TableCell className="text-right font-semibold tabular-nums">
                    {formatSignedMoney(estimated, currency)}
                  </TableCell>
                  <TableCell className="text-right font-semibold tabular-nums">
                    {actual === null ? "—" : formatSignedMoney(actual, currency)}
                  </TableCell>
                  <TableCell colSpan={showActions ? 3 : 2} />
                </TableRow>,
              ];
            })}
          </TableBody>
        </Table>
      )}

      {footnote ? <p className="text-xs text-muted-foreground">{footnote}</p> : null}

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
