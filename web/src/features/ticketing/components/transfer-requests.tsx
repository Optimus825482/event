"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { ActionIconButton } from "@/components/ui/actions";
import { Badge } from "@/components/ui/badge";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { DataTableToolbar, SimpleDataTable } from "@/components/ui/data-table";
import { ACTION_ICONS, SECTION_ICONS, STATUS_ICONS } from "@/components/ui/icons";
import { SectionHeading } from "@/components/layout/section-heading";
import { useToast } from "@/components/ui/toast";
import { formatCurrency } from "@/lib/money-format";
import { cn, formatDate } from "@/lib/utils";
import { approveTransferAction, rejectTransferAction } from "../actions";

export type TransferRequestView = {
  id: string;
  status: "pending" | "approved" | "rejected";
  ticketCount: number;
  sourceAmount: string;
  targetAmount: string;
  currency: string;
  note: string | null;
  decisionNote: string | null;
  buyerName: string;
  sourcePnr: string | null;
  sourceEventName: string;
  targetEventId: string;
  targetEventName: string;
  targetStartsAt: string;
  targetOrderId: string;
  targetPnr: string | null;
  seats: string[];
  requestedBy: string | null;
  decidedBy: string | null;
  createdAt: string;
  decidedAt: string | null;
};

const TONES = {
  pending: { variant: "warning", Icon: STATUS_ICONS.pending, label: "Onay bekliyor" },
  approved: { variant: "success", Icon: STATUS_ICONS.success, label: "Onaylandı" },
  rejected: { variant: "destructive", Icon: STATUS_ICONS.error, label: "Reddedildi" },
} as const;

const linkClass =
  "rounded-sm font-medium text-blue-400 underline-offset-2 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-500";

function StatusBadge({ status }: { status: TransferRequestView["status"] }) {
  const { variant, Icon, label } = TONES[status];
  return (
    <Badge variant={variant} className="whitespace-nowrap">
      <Icon aria-hidden />
      {label}
    </Badge>
  );
}

type Pending = { id: string; kind: "approve" | "reject" | "withdraw" } | null;

const DIALOGS = {
  approve: {
    title: "Aktarım onaylansın mı?",
    description:
      "Biletler hedef etkinlikte kesilecek ve müşteriye e-bilet gönderilecek. Kaynak biletler aktarıldı olarak işaretlenir.",
    confirmText: "Onayla",
    action: "approve",
    variant: "default",
  },
  reject: {
    title: "Talep reddedilsin mi?",
    description: "Hedef etkinlikte tutulan koltuklar bırakılır; biletler açık bilet olarak kalır.",
    confirmText: "Reddet",
    action: "reject",
    variant: "destructive",
  },
  withdraw: {
    title: "Talep geri çekilsin mi?",
    description: "Hedef etkinlikte tutulan koltuklar bırakılır; biletler açık bilet olarak kalır.",
    confirmText: "Geri çek",
    action: "undo",
    variant: "destructive",
  },
} as const;

