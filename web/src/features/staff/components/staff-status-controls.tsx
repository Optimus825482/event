"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { ActionButton } from "@/components/ui/actions";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Input } from "@/components/ui/input";
import { useToast } from "@/components/ui/toast";
import { deleteStaff, setStaffStatus } from "../actions/staff";

type Status = "active" | "inactive" | "terminated";

export function StaffStatusControls({
  id,
  status,
  assignmentCount,
  canEdit,
  canDelete,
}: {
  id: string;
  status: Status;
  assignmentCount: number;
  canEdit: boolean;
  canDelete: boolean;
}) {
  const router = useRouter();
  const toast = useToast();
  const [pending, startTransition] = useTransition();
  const [message, setMessage] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [reason, setReason] = useState("");

  function change(next: Status) {
    startTransition(async () => {
      const result = await setStaffStatus({
        id,
        status: next,
        terminationReason: next === "terminated" ? reason : null,
      });
      setMessage(result.ok ? null : result.message);
      if (result.ok) {
        toast.success("Personel durumu güncellendi");
        router.refresh();
      } else {
        toast.error(result.message);
      }
    });
  }

  function remove() {
    startTransition(async () => {
      const result = await deleteStaff({ id });
      setConfirmDelete(false);
      if (!result.ok) {
        setMessage(result.message);
        toast.error(result.message);
        return;
      }
      toast.success("Personel silindi");
      router.push("/staff");
    });
  }

  return (
    <div className="space-y-3">
      {message ? (
        <p role="alert" className="text-sm text-destructive">
          {message}
        </p>
      ) : null}
      {canEdit ? (
        <div className="flex flex-wrap items-center gap-2">
          {status !== "active" ? (
            <ActionButton action="refresh" disabled={pending} onClick={() => change("active")}>
              Yeniden etkinleştir
            </ActionButton>
          ) : (
            <ActionButton action="archive" disabled={pending} onClick={() => change("inactive")}>
              Pasifleştir
            </ActionButton>
          )}
          {status !== "terminated" ? (
            <>
              <Input
                aria-label="Ayrılma nedeni"
                placeholder="Ayrılma nedeni"
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                className="w-56"
              />
              <ActionButton action="archive" disabled={pending} onClick={() => change("terminated")}>
                Ayrıldı olarak işaretle
              </ActionButton>
            </>
          ) : null}
        </div>
      ) : null}
      {canDelete ? (
        <div>
          <ActionButton action="delete" disabled={pending || assignmentCount > 0} onClick={() => setConfirmDelete(true)} />
          {assignmentCount > 0 ? (
            <p className="mt-1 text-xs text-muted-foreground">
              {assignmentCount} etkinlik ataması var; silmek yerine pasifleştirin.
            </p>
          ) : null}
        </div>
      ) : null}
      <ConfirmDialog
        open={confirmDelete}
        onOpenChange={setConfirmDelete}
        title="Personel silinsin mi?"
        description="Bu işlem geri alınamaz."
        action="delete"
        confirmText="Sil"
        variant="destructive"
        loading={pending}
        onConfirm={remove}
      />
    </div>
  );
}
