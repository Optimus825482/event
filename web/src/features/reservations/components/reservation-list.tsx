"use client";

import { useRouter } from "next/navigation";
import Link from "next/link";
import { useState } from "react";
import { ActionButton, ActionIconButton } from "@/components/ui/actions";
import { Checkbox } from "@/components/ui/checkbox";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import {
  DataTable,
  DataTableActions,
  DataTableActionsHead,
  DataTableBody,
  DataTableCell,
  DataTableEmpty,
  DataTableHead,
  DataTableHeader,
  DataTableRow,
  DataTableToolbar,
} from "@/components/ui/data-table";
import { ENTITY_ICONS } from "@/components/ui/icons";
import { useRunAction } from "@/features/customers/components/use-run-action";
import { bulkCancelReservationsAction } from "../actions";
import { displayName, ReservationDetailDialog, type ReservationRowData } from "./reservation-detail-dialog";
import { SeatedBadge } from "./seat-guest-button";
import { ReservationStatusActions } from "./status-actions";
import { ReservationStatusBadge } from "./status-badge";

type Props = {
  eventId: string;
  items: ReservationRowData[];
  canEdit: boolean;
  canOverrideBlacklist: boolean;
};

const cancellable = (row: ReservationRowData) => row.status === "pending" || row.status === "confirmed";

/** Liste: durum rozetleri, çoklu seçim + "Toplu İptal", özet penceresi ve satır işlemleri. */
export function ReservationList({ eventId, items, canEdit, canOverrideBlacklist }: Props) {
  const router = useRouter();
  const { pending, failure, run, clear } = useRunAction();
  const [selected, setSelected] = useState<ReadonlySet<string>>(new Set());
  const [itemsSnapshot, setItemsSnapshot] = useState(items);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [detail, setDetail] = useState<ReservationRowData | null>(null);

  const selectable = canEdit ? items.filter(cancellable) : [];
  const visibleSelected = selectable.filter((r) => selected.has(r.id));
  const allSelected = selectable.length > 0 && selectable.every((r) => selected.has(r.id));

  // Sayfa/filtre değişince görünmeyen seçimler temizlenir; toplu iptal yalnız görüneni kapsar.
  if (itemsSnapshot !== items) {
    setItemsSnapshot(items);
    setSelected((prev) => {
      const visible = new Set(items.map((r) => r.id));
      const next = new Set([...prev].filter((id) => visible.has(id)));
      return next.size === prev.size ? prev : next;
    });
  }

  function toggle(id: string, on: boolean) {
    const next = new Set(selected);
    if (on) next.add(id);
    else next.delete(id);
    setSelected(next);
  }

  function bulkCancel() {
    const ids = visibleSelected.map((r) => r.id);
    run(
      bulkCancelReservationsAction,
      { ids },
      () => {
        setConfirmOpen(false);
        setSelected(new Set());
        router.refresh();
      },
      `${ids.length} rezervasyon iptal edildi`,
    );
  }

  const columnCount = canEdit ? 6 : 5;

  return (
    <div className="space-y-3">
      {canEdit && visibleSelected.length > 0 ? (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-3">
          <span className="text-sm text-red-200">Bu sayfada {visibleSelected.length} seçili</span>
          <div className="flex gap-2">
            <ActionButton action="clear" size="sm" onClick={() => setSelected(new Set())}>
              Seçimi temizle
            </ActionButton>
            <ActionButton action="cancel" size="sm" variant="destructive" onClick={() => setConfirmOpen(true)}>
              Toplu İptal ({visibleSelected.length})
            </ActionButton>
          </div>
        </div>
      ) : null}

      <DataTable
        label="Rezervasyonlar"
        toolbar={<DataTableToolbar title="Rezervasyonlar" icon={<ENTITY_ICONS.reservation />} count={items.length} />}
        minWidth="48rem"
        stickyFirst={!canEdit}
      >
        <DataTableHeader>
          <DataTableRow>
            {canEdit ? (
              <DataTableHead className="w-10" sticky>
                <Checkbox
                  aria-label="Tümünü seç"
                  disabled={selectable.length === 0}
                  checked={allSelected}
                  onCheckedChange={(on) => setSelected(on === true ? new Set(selectable.map((r) => r.id)) : new Set())}
                />
              </DataTableHead>
            ) : null}
            <DataTableHead sticky={canEdit} className={canEdit ? "left-10" : undefined}>
              Misafir
            </DataTableHead>
            <DataTableHead>Masa</DataTableHead>
            <DataTableHead>Kişi</DataTableHead>
            <DataTableHead>Durum</DataTableHead>
            <DataTableActionsHead />
          </DataTableRow>
        </DataTableHeader>
        <DataTableBody>
          {items.length === 0 ? (
            <DataTableEmpty colSpan={columnCount} icon={<ENTITY_ICONS.reservation />} title="Rezervasyon yok" />
          ) : null}
          {items.map((r) => (
            <DataTableRow key={r.id} selected={canEdit ? selected.has(r.id) : undefined}>
              {canEdit ? (
                <DataTableCell className="w-10" sticky>
                  {cancellable(r) ? (
                    <Checkbox
                      aria-label={`${displayName(r)} rezervasyonunu seç`}
                      checked={selected.has(r.id)}
                      onCheckedChange={(on) => toggle(r.id, on === true)}
                    />
                  ) : null}
                </DataTableCell>
              ) : null}
              <DataTableCell sticky={canEdit} className={canEdit ? "left-10" : undefined}>
                <Link href={`/reservations/${eventId}/${r.id}`} className="font-medium text-foreground hover:underline">
                  {displayName(r)}
                </Link>
                <div className="mt-0.5 text-xs text-muted-foreground">
                  Kod: <span className="select-all font-mono tracking-wider">{r.bookingCode}</span>
                </div>
                <div className="text-xs text-muted-foreground">
                  {r.guestPhone ?? ""}
                  {r.isBlacklisted ? <span className="ml-2 text-red-400">Kara listede</span> : null}
                </div>
              </DataTableCell>
              <DataTableCell>{r.tableLabel}</DataTableCell>
              <DataTableCell>
                {r.guestCount} / {r.tableCapacity}
              </DataTableCell>
              <DataTableCell>
                <div className="flex flex-wrap items-center gap-1.5">
                  <ReservationStatusBadge status={r.status} />
                  {r.seatedAt ? <SeatedBadge seatedAt={r.seatedAt} /> : null}
                </div>
              </DataTableCell>
              <DataTableActions>
                <ActionIconButton action="view" label={`${displayName(r)} özeti`} onClick={() => setDetail(r)} />
                <ReservationStatusActions
                  id={r.id}
                  status={r.status}
                  canEdit={canEdit}
                  canOverrideBlacklist={canOverrideBlacklist}
                  isBlacklisted={r.isBlacklisted}
                  compact
                />
              </DataTableActions>
            </DataTableRow>
          ))}
        </DataTableBody>
      </DataTable>

      <ReservationDetailDialog eventId={eventId} row={detail} onClose={() => setDetail(null)} />
      <ConfirmDialog
        open={confirmOpen}
        onOpenChange={(open) => {
          setConfirmOpen(open);
          if (!open) clear();
        }}
        title="Seçili rezervasyonlar iptal edilsin mi?"
        description={`${visibleSelected.length} rezervasyon iptal edilecek ve masaları boşa çıkacak. Bu işlem geri alınamaz.${failure ? ` Hata: ${failure.message}` : ""}`}
        confirmText="Toplu İptal"
        variant="destructive"
        loading={pending}
        onConfirm={bulkCancel}
      />
    </div>
  );
}
