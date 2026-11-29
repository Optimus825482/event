"use client";

import { Pencil } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { EventForm, type EventFormValues } from "./event-form";

/** Etkinlik düzenleme formunu sayfa içinde değil, "Düzenle" düğmesiyle açılan modalda gösterir. */
export function EventEditDialog({ event }: { event: EventFormValues }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="outline" size="sm">
          <Pencil className="mr-1.5 h-4 w-4" aria-hidden />
          Düzenle
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>Etkinliği düzenle</DialogTitle>
        </DialogHeader>
        <EventForm
          event={event}
          idPrefix="edit-"
          submitLabel="Kaydet"
          onSaved={() => {
            setOpen(false);
            router.refresh();
          }}
          onCancel={() => setOpen(false)}
        />
      </DialogContent>
    </Dialog>
  );
}
