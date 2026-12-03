"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { ActionIconButton } from "@/components/ui/actions";
import { Badge } from "@/components/ui/badge";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { DataTableToolbar, SimpleDataTable } from "@/components/ui/data-table";
import { ENTITY_ICONS } from "@/components/ui/icons";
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
      <SimpleDataTable
        label="Ekip şablonları"
        toolbar={<DataTableToolbar title="Şablonlar" icon={<ENTITY_ICONS.template />} count={templates.length} />}
        minWidth={620}
        stickyFirst
        rows={templates}
        rowKey="id"
        columns={[
          { key: "name", header: "Şablon", cell: (t) => t.name },
          {
            key: "kind",
            header: "Tür",
            cell: (t) => <Badge variant={t.isDefault ? "info" : "secondary"}>{t.isDefault ? "Varsayılan" : "Kişisel"}</Badge>,
          },
          { key: "description", header: "Açıklama", muted: true, hideBelow: "md", cell: (t) => t.description ?? "—" },
          {
            key: "usage",
            header: "Kullanım",
            muted: true,
            hideBelow: "sm",
            cell: (t) => (t.isDefault ? "Tüm ekipler kullanabilir" : "Yalnızca sizin kullanımınızda"),
          },
          { key: "created", header: "Oluşturulma", muted: true, cell: (t) => dateFormat.format(new Date(t.createdAt)) },
        ]}
        actions={(t) =>
          canDelete && t.canManage ? (
            <ActionIconButton action="delete" label={`${t.name} şablonunu sil`} disabled={pending} onClick={() => setConfirming(t)} />
          ) : null
        }
      />

      {message ? (
        <p role={message.error ? "alert" : "status"} className={message.error ? "text-sm text-destructive" : "text-sm text-emerald-400"}>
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
        action="delete"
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
