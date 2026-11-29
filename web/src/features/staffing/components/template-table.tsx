"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { deleteTemplateAction } from "../actions";

export type OrganizationTemplateRow = {
  id: string;
  name: string;
  description: string | null;
  isDefault: boolean;
  canManage: boolean;
  createdAt: Date | string;
};

const dateFormat = new Intl.DateTimeFormat("tr-TR", { dateStyle: "medium" });

/** Şablon listesi: varsayılan bilgisi, açıklama ve sahibi olunan şablonlar için silme. */
export function OrganizationTemplateTable({ templates, canDelete }: { templates: OrganizationTemplateRow[]; canDelete: boolean }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [confirming, setConfirming] = useState<OrganizationTemplateRow | null>(null);
  const [message, setMessage] = useState<{ error: boolean; text: string } | null>(null);

  const remove = (id: string) =>
    startTransition(async () => {
      setMessage(null);
      const res = await deleteTemplateAction({ id });
      setMessage(res.ok ? { error: false, text: "Şablon silindi." } : { error: true, text: res.message });
      if (res.ok) router.refresh();
    });

  return (
    <div className="space-y-3">
      <ul className="divide-y divide-slate-700 rounded-xl border border-slate-700 bg-slate-800/50">
        {templates.map((t) => (
          <li key={t.id} className="flex flex-wrap items-start justify-between gap-3 p-4">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-medium text-white">{t.name}</span>
                <span className="rounded-full border border-slate-600 px-2 py-0.5 text-xs text-slate-400">
                  {t.isDefault ? "Varsayılan" : "Kişisel"}
                </span>
              </div>
              {t.description ? <p className="mt-1 text-sm text-slate-400">{t.description}</p> : null}
              <p className="mt-1 text-xs text-slate-500">
                {t.isDefault ? "Tüm ekipler kullanabilir" : "Yalnızca sizin kullanımınızda"} · {dateFormat.format(new Date(t.createdAt))}
              </p>
            </div>
            {canDelete && t.canManage ? (
              <Button size="sm" variant="ghost" disabled={pending} onClick={() => setConfirming(t)}>
                Sil
              </Button>
            ) : null}
          </li>
        ))}
      </ul>

      {message ? (
        <p role={message.error ? "alert" : "status"} className={message.error ? "text-sm text-destructive" : "text-sm text-green-400"}>
          {message.text}
        </p>
      ) : null}

      <ConfirmDialog
        open={confirming !== null}
        onOpenChange={(open) => {
          if (!open) setConfirming(null);
        }}
        title="Şablon silinsin mi?"
        description={`"${confirming?.name ?? ""}" listeden kaldırılır.`}
        confirmText="Sil"
        variant="destructive"
        onConfirm={() => {
          if (confirming) remove(confirming.id);
          setConfirming(null);
        }}
        loading={pending}
      />
    </div>
  );
}
