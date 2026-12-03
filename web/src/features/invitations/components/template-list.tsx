"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { ActionButton, ActionIconButton } from "@/components/ui/actions";
import { ActionTooltip } from "@/components/ui/action-tooltip";
import { Badge } from "@/components/ui/badge";
import {
  DataTable,
  DataTableActions,
  DataTableActionsHead,
  DataTableBody,
  DataTableCell,
  DataTableEmpty,
  DataTableHead,
  DataTableHeader,
  DataTableRow,
  DataTableToolbar,
} from "@/components/ui/data-table";
import { ACTION_ICONS, ENTITY_ICONS } from "@/components/ui/icons";
import { SURFACE, SURFACE_PADDING } from "@/components/ui/surface";
import { cn } from "@/lib/utils";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Input } from "@/components/ui/input";
import { SELECT_CLASS } from "@/features/users/components/field";
import { createTemplateAction, deleteTemplateAction, setDefaultTemplateAction } from "../actions";
import { INVITATION_SIZES, SIZE_KEYS, type InvitationSizeKey } from "../elements";

export type TemplateListItem = {
  id: string;
  name: string;
  description: string | null;
  size: string;
  isDefault: boolean;
  isSystemTemplate: boolean;
  canManage: boolean;
};

type Props = { templates: TemplateListItem[]; canCreate: boolean; canEdit: boolean; canDelete: boolean; isAdmin: boolean };
type Outcome = { ok: true } | { ok: false; message: string };

function isSizeKey(value: string): value is InvitationSizeKey {
  return (SIZE_KEYS as readonly string[]).includes(value);
}

export function TemplateList({ templates, canCreate, canEdit, canDelete, isAdmin }: Props) {
  const router = useRouter();
  const [name, setName] = useState("");
  const [size, setSize] = useState<InvitationSizeKey>("A5");
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState<{ id: string; name: string } | null>(null);

  async function run(task: () => Promise<Outcome>, success: string) {
    setBusy(true);
    setMessage(null);
    try {
      const res = await task();
      if (!res.ok) {
        setMessage({ ok: false, text: res.message });
        return;
      }
      setMessage({ ok: true, text: success });
      router.refresh();
    } catch (error) {
      setMessage({
        ok: false,
        text: error instanceof Error && error.message ? error.message : "İşlem tamamlanamadı; lütfen tekrar deneyin.",
      });
    } finally {
      setBusy(false);
      setConfirmDelete(null);
    }
  }

  async function create(): Promise<Outcome> {
    const preset = INVITATION_SIZES[size];
    const res = await createTemplateAction({
      name,
      size,
      width: preset.width,
      height: preset.height,
      backgroundColor: "#FFFFFF",
      backgroundImage: null,
      backgroundGradient: null,
      elements: [],
    });
    if (res.ok) {
      setName("");
      router.push(`/templates/${res.data.id}`);
      return { ok: true };
    }
    return { ok: false, message: res.fieldErrors?.name?.[0] ?? res.message };
  }

  return (
    <div className="space-y-6">
      {canCreate ? (
        <form
          className={cn(SURFACE, SURFACE_PADDING.md, "flex flex-wrap items-end gap-3")}
          onSubmit={(e) => {
            e.preventDefault();
            void run(create, "Şablon oluşturuldu");
          }}
        >
          <label className="min-w-48 flex-1 space-y-1 text-sm">
            <span className="font-medium text-foreground">Yeni şablon adı</span>
            <Input value={name} maxLength={120} required onChange={(e) => setName(e.target.value)} />
          </label>
          <label className="space-y-1 text-sm">
            <span className="font-medium text-foreground">Boyut</span>
            <select className={SELECT_CLASS} value={size} onChange={(e) => isSizeKey(e.target.value) && setSize(e.target.value)}>
              {SIZE_KEYS.map((key) => (
                <option key={key} value={key}>
                  {INVITATION_SIZES[key].label}
                </option>
              ))}
            </select>
          </label>
          <ActionButton action="create" type="submit" disabled={busy || name.trim() === ""}>
            Oluştur
          </ActionButton>
        </form>
      ) : null}

      {message ? (
        <p role={message.ok ? "status" : "alert"} className={message.ok ? "text-sm text-emerald-400" : "text-sm text-red-400"}>
          {message.text}
        </p>
      ) : null}

      <DataTable
        label="Davetiye şablonları"
        toolbar={<DataTableToolbar title="Şablonlar" icon={<ENTITY_ICONS.template />} count={templates.length} />}
        minWidth={680}
        stickyFirst
      >
        <DataTableHeader>
          <DataTableRow>
            <DataTableHead>Ad</DataTableHead>
            <DataTableHead hideBelow="md">Açıklama</DataTableHead>
            <DataTableHead>Boyut</DataTableHead>
            <DataTableHead>Durum</DataTableHead>
            <DataTableActionsHead />
          </DataTableRow>
        </DataTableHeader>
        <DataTableBody>
          {templates.length === 0 ? (
            <DataTableEmpty
              colSpan={5}
              icon={<ENTITY_ICONS.template />}
              title="Henüz şablon yok"
              description="Yukarıdan yeni bir davetiye şablonu oluşturun."
            />
          ) : (
            templates.map((t) => (
              <DataTableRow key={t.id}>
                <DataTableCell primary>{t.name}</DataTableCell>
                <DataTableCell hideBelow="md" muted>
                  {t.description ?? "Açıklama yok"}
                </DataTableCell>
                <DataTableCell>
                  <Badge variant="outline">{t.size}</Badge>
                </DataTableCell>
                <DataTableCell>
                  <span className="flex flex-wrap gap-1">
                    {t.isDefault ? (
                      <Badge variant="success">
                        <ACTION_ICONS.approve aria-hidden="true" />
                        Varsayılan
                      </Badge>
                    ) : null}
                    {t.isSystemTemplate ? <Badge variant="info">Sistem</Badge> : null}
                  </span>
                </DataTableCell>
                <DataTableActions>
                  {canEdit && t.canManage ? (
                    <ActionIconButton action="edit" label={`${t.name} düzenle`} href={`/templates/${t.id}`} />
                  ) : null}
                  {canEdit && isAdmin && !t.isDefault ? (
                    <ActionTooltip label={`${t.name} varsayılan yap`}>
                      <ActionIconButton
                        action="setDefault"
                        disabled={busy}
                        label={`${t.name} varsayılan yap`}
                        onClick={() => void run(() => setDefaultTemplateAction({ id: t.id }), "Varsayılan şablon güncellendi")}
                      />
                    </ActionTooltip>
                  ) : null}
                  {canDelete && t.canManage && !t.isSystemTemplate ? (
                    <ActionIconButton
                      action="delete"
                      label={`${t.name} sil`}
                      disabled={busy}
                      onClick={() => setConfirmDelete({ id: t.id, name: t.name })}
                    />
                  ) : null}
                </DataTableActions>
              </DataTableRow>
            ))
          )}
        </DataTableBody>
      </DataTable>
      <ConfirmDialog
        open={confirmDelete !== null}
        onOpenChange={(open) => {
          if (!open) setConfirmDelete(null);
        }}
        title="Şablon silinsin mi?"
        description={confirmDelete ? `"${confirmDelete.name}" şablonu silinecek. Devam edilsin mi?` : ""}
        action="delete"
        confirmText="Sil"
        variant="destructive"
        loading={busy}
        onConfirm={() => {
          if (confirmDelete) void run(() => deleteTemplateAction({ id: confirmDelete.id }), "Şablon silindi");
        }}
      />
    </div>
  );
}
