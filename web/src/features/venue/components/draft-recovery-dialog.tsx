"use client";

import { ActionButton } from "@/components/ui/actions";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { formatDraftStamp } from "../editor/draft";

/** "Kaydedilmemiş Taslak Bulundu" penceresi (eski düzenleyicideki gibi). */
export function DraftRecoveryDialog({
  savedAt,
  onRestore,
  onDiscard,
}: {
  savedAt: string;
  onRestore: () => void;
  onDiscard: () => void;
}) {
  return (
    // Esc / dış tıklama taslağı silmesin: karar yalnızca iki düğmeyle verilir.
    <Dialog open onOpenChange={() => undefined}>
      <DialogContent className="sm:max-w-md" showCloseButton={false}>
        <DialogHeader>
          <DialogTitle>Kaydedilmemiş Taslak Bulundu</DialogTitle>
          <DialogDescription>Bu etkinlik için kaydedilmemiş bir taslak bulundu.</DialogDescription>
        </DialogHeader>
        <p className="text-sm text-muted-foreground">{`Son kayıt: ${formatDraftStamp(savedAt)}`}</p>
        <DialogFooter>
          <ActionButton action="delete" onClick={onDiscard}>
            Taslağı Sil
          </ActionButton>
          <ActionButton action="upload" variant="success" onClick={onRestore}>
            Taslağı Yükle
          </ActionButton>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
