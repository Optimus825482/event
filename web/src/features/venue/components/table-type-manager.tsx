"use client";

import { formatCurrency } from "@/lib/money-format";
import { useRouter } from "next/navigation";
import { useId, useState, type FormEvent } from "react";
import { Badge } from "@/components/ui/badge";
import { ActionButton, ActionIconButton } from "@/components/ui/actions";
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
import { ENTITY_ICONS } from "@/components/ui/icons";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { useToast } from "@/components/ui/toast";
import type { ActionResult } from "@/lib/action";
import { createTableTypeAction, deleteTableTypeAction, updateTableTypeAction } from "../actions";
import { MAX_TABLE_CAPACITY, TABLE_SHAPES } from "../schemas";

export type TableTypeRowView = {
  id: string;
  name: string;
  color: string;
  shape: string;
  capacity: number;
  basePrice: string;
  currency: string;
  minSpacing: number;
  isActive: boolean;
  usageCount: number;
};

type Props = { tableTypes: TableTypeRowView[]; canCreate: boolean; canEdit: boolean; canDelete: boolean };

const SHAPE_LABELS: Record<(typeof TABLE_SHAPES)[number], string> = {
  round: "Yuvarlak",
  rectangle: "Dikdörtgen",
  square: "Kare",
};

const fieldClass =
  "w-full rounded-md border border-input bg-background px-3 py-2 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring";

function Errors({ messages }: { messages: string[] | undefined }) {
  return messages?.map((m) => (
    <p key={m} role="alert" className="text-sm text-destructive">
      {m}
    </p>
  ));
}

