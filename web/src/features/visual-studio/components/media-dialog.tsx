"use client";

import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { listEventMediaAction } from "@/features/media/actions";
import { imageSrcUrl } from "../schema";

export type MediaChoice = { path: string; width: number | null; height: number | null };

type MediaItem = MediaChoice & { id: string };

type Props = {
  eventId: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onPick: (item: MediaChoice) => void;
};

/** Etkinlik galerisini listeler; seçilen görsel tuvalin ortasına katman olarak eklenir. */
export function MediaDialog({ eventId, open, onOpenChange, onPick }: Props) {
  const [items, setItems] = useState<MediaItem[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const requestRef = useRef(0);

  useEffect(() => {
    const request = ++requestRef.current;
    void listEventMediaAction({ eventId }).then((result) => {
      if (requestRef.current !== request) return;
      if (!result.ok) {
        setItems([]);
        setError(result.message);
        return;
      }
      setItems(result.data);
    });
    return () => {
      requestRef.current += 1;
    };
  }, [eventId]);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle>Galeriden görsel seç</DialogTitle>
          <DialogDescription>Etkinlik galerisindeki bir görseli tuvalin ortasına ekleyin.</DialogDescription>
        </DialogHeader>

        {error ? (
          <p role="alert" className="rounded-md border border-red-500/40 bg-red-500/10 px-3 py-2 text-sm text-red-300">
            {error}
          </p>
        ) : items === null ? (
          <p role="status" className="py-6 text-sm text-muted-foreground">
            Görseller yükleniyor…
          </p>
        ) : items.length === 0 ? (
          <p className="py-6 text-sm text-muted-foreground">Galeride henüz görsel yok.</p>
        ) : (
          <ul className="grid max-h-[55vh] grid-cols-2 gap-3 overflow-y-auto sm:grid-cols-3">
            {items.map((item) => (
              <li key={item.id}>
                <button
                  type="button"
                  onClick={() => onPick({ path: item.path, width: item.width, height: item.height })}
                  className="w-full space-y-1 rounded-lg border border-border p-1 text-left transition-colors hover:border-amber-400/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  aria-label="Görseli tuvale ekle"
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={imageSrcUrl(item.path)} alt="" className="h-20 w-full rounded object-cover" loading="lazy" />
                  <span className="block px-1 text-xs text-muted-foreground">
                    {item.width && item.height ? `${item.width} × ${item.height}` : "Görsel"}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}

        <DialogClose asChild>
          <Button type="button" variant="outline" size="sm" className="sm:w-fit">
            Kapat
          </Button>
        </DialogClose>
      </DialogContent>
    </Dialog>
  );
}
