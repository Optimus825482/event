"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Badge } from "@/components/ui/badge";
import { ActionButton } from "@/components/ui/actions";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { EmptyState } from "@/components/layout/empty-state";
import { ACTION_ICONS, ENTITY_ICONS, SECTION_ICONS, STATUS_ICONS } from "@/components/ui/icons";
import { Input } from "@/components/ui/input";
import { SURFACE_INTERACTIVE } from "@/components/ui/surface";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import type { ActionResult } from "@/lib/action";
import { cn } from "@/lib/utils";
import {
  createBlankTemplateAction,
  deleteVenueTemplateAction,
  duplicateVenueTemplateAction,
  updateVenueTemplateAction,
} from "../actions";
import { countTemplateTabs, filterTemplates, type TemplateTab } from "./template-filter";
import { TemplateDetailDialog } from "./template-detail-dialog";
import { TemplateFormDialog, type TemplateFormValues } from "./template-form-dialog";
import { TemplatePreview, TemplatePreviewStage } from "./template-preview";
import type { TemplatePermissions, TemplateRow } from "./template-types";

type Props = TemplatePermissions & { templates: TemplateRow[] };

export function TemplateList({ templates, canEdit, canDelete, canCreate }: Props) {
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [tab, setTab] = useState<TemplateTab>("all");
  const [detail, setDetail] = useState<TemplateRow | null>(null);
  const [editing, setEditing] = useState<TemplateRow | null>(null);
  const [creating, setCreating] = useState(false);
  const [deleting, setDeleting] = useState<TemplateRow | null>(null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string[]>>({});

  const counts = countTemplateTabs(templates, query);
  const visible = filterTemplates(templates, query, tab);

  async function run(task: () => Promise<ActionResult<unknown>>, after?: () => void) {
    setPending(true);
    setError(null);
    setFieldErrors({});
    try {
      const res = await task();
      if (!res.ok) {
        setError(res.message);
        setFieldErrors(res.fieldErrors ?? {});
        return;
      }
      after?.();
      router.refresh();
    } catch {
      setError("Beklenmeyen bir hata oluştu");
    } finally {
      setPending(false);
    }
  }

  function closeForms(open: boolean) {
    if (open) return;
    setEditing(null);
    setCreating(false);
    setError(null);
    setFieldErrors({});
  }

  function submitForm(values: TemplateFormValues) {
    if (editing) {
      const id = editing.id;
      void run(() => updateVenueTemplateAction({ id, ...values }), () => setEditing(null));
    } else {
      void run(() => createBlankTemplateAction(values), () => setCreating(false));
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <div className="relative min-w-52 flex-1">
          <ACTION_ICONS.search aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            type="search"
            aria-label="Şablon ara"
            placeholder="Şablon ara..."
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            className="pl-9"
          />
        </div>
        {canCreate ? (
          <ActionButton action="create" onClick={() => setCreating(true)}>
            Yeni şablon oluştur
          </ActionButton>
        ) : null}
      </div>

      <Tabs value={tab} onValueChange={(v) => setTab(v as TemplateTab)}>
        <TabsList>
          <TabsTrigger value="all">
            <SECTION_ICONS.list aria-hidden="true" />
            Tümü ({counts.all})
          </TabsTrigger>
          <TabsTrigger value="public">
            <STATUS_ICONS.published aria-hidden="true" />
            Herkese açık ({counts.public})
          </TabsTrigger>
          <TabsTrigger value="private">
            <STATUS_ICONS.locked aria-hidden="true" />
            Özel ({counts.private})
          </TabsTrigger>
        </TabsList>
      </Tabs>

      {error && !editing && !creating ? (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      ) : null}

      {visible.length === 0 ? (
        <EmptyState
          icon={<ENTITY_ICONS.template />}
          title={templates.length === 0 ? "Henüz şablon yok." : "Aramanıza uyan şablon bulunamadı."}
          description={
            templates.length === 0
              ? '"Yeni şablon oluştur" ile boş bir şablon açabilir ya da bir etkinliğin masa yerleşiminde yerleşimi şablon olarak kaydedebilirsiniz.'
              : undefined
          }
        />
      ) : (
        <ul className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,18rem),1fr))] gap-4">
          {visible.map((t) => (
            <li key={t.id} className="min-w-0">
              <button
                type="button"
                onClick={() => setDetail(t)}
                aria-label={`${t.name} ayrıntıları`}
                className={cn(SURFACE_INTERACTIVE, "flex h-full w-full flex-col overflow-hidden text-left")}
              >
                <TemplatePreviewStage className="border-b border-white/[0.06]">
                  <TemplatePreview model={t.preview} title={`${t.name} önizlemesi`} className="size-full" />
                </TemplatePreviewStage>
                <div className="flex flex-1 flex-col gap-2 p-4">
                  <div className="flex items-start justify-between gap-3">
                    <h2 className="line-clamp-2 min-w-0 text-balance font-medium leading-snug">{t.name}</h2>
                    {t.isPublic ? (
                      <Badge variant="info">
                        <STATUS_ICONS.published aria-hidden="true" />
                        Herkese açık
                      </Badge>
                    ) : (
                      <Badge variant="secondary">
                        <STATUS_ICONS.locked aria-hidden="true" />
                        Özel
                      </Badge>
                    )}
                  </div>
                  <p className="line-clamp-2 min-h-10 text-sm text-muted-foreground">{t.description ?? "Açıklama yok"}</p>
                  <ul
                    aria-label="Şablon özeti"
                    className="mt-auto flex flex-wrap gap-x-4 gap-y-1 pt-1 text-xs text-muted-foreground tabular-nums"
                  >
                    <li className="flex items-center gap-1.5">
                      <ENTITY_ICONS.table aria-hidden="true" className="size-3.5" />
                      {t.tableCount} masa
                    </li>
                    <li className="flex items-center gap-1.5">
                      <ENTITY_ICONS.team aria-hidden="true" className="size-3.5" />
                      {t.capacity} kişi
                    </li>
                    <li className="flex items-center gap-1.5">
                      <ENTITY_ICONS.event aria-hidden="true" className="size-3.5" />
                      {t.usageCount} kez kullanıldı
                    </li>
                  </ul>
                  {t.createdByName ? (
                    <p className="truncate text-xs text-muted-foreground">Oluşturan: {t.createdByName}</p>
                  ) : null}
                </div>
              </button>
            </li>
          ))}
        </ul>
      )}

      <TemplateDetailDialog
        template={detail}
        pending={pending}
        canEdit={canEdit}
        canDelete={canDelete}
        canCreate={canCreate}
        onClose={() => setDetail(null)}
        onDuplicate={(t) => void run(() => duplicateVenueTemplateAction({ id: t.id }), () => setDetail(null))}
        onEdit={(t) => {
          setDetail(null);
          setEditing(t);
        }}
        onDelete={(t) => {
          setDetail(null);
          setDeleting(t);
        }}
      />

      <TemplateFormDialog
        open={editing !== null || creating}
        title={editing ? "Şablonu düzenle" : "Yeni şablon oluştur"}
        description={editing ? undefined : "Masasız boş bir şablon açılır; yerleşimi bir etkinlikten şablona kaydedebilirsiniz."}
        initial={editing ? { name: editing.name, description: editing.description ?? "", isPublic: editing.isPublic } : undefined}
        submitLabel={editing ? "Kaydet" : "Oluştur"}
        pending={pending}
        error={error}
        fieldErrors={fieldErrors}
        onOpenChange={closeForms}
        onSubmit={submitForm}
      />

      <ConfirmDialog
        open={deleting !== null}
        onOpenChange={(open) => (open ? null : setDeleting(null))}
        title="Şablon silinsin mi?"
        description="Şablonu kullanan etkinliklerin masaları etkilenmez. Bu işlem geri alınamaz."
        action="delete"
        confirmText="Sil"
        variant="destructive"
        loading={pending}
        onConfirm={() => {
          const target = deleting;
          if (target) void run(() => deleteVenueTemplateAction({ id: target.id }), () => setDeleting(null));
        }}
      />
    </div>
  );
}
