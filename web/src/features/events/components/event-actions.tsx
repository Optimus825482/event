"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { ActionButton } from "@/components/ui/actions";
import { Button, type ButtonVariant } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { STATUS_ICONS } from "@/components/ui/icons";
import { useToast } from "@/components/ui/toast";
import type { EventStatus } from "@/domain/event-status";
import { changeEventStatusAction, deleteEventAction } from "../actions";
import { CancelEventDialog } from "./cancel-event-dialog";
import { EVENT_TRANSITION_ACTIONS, manualTransitionTargets, transitionConfirmation } from "../labels";

/** Durum geçiş düğmesi: renk işleve göre (yayınla mavi, başlat/tamamla yeşil, iptal kırmızı, taslağa alma nötr). */
const TRANSITION_STYLE: Record<EventStatus, { variant: ButtonVariant; Icon: (typeof STATUS_ICONS)[keyof typeof STATUS_ICONS] }> = {
  draft: { variant: "outline", Icon: STATUS_ICONS.draft },
  published: { variant: "default", Icon: STATUS_ICONS.published },
  active: { variant: "success", Icon: STATUS_ICONS.live },
  completed: { variant: "success", Icon: STATUS_ICONS.completed },
  cancelled: { variant: "destructive", Icon: STATUS_ICONS.cancelled },
};

const STATUS_TOAST: Record<EventStatus, string> = {
  draft: "Etkinlik taslağa alındı",
  published: "Etkinlik yayınlandı",
  active: "Etkinlik başlatıldı",
  completed: "Etkinlik tamamlandı",
  cancelled: "Etkinlik iptal edildi",
};

type Props = {
  id: string;
  status: EventStatus;
  canEdit: boolean;
  canDelete: boolean;
  /** Silinebilir mi (taslak ve rezervasyonsuz)? Son söz sunucudadır. */
  deletable: boolean;
  /** Planlama aşaması satışta/satış kapalı: taslağa alma kapalıdır. */
  saleOpened: boolean;
  /** İptal yalnızca Entertainment yöneticisinin ve Sistem Yöneticisinin kararıdır. */
  canCancel: boolean;
};

/** Satışa açılmış etkinlikte geri dönüşü olmayan hedeflerin gerekçesi. */
function blockedReason(to: EventStatus, saleOpened: boolean): string | undefined {
  if (!saleOpened) return undefined;
  if (to === "draft") return "Satışa açılmış etkinlik taslağa alınamaz";
  return undefined;
}

export function EventActions({ id, status, canEdit, canDelete, deletable, saleOpened, canCancel }: Props) {
  const router = useRouter();
  const toast = useToast();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [confirmStatus, setConfirmStatus] = useState<EventStatus | null>(null);
  // Başlatma sistemin zamanlanmış geçişidir; elle hedef listesinde yer almaz.
  const targets = manualTransitionTargets(status).filter((to) => to !== "cancelled" || canCancel);

  async function run(
    task: () => Promise<{ ok: boolean; message?: string }>,
    successMessage: string,
    after?: () => void,
  ) {
    setPending(true);
    setError(null);
    try {
      const res = await task();
      if (!res.ok) {
        setError(res.message ?? "İşlem başarısız");
        toast.error(res.message ?? "İşlem başarısız");
        return;
      }
      toast.success(successMessage);
      if (after) after();
      else router.refresh();
    } catch {
      setError("Beklenmeyen bir hata oluştu");
      toast.error("Beklenmeyen bir hata oluştu");
    } finally {
      setPending(false);
      setConfirmDelete(false);
      setConfirmStatus(null);
    }
  }

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap gap-2">
        {canEdit
          ? targets.map((to) => {
              const blocked = blockedReason(to, saleOpened);
              const reasonId = `event-status-${to}-reason`;
              const { variant, Icon } = TRANSITION_STYLE[to];
              return (
                <div key={to} className="space-y-1">
                  <Button
                    variant={variant}
                    size="sm"
                    disabled={pending || Boolean(blocked)}
                    title={blocked}
                    aria-describedby={blocked ? reasonId : undefined}
                    onClick={() =>
                      transitionConfirmation(to) ? setConfirmStatus(to) : void run(() => changeEventStatusAction({ id, status: to }), STATUS_TOAST[to])
                    }
                  >
                    <Icon aria-hidden />
                    {EVENT_TRANSITION_ACTIONS[to].label}
                  </Button>
                  {blocked ? (
                    <p id={reasonId} className="text-xs text-amber-400">
                      {blocked}
                    </p>
                  ) : null}
                </div>
              );
            })
          : null}
        {canDelete && deletable ? (
          <ActionButton action="delete" size="sm" disabled={pending} onClick={() => setConfirmDelete(true)} />
        ) : null}
      </div>
      {error ? (
        <p role="alert" className="text-sm text-red-400">
          {error}
        </p>
      ) : null}
      <CancelEventDialog
        eventId={id}
        open={confirmStatus === "cancelled"}
        onOpenChange={(open) => {
          if (!open) setConfirmStatus(null);
        }}
        pending={pending}
        onConfirm={(sales) => void run(() => changeEventStatusAction({ id, status: "cancelled", sales }), STATUS_TOAST.cancelled)}
      />
      {confirmStatus && confirmStatus !== "cancelled" ? (
        <ConfirmDialog
          open
          onOpenChange={(open) => {
            if (!open) setConfirmStatus(null);
          }}
          title={transitionConfirmation(confirmStatus)?.title ?? ""}
          description={transitionConfirmation(confirmStatus)?.description ?? ""}
          confirmText={EVENT_TRANSITION_ACTIONS[confirmStatus].label}
          variant="warning"
          loading={pending}
          onConfirm={() => void run(() => changeEventStatusAction({ id, status: confirmStatus }), STATUS_TOAST[confirmStatus])}
        />
      ) : null}
      <ConfirmDialog
        open={confirmDelete}
        onOpenChange={setConfirmDelete}
        title="Etkinlik silinsin mi?"
        description="Bu işlem geri alınamaz."
        action="delete"
        variant="destructive"
        loading={pending}
        onConfirm={() =>
          void run(
            () => deleteEventAction({ id }),
            "Etkinlik silindi",
            () => {
              router.push("/events");
              router.refresh();
            },
          )
        }
      />
    </div>
  );
}
