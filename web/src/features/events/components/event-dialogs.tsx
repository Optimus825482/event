"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { ActionButton, ActionIconButton } from "@/components/ui/actions";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useToast } from "@/components/ui/toast";
import { deleteEventAction } from "../actions";
import { EventForm, type EventFormValues } from "./event-form";

const dialogClass = "max-h-[90vh] overflow-y-auto sm:max-w-lg";

/** "Yeni Etkinlik" düğmesi: eski arayüzdeki gibi iletişim kutusunda hızlı oluşturma. */
export function CreateEventDialog() {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  return (
    <>
      <ActionButton action="create" onClick={() => setOpen(true)}>
        Yeni Etkinlik
      </ActionButton>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className={dialogClass}>
          <DialogHeader>
            <DialogTitle>Yeni Etkinlik</DialogTitle>
            <DialogDescription>
              Temel bilgileri girin; alan düzeni ve ekibi sonra ekleyebilirsiniz.
            </DialogDescription>
          </DialogHeader>
          <EventForm
            idPrefix="create-"
            onCancel={() => setOpen(false)}
            onSaved={(id) => {
              setOpen(false);
              router.push(`/events/${id}`);
              router.refresh();
            }}
          />
        </DialogContent>
      </Dialog>
    </>
  );
}

type RowProps = {
  event: EventFormValues;
  canEdit: boolean;
  canDelete: boolean;
  /** Silinebilir mi (taslak ve rezervasyonsuz)? Son söz sunucudadır. */
  deletable: boolean;
  /** Tamamlanmış/iptal edilmiş etkinlik düzenlenemez. */
  editable: boolean;
};

/** Satır eylemleri: düzenleme iletişim kutusu ve silme onayı. */
export function EventRowActions({ event, canEdit, canDelete, deletable, editable }: RowProps) {
  const router = useRouter();
  const toast = useToast();
  const [editOpen, setEditOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);

  async function handleDelete() {
    setDeleting(true);
    try {
      const res = await deleteEventAction({ id: event.id });
      if (!res.ok) {
        toast.error(res.message);
        return;
      }
      toast.success("Etkinlik silindi");
      router.refresh();
    } catch {
      toast.error("Beklenmeyen bir hata oluştu");
    } finally {
      setDeleting(false);
      setDeleteOpen(false);
    }
  }

  return (
    <div className="flex justify-center gap-2">
      {canEdit && editable ? (
        <ActionIconButton
          action="edit"
          label={`${event.name} etkinliğini düzenle`}
          onClick={() => setEditOpen(true)}
        />
      ) : null}
      {canDelete && deletable ? (
        <ActionIconButton
          action="delete"
          label={`${event.name} etkinliğini sil`}
          onClick={() => setDeleteOpen(true)}
        />
      ) : null}
      <Dialog open={editOpen} onOpenChange={setEditOpen}>
        <DialogContent className={dialogClass}>
          <DialogHeader>
            <DialogTitle>Etkinliği Düzenle</DialogTitle>
            <DialogDescription>{event.name}</DialogDescription>
          </DialogHeader>
          <EventForm
            event={event}
            idPrefix={`edit-${event.id}-`}
            onCancel={() => setEditOpen(false)}
            onSaved={() => {
              setEditOpen(false);
              router.refresh();
            }}
          />
        </DialogContent>
      </Dialog>
      <ConfirmDialog
        open={deleteOpen}
        onOpenChange={setDeleteOpen}
        title="Etkinlik silinsin mi?"
        description={`"${event.name}" silinecek. Bu işlem geri alınamaz.`}
        action="delete"
        variant="destructive"
        loading={deleting}
        onConfirm={() => void handleDelete()}
      />
    </div>
  );
}
