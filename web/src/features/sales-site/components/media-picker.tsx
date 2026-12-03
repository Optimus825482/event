"use client";

import { ActionButton } from "@/components/ui/actions";
import { ENTITY_ICONS } from "@/components/ui/icons";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { useToast } from "@/components/ui/toast";
import { listEventMediaAction, setSiteImageFromMediaAction } from "@/features/media/actions";
import { cn } from "@/lib/utils";
import type { ImageSlot } from "../image-status";

type MediaItem = { id: string; path: string };

/** Etkinlik galerisinden görsel seçip kapak/hero/sanatçı slotuna bağlar. */
export function MediaPicker({
  eventId,
  slot,
  label,
  disabled,
}: {
  eventId: string;
  slot: ImageSlot;
  label: string;
  disabled?: boolean;
}) {
  const router = useRouter();
  const toast = useToast();
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState<MediaItem[] | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const requestRef = useRef(0);

  function loadMedia() {
    const request = ++requestRef.current;
    setItems(null);
    setSelected(null);
    setError(null);
    void listEventMediaAction({ eventId }).then((result) => {
      if (requestRef.current !== request) return;
      if (!result.ok) {
        setItems([]);
        setError(result.message);
        return;
      }
      setItems(result.data);
    });
  }

  function onOpenChange(next: boolean) {
    setOpen(next);
    if (next) loadMedia();
  }

  async function onUse() {
    if (!selected || saving) return;
    setSaving(true);
    setError(null);
    const result = await setSiteImageFromMediaAction({ eventId, slot, mediaId: selected });
    setSaving(false);
    if (!result.ok) {
      setError(result.message);
      return;
    }
    toast.success(`${label} güncellendi`);
    setOpen(false);
    router.refresh();
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogTrigger asChild>
        <Button type="button" variant="neutral" size="sm" disabled={disabled}>
          <ENTITY_ICONS.poster aria-hidden className="size-4" />
          Galeriden seç
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Galeriden görsel seç</DialogTitle>
          <DialogDescription>{label} için galeri havuzundan (etkinlik veya genel) bir görsel seçin.</DialogDescription>
        </DialogHeader>

        {items === null ? (
          <p role="status" className="py-6 text-sm text-muted-foreground">
            Görseller yükleniyor…
          </p>
        ) : items.length === 0 ? (
          <p className="py-6 text-sm text-muted-foreground">Galeride henüz görsel yok.</p>
        ) : (
          <div className="grid max-h-80 grid-cols-2 gap-2 overflow-y-auto sm:grid-cols-3">
            {items.map((item) => (
              <button
                key={item.id}
                type="button"
                aria-pressed={selected === item.id}
                onClick={() => setSelected(item.id)}
                className={cn(
                  "overflow-hidden rounded-md border transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
                  selected === item.id ? "border-ring ring-2 ring-ring" : "hover:border-foreground/30",
                )}
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={`/api/uploads/${item.path}`} alt="Galeri görseli" className="h-24 w-full object-cover" />
              </button>
            ))}
          </div>
        )}

        {error ? (
          <p role="alert" className="text-xs text-destructive">
            {error}
          </p>
        ) : null}

        <DialogFooter>
          <DialogClose asChild>
            <ActionButton action="cancel" disabled={saving} />
          </DialogClose>
          <Button type="button" onClick={onUse} disabled={!selected || saving}>
            {saving ? "Kaydediliyor…" : "Bu görseli kullan"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
