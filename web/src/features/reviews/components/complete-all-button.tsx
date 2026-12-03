"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { ActionButton } from "@/components/ui/actions";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { useToast } from "@/components/ui/toast";
import { completeAllReviewsAction } from "../actions";

/** Tam puanlı tüm taslakları tek seferde tamamlar (eksik puanlılara dokunmaz). */
export function CompleteAllButton({ eventId }: { eventId: string }) {
  const router = useRouter();
  const toast = useToast();
  const [open, setOpen] = useState(false);
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState<{ kind: "ok" | "error"; text: string } | null>(null);

  async function run() {
    setPending(true);
    setMessage(null);
    try {
      const res = await completeAllReviewsAction({ eventId });
      if (!res.ok) {
        setMessage({ kind: "error", text: res.message });
        toast.error(res.message);
        return;
      }
      const { completed, incomplete, skipped } = res.data;
      const parts = [`${completed} değerlendirme tamamlandı`];
      if (incomplete > 0) parts.push(`${incomplete} taslakta eksik puan var`);
      if (skipped > 0) parts.push(`${skipped} taslak, personel artık ekibinizde olmadığı için atlandı`);
      setMessage({ kind: "ok", text: `${parts.join("; ")}.` });
      toast.success(`${completed} değerlendirme tamamlandı`);
      router.refresh();
    } catch {
      setMessage({ kind: "error", text: "Beklenmeyen bir hata oluştu" });
      toast.error("Beklenmeyen bir hata oluştu");
    } finally {
      setPending(false);
      setOpen(false);
    }
  }

  return (
    <div className="space-y-2">
      <ActionButton action="approve" onClick={() => setOpen(true)} disabled={pending}>
        Tüm taslakları tamamla
      </ActionButton>
      {message ? (
        <p role={message.kind === "error" ? "alert" : "status"} className={message.kind === "error" ? "text-sm text-destructive" : "text-sm text-emerald-400"}>
          {message.text}
        </p>
      ) : null}
      <ConfirmDialog
        open={open}
        onOpenChange={setOpen}
        title="Tüm taslakları tamamla"
        description="Tüm kategorileri puanlanmış taslaklar tamamlanır ve kilitlenir. Eksik puanlı taslaklar olduğu gibi kalır."
        action="approve"
        confirmText="Tamamla"
        loading={pending}
        onConfirm={() => void run()}
      />
    </div>
  );
}
