"use client";

import { Loader2 } from "lucide-react";
import { STATUS_ICONS } from "@/components/ui/icons";
import { useEffect, useId, useState } from "react";
import { ActionButton } from "@/components/ui/actions";
import { Button } from "@/components/ui/button";
import { SURFACE_INSET } from "@/components/ui/surface";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import type {
  CancellationSummary,
  SalesDecision,
} from "@/domain/event-cancellation";
import { formatCurrency } from "@/lib/money-format";
import { cn } from "@/lib/utils";
import { eventCancellationSummaryAction } from "../actions";

const DECISIONS: {
  value: SalesDecision;
  title: string;
  description: string;
}[] = [
  {
    value: "cancel",
    title: "Tüm satışları ve rezervasyonları iptal et",
    description:
      "Satılan biletler ve siparişleri iptal edilir. Ödeme iadesi sistem dışında yapılır.",
  },
  {
    value: "open",
    title: "Rezervasyonları iptal et, satışları açık bilete çevir",
    description:
      "Biletler geçerliliğini korur ve başka bir etkinliğe aktarılmak üzere Açık Biletler listesine alınır.",
  },
];

function Stat({
  label,
  value,
  hint,
}: {
  label: string;
  value: string;
  hint?: string;
}) {
  return (
    <div className={cn(SURFACE_INSET, "min-w-0 px-3 py-2.5")}>
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="mt-0.5 text-lg font-semibold break-words text-foreground tabular-nums">
        {value}
      </dd>
      {hint ? <dd className="text-xs text-muted-foreground">{hint}</dd> : null}
    </div>
  );
}

type Props = {
  eventId: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** İptal sürüyor mu (düğmeleri kilitler). */
  pending: boolean;
  /** Karar yalnızca satılmış bilet varsa gönderilir. */
  onConfirm: (sales: SalesDecision | undefined) => void;
};

/**
 * Etkinlik iptali: yöneticiye etkilenecek rezervasyon ve satışların özetini gösterir; satılmış bilet varsa
 * biletler için karar ister. Özet pencere her açıldığında sunucudan yeniden okunur.
 */
export function CancelEventDialog({
  eventId,
  open,
  onOpenChange,
  pending,
  onConfirm,
}: Props) {
  return (
    <Dialog
      open={open}
      onOpenChange={(next) => (pending ? undefined : onOpenChange(next))}
    >
      <DialogContent className="overflow-x-hidden sm:max-w-xl">
        {/* İçerik yalnızca pencere açıkken bağlanır: her açılışta durum sıfırdan başlar ve özet yeniden okunur. */}
        <CancelEventBody
          eventId={eventId}
          pending={pending}
          onClose={() => onOpenChange(false)}
          onConfirm={onConfirm}
        />
      </DialogContent>
    </Dialog>
  );
}

