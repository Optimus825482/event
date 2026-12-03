"use client";

import { Badge } from "@/components/ui/badge";
import { ActionButton } from "@/components/ui/actions";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { STATUS_ICONS } from "@/components/ui/icons";
import { formatDate } from "@/lib/utils";
import { PREVIEW_LEGEND, previewColor, TemplatePreview, TemplatePreviewStage } from "./template-preview";
import type { TemplatePermissions, TemplateRow } from "./template-types";

type Props = TemplatePermissions & {
  template: TemplateRow | null;
  pending: boolean;
  onClose: () => void;
  onDuplicate: (t: TemplateRow) => void;
  onEdit: (t: TemplateRow) => void;
  onDelete: (t: TemplateRow) => void;
};

export function TemplateDetailDialog({
  template,
  pending,
  canEdit,
  canDelete,
  canCreate,
  onClose,
  onDuplicate,
  onEdit,
  onDelete,
}: Props) {
  return (
    <Dialog open={template !== null} onOpenChange={(open) => (open ? null : onClose())}>
      <DialogContent className="max-w-2xl">
        {template ? (
          <>
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2">
                {template.name}
                <Badge variant={template.isPublic ? "info" : "secondary"}>
                  {template.isPublic ? <STATUS_ICONS.published aria-hidden="true" /> : <STATUS_ICONS.locked aria-hidden="true" />}
                  {template.isPublic ? "Herkese açık" : "Özel"}
                </Badge>
              </DialogTitle>
              <DialogDescription>{template.description ?? "Açıklama yok"}</DialogDescription>
            </DialogHeader>
            <TemplatePreviewStage className="rounded-lg border border-white/[0.06]">
              <TemplatePreview model={template.preview} showLabels title={`${template.name} yerleşim önizlemesi`} className="size-full" />
            </TemplatePreviewStage>
            <ul className="flex flex-wrap gap-4 text-xs text-muted-foreground" aria-label="Gösterge">
              {PREVIEW_LEGEND.map((l) => (
                <li key={l.kind} className="flex items-center gap-1">
                  <span className="inline-block size-2.5 rounded-full" style={{ backgroundColor: previewColor(l.kind) }} />
                  {l.label}
                </li>
              ))}
            </ul>
            <dl className="grid grid-cols-2 gap-x-4 gap-y-1 text-sm sm:grid-cols-4">
              <div>
                <dt className="text-xs text-muted-foreground">Masa</dt>
                <dd>{template.tableCount}</dd>
              </div>
              <div>
                <dt className="text-xs text-muted-foreground">Kapasite</dt>
                <dd>{template.capacity} kişi</dd>
              </div>
              <div>
                <dt className="text-xs text-muted-foreground">Kullanım</dt>
                <dd>{template.usageCount} kez</dd>
              </div>
              <div>
                <dt className="text-xs text-muted-foreground">Oluşturulma</dt>
                <dd>{formatDate(template.createdAt)}</dd>
              </div>
              {template.createdByName ? (
                <div className="col-span-2">
                  <dt className="text-xs text-muted-foreground">Oluşturan</dt>
                  <dd>{template.createdByName}</dd>
                </div>
              ) : null}
            </dl>
            <p className="text-xs text-muted-foreground">
              Şablonu uygulamak için bir etkinliğin masa yerleşimi sayfasında &quot;Şablonlar&quot; menüsünü kullanın.
            </p>
            <div className="flex flex-wrap justify-end gap-2">
              {canCreate ? (
                <ActionButton action="copy" size="sm" disabled={pending} onClick={() => onDuplicate(template)} />
              ) : null}
              {canEdit && template.canManage ? (
                <ActionButton action="edit" size="sm" disabled={pending} onClick={() => onEdit(template)} />
              ) : null}
              {canDelete && template.canManage ? (
                <ActionButton action="delete" size="sm" disabled={pending} onClick={() => onDelete(template)} />
              ) : null}
            </div>
          </>
        ) : null}
      </DialogContent>
    </Dialog>
  );
}
