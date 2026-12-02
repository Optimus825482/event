"use client";

import { ArrowRight } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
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

const BASE = "inline-flex items-center rounded-full border px-2 py-0.5 text-xs font-semibold whitespace-nowrap";
const TONES = {
  pending: { cls: "border-amber-400/50 bg-amber-500/15 text-amber-300", label: "Onay bekliyor" },
  approved: { cls: "border-emerald-400/50 bg-emerald-500/15 text-emerald-300", label: "Onaylandı" },
  rejected: { cls: "border-red-400/50 bg-red-500/15 text-red-300", label: "Reddedildi" },
} as const;

const linkClass =
  "rounded-sm font-medium text-blue-300 underline-offset-2 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-500";

function StatusBadge({ status }: { status: TransferRequestView["status"] }) {
  return <span className={cn(BASE, TONES[status].cls)}>{TONES[status].label}</span>;
}

type Pending = { id: string; kind: "approve" | "reject" | "withdraw" } | null;

const DIALOGS = {
  approve: {
    title: "Aktarım onaylansın mı?",
    description:
      "Biletler hedef etkinlikte kesilecek ve müşteriye e-bilet gönderilecek. Kaynak biletler aktarıldı olarak işaretlenir.",
    confirmText: "Onayla",
    variant: "default",
  },
  reject: {
    title: "Talep reddedilsin mi?",
    description: "Hedef etkinlikte tutulan koltuklar bırakılır; biletler açık bilet olarak kalır.",
    confirmText: "Reddet",
    variant: "destructive",
  },
  withdraw: {
    title: "Talep geri çekilsin mi?",
    description: "Hedef etkinlikte tutulan koltuklar bırakılır; biletler açık bilet olarak kalır.",
    confirmText: "Geri çek",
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
    if (canApprove) {
      return (
        <div className="flex flex-wrap gap-2">
          <Button size="sm" onClick={() => setPending({ id: row.id, kind: "approve" })}>
            Onayla
          </Button>
          <Button size="sm" variant="outline" onClick={() => setPending({ id: row.id, kind: "reject" })}>
            Reddet
          </Button>
        </div>
      );
    }
    if (canRequest) {
      return (
        <Button size="sm" variant="outline" onClick={() => setPending({ id: row.id, kind: "withdraw" })}>
          Geri çek
        </Button>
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
            <ArrowRight aria-hidden className="size-3" />
          </Link>
        ) : null}
      </>
    );
  }

  const d = pending ? DIALOGS[pending.kind] : null;

  return (
    <section aria-labelledby="transfer-requests-heading" className="space-y-3">
      <h2 id="transfer-requests-heading" className="text-lg font-semibold text-foreground">
        Aktarım talepleri
      </h2>
      {rows.length === 0 ? (
        <p className="text-sm text-muted-foreground">Henüz aktarım talebi yok.</p>
      ) : (
        <>
          <ul className="space-y-3 md:hidden">
            {rows.map((row) => (
              <li key={row.id} className="min-w-0 space-y-2 rounded-xl border border-border bg-card p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <StatusBadge status={row.status} />
                  <span className="text-xs text-muted-foreground">{row.ticketCount} bilet</span>
                </div>
                <p className="text-sm font-semibold break-words text-foreground">
                  {row.buyerName || "—"} · {row.sourcePnr ?? "—"}
                </p>
                <p className="text-sm break-words text-foreground">
                  {row.sourceEventName} → {row.targetEventName} ({formatDate(row.targetStartsAt, "short")})
                </p>
                <p className="text-xs break-words text-muted-foreground">Koltuklar: {row.seats.join("; ") || "—"}</p>
                <p className="text-xs break-words text-muted-foreground">
                  Ödenen {formatCurrency(row.sourceAmount, row.currency)} · Liste{" "}
                  {formatCurrency(row.targetAmount, row.currency)}
                </p>
                <p className="text-xs text-muted-foreground">
                  {row.requestedBy ?? "—"} · {formatDate(row.createdAt, "datetime")}
                </p>
                {row.note ? <p className="text-xs break-words text-muted-foreground">Not: {row.note}</p> : null}
                {decision(row)}
                {actions(row)}
              </li>
            ))}
          </ul>

          <div className="hidden overflow-hidden rounded-xl border border-border bg-card md:block">
            <Table className="min-w-[64rem]">
              <caption className="sr-only">Aktarım talepleri</caption>
              <TableHeader>
                <TableRow>
                  <TableHead scope="col">Durum</TableHead>
                  <TableHead scope="col">Müşteri</TableHead>
                  <TableHead scope="col">Etkinlik</TableHead>
                  <TableHead scope="col">Koltuklar</TableHead>
                  <TableHead scope="col" className="text-right">
                    Bilet
                  </TableHead>
                  <TableHead scope="col">Tutar</TableHead>
                  <TableHead scope="col">Talep / karar</TableHead>
                  <TableHead scope="col">İşlem</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.map((row) => (
                  <TableRow key={row.id}>
                    <TableCell className="align-top">
                      <StatusBadge status={row.status} />
                    </TableCell>
                    <TableCell className="max-w-48 align-top whitespace-normal">
                      <p className="font-medium break-words text-foreground">{row.buyerName || "—"}</p>
                      <p className="text-xs text-muted-foreground">{row.sourcePnr ?? "—"}</p>
                    </TableCell>
                    <TableCell className="max-w-64 align-top whitespace-normal">
                      <p className="text-sm break-words text-foreground">{row.sourceEventName}</p>
                      <p className="text-xs break-words text-muted-foreground">
                        → {row.targetEventName} ({formatDate(row.targetStartsAt, "short")})
                      </p>
                    </TableCell>
                    <TableCell className="max-w-48 align-top text-xs break-words whitespace-normal text-foreground">
                      {row.seats.join("; ") || "—"}
                    </TableCell>
                    <TableCell className="text-right align-top text-foreground tabular-nums">{row.ticketCount}</TableCell>
                    <TableCell className="align-top text-xs whitespace-nowrap text-foreground tabular-nums">
                      <p>Ödenen {formatCurrency(row.sourceAmount, row.currency)}</p>
                      <p className="text-muted-foreground">Liste {formatCurrency(row.targetAmount, row.currency)}</p>
                    </TableCell>
                    <TableCell className="max-w-56 align-top whitespace-normal">
                      <p className="text-xs text-muted-foreground">
                        {row.requestedBy ?? "—"} · {formatDate(row.createdAt, "datetime")}
                      </p>
                      {row.note ? <p className="text-xs break-words text-muted-foreground">Not: {row.note}</p> : null}
                      {decision(row)}
                    </TableCell>
                    <TableCell className="align-top">{actions(row)}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </>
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
          variant={d.variant}
          loading={busy}
          onConfirm={() => void run()}
        />
      ) : null}
    </section>
  );
}