export function TransferRequests({
  rows,
  canApprove,
  canRequest,
}: {
  rows: TransferRequestView[];
  canApprove: boolean;
  canRequest: boolean;
}) {
  const router = useRouter();
  const toast = useToast();
  const [pending, setPending] = useState<Pending>(null);
  const [busy, setBusy] = useState(false);

  async function run() {
    if (!pending) return;
    setBusy(true);
    try {
      if (pending.kind === "approve") {
        const res = await approveTransferAction({ id: pending.id });
        if (!res.ok) {
          toast.error(res.message);
          return;
        }
        toast.success(
          `Aktarım onaylandı${res.data.emailSent ? "; e-bilet gönderildi" : "; e-bilet gönderilemedi, sipariş ekranından yeniden gönderin"}`,
        );
      } else {
        const res = await rejectTransferAction({
          id: pending.id,
          ...(pending.kind === "withdraw" ? { note: "Talep geri çekildi" } : {}),
        });
        if (!res.ok) {
          toast.error(res.message);
          return;
        }
        toast.success(pending.kind === "withdraw" ? "Talep geri çekildi" : "Talep reddedildi");
      }
      setPending(null);
      router.refresh();
    } catch {
      toast.error("Beklenmeyen bir hata oluştu");
    } finally {
      setBusy(false);
    }
  }

  function actions(row: TransferRequestView) {
    if (row.status !== "pending") return null;
    const who = row.buyerName || row.sourcePnr || "talep";
    if (canApprove) {
      return (
        <>
          <ActionIconButton action="approve" label={`Onayla: ${who}`} onClick={() => setPending({ id: row.id, kind: "approve" })} />
          <ActionIconButton action="reject" label={`Reddet: ${who}`} onClick={() => setPending({ id: row.id, kind: "reject" })} />
        </>
      );
    }
    if (canRequest) {
      return (
        <ActionIconButton action="undo" label={`Geri çek: ${who}`} onClick={() => setPending({ id: row.id, kind: "withdraw" })} />
      );
    }
    return null;
  }

  function decision(row: TransferRequestView) {
    if (row.status === "pending") return null;
    return (
      <>
        {row.decisionNote ? (
          <p className="text-xs break-words text-muted-foreground">Karar notu: {row.decisionNote}</p>
        ) : null}
        <p className="text-xs text-muted-foreground">
          {row.decidedBy ?? "—"}
          {row.decidedAt ? ` · ${formatDate(row.decidedAt, "datetime")}` : ""}
        </p>
        {row.status === "approved" ? (
          <Link
            href={`/events/${row.targetEventId}/orders/${row.targetOrderId}`}
            className={cn(linkClass, "inline-flex min-h-8 items-center gap-1 text-xs")}
          >
            Yeni PNR: {row.targetPnr ?? "—"}
            <ACTION_ICONS.next aria-hidden className="size-3" />
          </Link>
        ) : null}
      </>
    );
  }

  const d = pending ? DIALOGS[pending.kind] : null;

  return (
    <section aria-labelledby="transfer-requests-heading" className="space-y-3">
      <SectionHeading id="transfer-requests-heading" title="Aktarım talepleri" icon={<SECTION_ICONS.orders />} />
      {rows.length === 0 ? (
        <p className="text-sm text-muted-foreground">Henüz aktarım talebi yok.</p>
      ) : (
        <SimpleDataTable
          label="Aktarım talepleri"
          toolbar={<DataTableToolbar title="Aktarım talepleri" icon={<SECTION_ICONS.orders />} count={rows.length} />}
          minWidth={1024}
          stickyFirst
          rows={rows}
          rowKey="id"
          actions={canApprove || canRequest ? actions : undefined}
          actionsLabel="İşlem"
          columns={[
            { key: "status", header: "Durum", cell: (row) => <StatusBadge status={row.status} /> },
            {
              key: "buyer",
              header: "Müşteri",
              primary: true,
              cell: (row) => (
                <div className="max-w-48 whitespace-normal">
                  <p className="font-medium break-words text-foreground">{row.buyerName || "—"}</p>
                  <p className="text-xs text-muted-foreground">{row.sourcePnr ?? "—"}</p>
                </div>
              ),
            },
            {
              key: "event",
              header: "Etkinlik",
              cell: (row) => (
                <div className="max-w-64 whitespace-normal">
                  <p className="text-sm break-words text-foreground">{row.sourceEventName}</p>
                  <p className="text-xs break-words text-muted-foreground">
                    → {row.targetEventName} ({formatDate(row.targetStartsAt, "short")})
                  </p>
                </div>
              ),
            },
            {
              key: "seats",
              header: "Koltuklar",
              hideBelow: "lg",
              cell: (row) => <span className="block max-w-48 text-xs break-words whitespace-normal">{row.seats.join("; ") || "—"}</span>,
            },
            { key: "tickets", header: "Bilet", numeric: true, cell: (row) => row.ticketCount },
            {
              key: "amount",
              header: "Tutar",
              cell: (row) => (
                <div className="text-xs whitespace-nowrap tabular-nums">
                  <p>Ödenen {formatCurrency(row.sourceAmount, row.currency)}</p>
                  <p className="text-muted-foreground">Liste {formatCurrency(row.targetAmount, row.currency)}</p>
                </div>
              ),
            },
            {
              key: "request",
              header: "Talep / karar",
              cell: (row) => (
                <div className="max-w-56 whitespace-normal">
                  <p className="text-xs text-muted-foreground">
                    {row.requestedBy ?? "—"} · {formatDate(row.createdAt, "datetime")}
                  </p>
                  {row.note ? <p className="text-xs break-words text-muted-foreground">Not: {row.note}</p> : null}
                  {decision(row)}
                </div>
              ),
            },
          ]}
        />
      )}

      {d ? (
        <ConfirmDialog
          open
          onOpenChange={(open) => {
            if (!open && !busy) setPending(null);
          }}
          title={d.title}
          description={d.description}
          confirmText={d.confirmText}
          action={d.action}
          variant={d.variant}
          loading={busy}
          onConfirm={() => void run()}
        />
      ) : null}
    </section>
  );
}
