"use client";

import { ActionButton } from "@/components/ui/actions";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { deleteCustomerAction, setBlacklistAction } from "../actions";
import { useRunAction } from "./use-run-action";

type Props = { customerId: string; isBlacklisted: boolean; canEdit: boolean; canDelete: boolean };

/** Kara liste ve silme düğmeleri (onaylı). */
export function CustomerControls({ customerId, isBlacklisted, canEdit, canDelete }: Props) {
  const router = useRouter();
  const { pending, failure, run, clear } = useRunAction();
  const [confirm, setConfirm] = useState<"blacklist" | "delete" | null>(null);

  function close(open: boolean) {
    if (!open) {
      setConfirm(null);
      clear();
    }
  }

  function onConfirm() {
    if (confirm === "blacklist") {
      run(
        setBlacklistAction,
        { id: customerId, isBlacklisted: !isBlacklisted },
        () => {
          setConfirm(null);
          router.refresh();
        },
        isBlacklisted ? "Misafir kara listeden çıkarıldı" : "Misafir kara listeye alındı",
      );
    } else if (confirm === "delete") {
      run(deleteCustomerAction, { id: customerId }, () => router.push("/guests"), "Misafir silindi");
    }
  }

  if (!canEdit && !canDelete) return null;

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap gap-2">
        {canEdit ? (
          <ActionButton action="archive" variant="warning" onClick={() => setConfirm("blacklist")}>
            {isBlacklisted ? "Kara listeden çıkar" : "Kara listeye al"}
          </ActionButton>
        ) : null}
        {canDelete ? (
          <ActionButton action="delete" onClick={() => setConfirm("delete")}>
            Misafiri sil
          </ActionButton>
        ) : null}
      </div>
      {failure ? (
        <p role="alert" className="text-sm text-destructive">
          {failure.message}
        </p>
      ) : null}
      <ConfirmDialog
        open={confirm !== null}
        onOpenChange={close}
        variant={confirm === "delete" ? "destructive" : "warning"}
        title={confirm === "delete" ? "Misafir silinsin mi?" : isBlacklisted ? "Kara listeden çıkarılsın mı?" : "Kara listeye alınsın mı?"}
        description={
          confirm === "delete"
            ? "Misafir, etiketleri ve notları kalıcı olarak silinir. Rezervasyonu olan misafir silinemez."
            : isBlacklisted
              ? "Misafir yeniden rezervasyon alabilir."
              : "Kara listedeki misafir için yeni rezervasyon yalnızca yönetici onayıyla oluşturulabilir."
        }
        confirmText={confirm === "delete" ? "Sil" : "Onayla"}
        cancelText="Vazgeç"
        loading={pending}
        onConfirm={onConfirm}
      />
    </div>
  );
}
