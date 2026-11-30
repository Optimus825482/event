"use client";

import { useRouter } from "next/navigation";
import Link from "next/link";
import { useState } from "react";
import { Button, buttonVariants } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { useRunAction } from "@/features/customers/components/use-run-action";
import { cn } from "@/lib/utils";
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

  return (
    <div className="space-y-3">
      {canEdit && visibleSelected.length > 0 ? (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-3">
          <span className="text-sm text-red-200">Bu sayfada {visibleSelected.length} seçili</span>
          <div className="flex gap-2">
            <Button size="sm" variant="ghost" onClick={() => setSelected(new Set())}>
              Seçimi temizle
            </Button>
            <Button size="sm" variant="destructive" onClick={() => setConfirmOpen(true)}>
              Toplu İptal ({visibleSelected.length})
            </Button>
          </div>
        </div>
      ) : null}

      <p className="px-1 text-xs text-muted-foreground md:hidden">
        Tabloyu yatay kaydırarak tüm sütunları görebilirsiniz.
      </p>
      <div className="overflow-x-auto rounded-xl border border-border bg-card">
        <table className="w-full min-w-[48rem] text-sm">
          <thead className="bg-muted/60 text-left text-muted-foreground">
            <tr>
              {canEdit ? (
                <th className="sticky left-0 z-10 w-10 bg-muted p-3">
                  <Checkbox
                    aria-label="Tümünü seç"
                    disabled={selectable.length === 0}
                    checked={allSelected}
                    onCheckedChange={(on) => setSelected(on === true ? new Set(selectable.map((r) => r.id)) : new Set())}
                  />
                </th>
              ) : null}
              <th className={cn("sticky z-10 bg-muted p-3 font-medium", canEdit ? "left-10" : "left-0")}>Misafir</th>
              <th className="p-3 font-medium">Masa</th>
              <th className="p-3 font-medium">Kişi</th>
              <th className="p-3 font-medium">Durum</th>
              <th className="p-3 font-medium">İşlemler</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border/60">
            {items.map((r) => (
              <tr key={r.id} className={selected.has(r.id) ? "bg-purple-500/10" : "hover:bg-muted/50"}>
                {canEdit ? (
                  <td className="sticky left-0 z-10 bg-card p-3">
                    {cancellable(r) ? (
                      <Checkbox
                        aria-label={`${displayName(r)} rezervasyonunu seç`}
                        checked={selected.has(r.id)}
                        onCheckedChange={(on) => toggle(r.id, on === true)}
                      />
                    ) : null}
                  </td>
                ) : null}
                <td className={cn("sticky z-10 bg-card p-3", canEdit ? "left-10" : "left-0")}>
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
                </td>
                <td className="p-3">{r.tableLabel}</td>
                <td className="p-3">
                  {r.guestCount} / {r.tableCapacity}
                </td>
                <td className="p-3">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <ReservationStatusBadge status={r.status} />
                    {r.seatedAt ? <SeatedBadge seatedAt={r.seatedAt} /> : null}
                  </div>
                </td>
                <td className="p-3">
                  <div className="flex flex-wrap items-start gap-2">
                    <Button size="sm" variant="ghost" onClick={() => setDetail(r)}>
                      Özet
                    </Button>
                    <Link
                      href={`/reservations/${eventId}/${r.id}`}
                      className={buttonVariants({ variant: "ghost", size: "sm" })}
                    >
                      QR / Ayrıntı
                    </Link>
                    <ReservationStatusActions
                      id={r.id}
                      status={r.status}
                      canEdit={canEdit}
                      canOverrideBlacklist={canOverrideBlacklist}
                      isBlacklisted={r.isBlacklisted}
                      compact
                    />
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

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
        cancelText="Vazgeç"
        variant="destructive"
        loading={pending}
        onConfirm={bulkCancel}
      />
    </div>
  );
}