function CancelEventBody({
  eventId,
  pending,
  onClose,
  onConfirm,
}: Pick<Props, "eventId" | "pending" | "onConfirm"> & { onClose: () => void }) {
  const groupId = useId();
  const [summary, setSummary] = useState<CancellationSummary | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [decision, setDecision] = useState<SalesDecision | null>(null);

  useEffect(() => {
    let stale = false;
    eventCancellationSummaryAction({ id: eventId }).then(
      (res) => {
        if (stale) return;
        if (res.ok) setSummary(res.data);
        else setLoadError(res.message);
      },
      () => {
        if (!stale) setLoadError("Özet yüklenemedi");
      },
    );
    return () => {
      stale = true;
    };
  }, [eventId]);

  const needsDecision = summary?.decisionRequired ?? false;
  const nothingAffected =
    summary !== null &&
    summary.reservations.count === 0 &&
    summary.sales.tickets === 0 &&
    summary.holds === 0;
  const canConfirm =
    summary !== null &&
    summary.cancellable &&
    (!needsDecision || decision !== null) &&
    !pending;

  return (
    <>
      <DialogHeader>
        <div className="flex items-start gap-4">
          <span className="rounded-full bg-red-500/10 p-3">
            <STATUS_ICONS.warning aria-hidden className="size-6 text-red-400" />
          </span>
          <div className="min-w-0 flex-1 text-left">
            <DialogTitle>Etkinlik iptal edilsin mi?</DialogTitle>
            <DialogDescription className="mt-2">
              {summary ? (
                <span className="font-medium text-foreground">
                  {summary.eventName}
                </span>
              ) : (
                "Etkinlik"
              )}{" "}
              iptal edildiğinde yeniden açılamaz. Bu işlem geri alınamaz.
            </DialogDescription>
          </div>
        </div>
      </DialogHeader>

      {loadError ? (
        <p
          role="alert"
          className="rounded-lg border border-red-400/40 bg-red-500/10 px-3 py-2 text-sm text-red-200"
        >
          {loadError}
        </p>
      ) : summary === null ? (
        <p
          role="status"
          className="flex items-center gap-2 py-6 text-sm text-muted-foreground"
        >
          <Loader2
            aria-hidden
            className="size-4 animate-spin [animation-duration:0.8s]"
          />
          Rezervasyon ve satış özeti hazırlanıyor…
        </p>
      ) : (
        <div className="space-y-4">
          <dl className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            <Stat
              label="Aktif rezervasyon"
              value={String(summary.reservations.count)}
              hint={
                summary.reservations.count > 0
                  ? `${summary.reservations.guests} misafir`
                  : undefined
              }
            />
            <Stat
              label="Satılan bilet"
              value={String(summary.sales.tickets)}
              hint={
                summary.sales.orders > 0
                  ? `${summary.sales.orders} sipariş`
                  : undefined
              }
            />
            <Stat
              label="Satış tutarı"
              value={
                summary.sales.totals.length === 0
                  ? "—"
                  : summary.sales.totals
                      .map((t) => formatCurrency(t.amount, t.currency))
                      .join(" + ")
              }
            />
          </dl>

          {nothingAffected ? (
            <p className="text-sm text-muted-foreground">
              Bu etkinlikte rezervasyon ya da satış yok.
            </p>
          ) : (
            <ul className="list-disc space-y-1 pl-5 text-sm text-muted-foreground">
              {summary.reservations.count > 0 ? (
                <li>
                  {summary.reservations.count} aktif rezervasyon iptal edilecek.
                </li>
              ) : null}
              {summary.holds > 0 ? (
                <li>
                  Ödemesi tamamlanmamış {summary.holds} sipariş bırakılacak.
                </li>
              ) : null}
              {needsDecision ? (
                <li>Satılan biletler için aşağıdan bir karar seçin.</li>
              ) : null}
            </ul>
          )}

          {needsDecision ? (
            <div
              role="radiogroup"
              aria-labelledby={`${groupId}-label`}
              className="space-y-2"
            >
              <p
                id={`${groupId}-label`}
                className="text-sm font-medium text-foreground"
              >
                Satılan biletler ne olsun?
              </p>
              {DECISIONS.map((option) => {
                const checked = decision === option.value;
                return (
                  <label
                    key={option.value}
                    className={cn(
                      "flex cursor-pointer items-start gap-3 rounded-lg border px-3 py-3 transition-colors duration-150 ease-out",
                      "has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-blue-500",
                      checked
                        ? "border-blue-400/70 bg-blue-500/10"
                        : "border-border hover:bg-white/[0.04]",
                    )}
                  >
                    <input
                      type="radio"
                      name={groupId}
                      value={option.value}
                      checked={checked}
                      disabled={pending}
                      onChange={() => setDecision(option.value)}
                      className="mt-1 size-4 shrink-0 accent-blue-500"
                    />
                    <span className="min-w-0">
                      <span className="block text-sm font-medium text-foreground">
                        {option.title}
                      </span>
                      <span className="mt-0.5 block text-xs text-muted-foreground">
                        {option.description}
                      </span>
                    </span>
                  </label>
                );
              })}
            </div>
          ) : null}

          {!summary.cancellable ? (
            <p role="alert" className="text-sm text-amber-300">
              Etkinlik bu durumdan iptal edilemez.
            </p>
          ) : null}
        </div>
      )}

      <DialogFooter>
        <ActionButton action="cancel" disabled={pending} onClick={onClose} />
        <Button
          variant="destructive"
          disabled={!canConfirm}
          onClick={() =>
            onConfirm(needsDecision ? (decision ?? undefined) : undefined)
          }
        >
          {pending ? (
            <Loader2 aria-hidden className="size-4 animate-spin" />
          ) : null}
          Etkinliği iptal et
        </Button>
      </DialogFooter>
    </>
  );
}
