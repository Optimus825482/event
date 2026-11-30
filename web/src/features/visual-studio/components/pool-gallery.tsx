"use client";

import { ImageIcon, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { useToast } from "@/components/ui/toast";
import { deleteGeneralMediaAction } from "@/features/media/actions";
import { cn } from "@/lib/utils";

export type PoolItem = { id: string; path: string; width: number | null; height: number | null };

/** Genel galeri havuzu: stüdyo çıktıları ve doğrudan yüklemeler. */
export function PoolGallery({ items }: { items: PoolItem[] }) {
  const router = useRouter();
  const toast = useToast();
  const [pendingId, setPendingId] = useState<string | null>(null);
  const [confirmId, setConfirmId] = useState<string | null>(null);

  async function remove(id: string) {
    setPendingId(id);
    const result = await deleteGeneralMediaAction({ mediaId: id });
    setPendingId(null);
    setConfirmId(null);
    if (!result.ok) {
      toast.error(result.message);
      return;
    }
    toast.success("Görsel genel havuzdan silindi");
    router.refresh();
  }

  if (items.length === 0) {
    return (
      <div className="flex flex-col items-center rounded-xl border border-dashed border-slate-700 px-4 py-8 text-center">
        <ImageIcon aria-hidden className="mb-2 size-8 text-slate-500" />
        <p className="text-sm font-medium text-slate-300">Genel havuz boş</p>
        <p className="mt-1 max-w-sm text-xs text-slate-500">
          Stüdyoda &quot;Genel havuz&quot; hedefini seçerek kaydettiğiniz görseller burada birikir ve satış sitesi alanlarına atanabilir.
        </p>
      </div>
    );
  }

  return (
    <>
      <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
        {items.map((item) => (
          <li key={item.id} className="group relative overflow-hidden rounded-lg border border-slate-700/70 bg-slate-900/60">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={`/api/uploads/${item.path}`}
              alt="Genel havuz görseli"
              className="aspect-4/3 w-full bg-slate-950 object-contain"
              loading="lazy"
            />
            <div className="flex items-center justify-between gap-2 px-2 py-1.5">
              <span className="truncate text-[11px] text-slate-400 tabular-nums">
                {item.width && item.height ? `${item.width} × ${item.height}` : "—"}
              </span>
              <button
                type="button"
                aria-label="Görseli genel havuzdan sil"
                onClick={() => setConfirmId(item.id)}
                disabled={pendingId === item.id}
                className={cn(
                  "rounded-md p-1 text-slate-500 transition-colors duration-150 ease-out-quint",
                  "hover:bg-red-500/10 hover:text-red-400 focus-visible:ring-2 focus-visible:ring-red-400/50 focus-visible:outline-none",
                )}
              >
                <Trash2 className="size-3.5" />
              </button>
            </div>
          </li>
        ))}
      </ul>
      <ConfirmDialog
        open={confirmId !== null}
        onOpenChange={(open) => {
          if (!open && pendingId === null) setConfirmId(null);
        }}
        title="Görsel silinsin mi?"
        description="Görsel genel havuzdan kalıcı olarak silinir. Bir satış sitesi alanında kullanılıyorsa silinmez."
        confirmText="Sil"
        variant="destructive"
        loading={pendingId !== null}
        onConfirm={() => {
          if (confirmId) void remove(confirmId);
        }}
      />
    </>
  );
}