export function TableTypeManager({ tableTypes, canCreate, canEdit, canDelete }: Props) {
  const router = useRouter();
  const toast = useToast();
  const ids = useId();
  const [editing, setEditing] = useState<TableTypeRowView | "new" | null>(null);
  const [deleting, setDeleting] = useState<TableTypeRowView | null>(null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string[]>>({});

  async function run(task: () => Promise<ActionResult<unknown>>, after: () => void, successMessage: string) {
    setPending(true);
    setError(null);
    setFieldErrors({});
    try {
      const res = await task();
      if (!res.ok) {
        setError(res.message);
        setFieldErrors(res.fieldErrors ?? {});
        toast.error(res.message);
        return;
      }
      toast.success(successMessage);
      after();
      router.refresh();
    } catch {
      setError("Beklenmeyen bir hata oluştu");
      toast.error("Beklenmeyen bir hata oluştu");
    } finally {
      setPending(false);
    }
  }

  function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    const values = {
      name: form.get("name"),
      color: form.get("color"),
      shape: form.get("shape"),
      capacity: form.get("capacity"),
      basePrice: form.get("basePrice"),
      minSpacing: form.get("minSpacing"),
      isActive: form.get("isActive") === "on",
    };
    const target = editing;
    void run(
      () => (target && target !== "new" ? updateTableTypeAction({ id: target.id, ...values }) : createTableTypeAction(values)),
      () => setEditing(null),
      target && target !== "new" ? "Masa tipi güncellendi" : "Masa tipi eklendi",
    );
  }

  const current = editing && editing !== "new" ? editing : null;

  return (
    <div className="space-y-4">
      {error && editing === null ? (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      ) : null}

      <DataTable
        label="Masa tipleri"
        toolbar={
          <DataTableToolbar title="Masa tipleri" icon={<ENTITY_ICONS.table />} count={tableTypes.length}>
            {canCreate ? (
              <ActionButton action="create" size="sm" onClick={() => setEditing("new")} disabled={pending}>
                Yeni masa tipi
              </ActionButton>
            ) : null}
          </DataTableToolbar>
        }
        minWidth={720}
        stickyFirst
      >
        <DataTableHeader>
          <DataTableRow>
            <DataTableHead>Ad</DataTableHead>
            <DataTableHead hideBelow="md">Şekil</DataTableHead>
            <DataTableHead numeric>Kapasite</DataTableHead>
            <DataTableHead numeric>Taban fiyat</DataTableHead>
            <DataTableHead numeric hideBelow="md">
              Kullanım
            </DataTableHead>
            <DataTableHead>Durum</DataTableHead>
            <DataTableActionsHead />
          </DataTableRow>
        </DataTableHeader>
        <DataTableBody>
          {tableTypes.length === 0 ? (
            <DataTableEmpty colSpan={7} icon={<ENTITY_ICONS.table />} title="Henüz masa tipi yok." />
          ) : (
            tableTypes.map((t) => (
              <DataTableRow key={t.id}>
                <DataTableCell primary>
                  <span className="inline-flex items-center gap-2">
                    <span className="size-3 rounded-full" style={{ backgroundColor: t.color }} aria-hidden />
                    {t.name}
                  </span>
                </DataTableCell>
                <DataTableCell hideBelow="md">{SHAPE_LABELS[t.shape as keyof typeof SHAPE_LABELS] ?? t.shape}</DataTableCell>
                <DataTableCell numeric>{t.capacity}</DataTableCell>
                <DataTableCell numeric>{formatCurrency(String(t.basePrice), t.currency)}</DataTableCell>
                <DataTableCell numeric hideBelow="md">
                  {t.usageCount} masa
                </DataTableCell>
                <DataTableCell>
                  <Badge variant={t.isActive ? "success" : "secondary"}>{t.isActive ? "Aktif" : "Pasif"}</Badge>
                </DataTableCell>
                <DataTableActions>
                  {canEdit ? (
                    <ActionIconButton action="edit" label={`${t.name} düzenle`} disabled={pending} onClick={() => setEditing(t)} />
                  ) : null}
                  {canDelete && t.usageCount === 0 ? (
                    <ActionIconButton action="delete" label={`${t.name} sil`} disabled={pending} onClick={() => setDeleting(t)} />
                  ) : null}
                </DataTableActions>
              </DataTableRow>
            ))
          )}
        </DataTableBody>
      </DataTable>

      <Dialog open={editing !== null} onOpenChange={(open) => (open ? null : setEditing(null))}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{current ? "Masa tipini düzenle" : "Yeni masa tipi"}</DialogTitle>
          </DialogHeader>
          <form key={current?.id ?? "new"} className="grid gap-3 sm:grid-cols-2" onSubmit={onSubmit}>
            <div className="space-y-1 sm:col-span-2">
              <Label htmlFor={`${ids}-name`}>Ad</Label>
              <input id={`${ids}-name`} name="name" defaultValue={current?.name} required maxLength={60} className={fieldClass} />
              <Errors messages={fieldErrors.name} />
            </div>
            <div className="space-y-1">
              <Label htmlFor={`${ids}-shape`}>Şekil</Label>
              <select id={`${ids}-shape`} name="shape" defaultValue={current?.shape ?? "round"} className={fieldClass}>
                {TABLE_SHAPES.map((s) => (
                  <option key={s} value={s}>
                    {SHAPE_LABELS[s]}
                  </option>
                ))}
              </select>
              <Errors messages={fieldErrors.shape} />
            </div>
            <div className="space-y-1">
              <Label htmlFor={`${ids}-color`}>Renk</Label>
              <input id={`${ids}-color`} name="color" type="color" defaultValue={current?.color ?? "#3b82f6"} className="h-9 w-20 rounded border border-input" />
              <Errors messages={fieldErrors.color} />
            </div>
            <div className="space-y-1">
              <Label htmlFor={`${ids}-capacity`}>Kapasite</Label>
              <input id={`${ids}-capacity`} name="capacity" type="number" min={1} max={MAX_TABLE_CAPACITY} required defaultValue={current?.capacity ?? 8} className={fieldClass} />
              <Errors messages={fieldErrors.capacity} />
            </div>
            <div className="space-y-1">
              <Label htmlFor={`${ids}-price`}>Taban fiyat</Label>
              <input id={`${ids}-price`} name="basePrice" type="number" min={0} step="0.01" required defaultValue={current ? Number(current.basePrice) : 0} className={fieldClass} />
              <Errors messages={fieldErrors.basePrice} />
            </div>
            <div className="space-y-1">
              <Label htmlFor={`${ids}-spacing`}>Asgari aralık (px)</Label>
              <input id={`${ids}-spacing`} name="minSpacing" type="number" min={0} max={1000} defaultValue={current?.minSpacing ?? 50} className={fieldClass} />
              <Errors messages={fieldErrors.minSpacing} />
            </div>
            <label className="flex items-center gap-2 self-end text-sm">
              <input type="checkbox" name="isActive" defaultChecked={current?.isActive ?? true} /> Aktif
            </label>
            {error ? (
              <p role="alert" className="text-sm text-destructive sm:col-span-2">
                {error}
              </p>
            ) : null}
            <div className="flex justify-end gap-2 sm:col-span-2">
              <ActionButton action="cancel" onClick={() => setEditing(null)} />
              <ActionButton action="save" type="submit" disabled={pending} />
            </div>
          </form>
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={deleting !== null}
        onOpenChange={(open) => (open ? null : setDeleting(null))}
        title="Masa tipi silinsin mi?"
        description="Kullanımdaki tipler silinemez; bunun yerine pasife alın."
        action="delete"
        confirmText="Sil"
        variant="destructive"
        loading={pending}
        onConfirm={() => {
          const target = deleting;
          if (target) void run(() => deleteTableTypeAction({ id: target.id }), () => setDeleting(null), "Masa tipi silindi");
        }}
      />
    </div>
  );
}
