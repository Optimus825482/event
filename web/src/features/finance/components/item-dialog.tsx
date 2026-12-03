"use client";

import { useState, type FormEvent } from "react";
import { ActionButton } from "@/components/ui/actions";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { SURFACE_INSET, SURFACE_PADDING } from "@/components/ui/surface";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";
import { formatMoney as formatSignedMoney } from "@/features/archive/format";
import {
  createFinanceItemAction,
  createFnbCostAction,
  updateFinanceItemAction,
  updateFnbCostAction,
} from "../actions";
import { artistTaxes, parseRateInput } from "../artist-tax";
import {
  CATEGORIES_BY_DIRECTION,
  FINANCE_BASES,
  FINANCE_BASIS_LABELS,
  FINANCE_CATEGORY_LABELS,
  FINANCE_DIRECTION_LABELS,
  FINANCE_DIRECTIONS,
  FNB_COST_CATEGORIES,
  type FinanceBasis,
  type FinanceCategory,
  type FinanceDirection,
  type FnbCostCategory,
} from "../constants";
import { addMoney, multiplyMoney, parseMoneyInput } from "../money";
import type { FinanceOverview } from "../overview";
import { itemFormToInput, type ItemForm } from "../view-model";
import { firstFieldErrors, useFinanceAction } from "./use-finance-action";

export type FinanceItem = FinanceOverview["items"][number];

/** İletişim kutusunun düzenlediği kalem; Entertainment ve F&B ekranları aynı biçimi verir. */
export type DialogItem = Pick<
  FinanceItem,
  | "id"
  | "direction"
  | "category"
  | "label"
  | "basis"
  | "unitAmount"
  | "estimatedAmount"
  | "enteredActual"
  | "vendor"
  | "dueDate"
  | "paidAt"
  | "note"
> & {
  /** Sanatçı ücretinin oranları; F&B kalemlerinde yoktur. */
  vatRate?: string | null;
  withholdingRate?: string | null;
};

type Errors = Partial<
  Record<
    "label" | "category" | "estimated" | "actual" | "unit" | "vendor" | "dueDate" | "note" | "vatRate" | "withholdingRate",
    string
  >
>;

const SERVER_FIELDS: Record<string, keyof Errors> = {
  label: "label",
  category: "category",
  estimatedAmount: "estimated",
  actualAmount: "actual",
  unitAmount: "unit",
  vendor: "vendor",
  dueDate: "dueDate",
  note: "note",
  vatRate: "vatRate",
  withholdingRate: "withholdingRate",
};

function amountText(amount: string | null): string {
  return amount === null ? "" : amount.replace(".", ",");
}

/**
 * Kalem ekleme / düzenleme iletişim kutusu. Yalnızca açıkken çizilir; her açılışta sıfırdan başlar.
 * `variant="fnb"`: F&B'nin kendi paneli; yön her zaman giderdir, kategori F&B maliyeti ya da Personel.
 */
export function ItemDialog({
  eventId,
  currency,
  item,
  expectedPeople,
  variant = "finance",
  onClose,
}: {
  eventId: string;
  currency: string;
  item: DialogItem | null;
  /** Beklenen kişi sayısı: kişi başı kalemde tahmini tutarın önizlemesi için. */
  expectedPeople: number;
  variant?: "finance" | "fnb";
  onClose: () => void;
}) {
  const { busy, error, setError, run } = useFinanceAction();
  const fnb = variant === "fnb";
  const [form, setForm] = useState<ItemForm>({
    direction: item?.direction ?? "expense",
    category: item?.category ?? (fnb ? FNB_COST_CATEGORIES[0] : CATEGORIES_BY_DIRECTION.expense[0]!),
    label: item?.label ?? "",
    basis: item?.basis ?? "fixed",
    unit: amountText(item?.unitAmount ?? null),
    estimated: item && item.basis === "fixed" ? amountText(item.estimatedAmount) : "",
    actual: amountText(item?.enteredActual ?? null),
    vendor: item?.vendor ?? "",
    dueDate: item?.dueDate ?? "",
    paid: item ? item.paidAt !== null : false,
    // Düzenleme tam değiştirmedir: mevcut not her zaman geri gönderilir.
    note: item?.note ?? "",
    vatRate: amountText(item?.vatRate ?? null),
    withholdingRate: amountText(item?.withholdingRate ?? null),
  });
  const [errors, setErrors] = useState<Errors>({});

  const editing = item !== null;
  const categories: readonly FinanceCategory[] = fnb ? FNB_COST_CATEGORIES : CATEGORIES_BY_DIRECTION[form.direction];
  const perGuest = form.basis === "per_guest";
  const expense = form.direction === "expense";

  // Kişi başı önizleme: birim geçerliyse birim × beklenen kişi.
  const unitParsed = perGuest ? parseMoneyInput(form.unit) : null;
  const preview = unitParsed === null ? null : multiplyMoney(unitParsed, expectedPeople);

  // Sanatçı ücreti: girilen tutar sanatçının eline geçen nettir; stopaj ve KDV ayrı gider satırı olur.
  const taxable = !fnb && expense && form.category === "artist_fee";
  const netPreview = perGuest ? preview : parseMoneyInput(form.estimated);
  const vatParsed = parseRateInput(form.vatRate);
  const withholdingParsed = parseRateInput(form.withholdingRate);
  const taxPreview =
    taxable && netPreview !== null && vatParsed !== undefined && withholdingParsed !== undefined && (vatParsed ?? withholdingParsed) !== null
      ? artistTaxes(netPreview, { vatRate: vatParsed, withholdingRate: withholdingParsed })
      : null;

  function patch(next: Partial<ItemForm>, field?: keyof Errors) {
    setForm((prev) => ({ ...prev, ...next }));
    if (field) setErrors((prev) => ({ ...prev, [field]: undefined }));
  }

  function changeDirection(direction: FinanceDirection) {
    const allowed = CATEGORIES_BY_DIRECTION[direction];
    setForm((prev) => ({
      ...prev,
      direction,
      category: allowed.includes(prev.category) ? prev.category : allowed[0]!,
      paid: direction === "expense" ? prev.paid : false,
    }));
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    const parsed = itemFormToInput(form);
    if (!parsed.ok) {
      setErrors(parsed.errors);
      setError(null);
      const first = parsed.errors.unit
        ? "item-unit"
        : parsed.errors.estimated
          ? "item-estimated"
          : parsed.errors.actual
            ? "item-actual"
            : parsed.errors.withholdingRate
              ? "item-withholding"
              : "item-vat";
      document.getElementById(first)?.focus();
      return;
    }
    setErrors({});
    const { direction, ...fields } = parsed.value;
    const result = await run(() => {
      if (fnb) {
        const category = fields.category as FnbCostCategory;
        return item
          ? updateFnbCostAction({ id: item.id, ...fields, category })
          : createFnbCostAction({ eventId, ...fields, category });
      }
      return item
        ? updateFinanceItemAction({ id: item.id, ...fields })
        : createFinanceItemAction({ eventId, direction, ...fields });
    }, editing ? "Kalem güncellendi" : "Kalem eklendi");
    if (result?.ok) {
      onClose();
    } else if (result && !result.ok) {
      const next: Errors = {};
      for (const [key, message] of Object.entries(firstFieldErrors(result.fieldErrors))) {
        const field = SERVER_FIELDS[key];
        if (field) next[field] = message;
      }
      setErrors(next);
    }
  }

  function fieldError(name: keyof Errors) {
    const message = errors[name];
    return message ? (
      <p id={`item-${name}-error`} className="text-sm text-destructive">
        {message}
      </p>
    ) : null;
  }
  const describedBy = (name: keyof Errors) => (errors[name] ? `item-${name}-error` : undefined);

  return (
    <Dialog open onOpenChange={(open) => (open ? undefined : onClose())}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{editing ? "Kalemi düzenle" : fnb ? "Gider kalemi ekle" : "Kalem ekle"}</DialogTitle>
        </DialogHeader>
        <form onSubmit={submit} noValidate className="space-y-4">
          {fnb ? null : editing ? (
            <p className="text-sm text-muted-foreground">
              Yön: <span className="font-medium text-foreground">{FINANCE_DIRECTION_LABELS[form.direction]}</span>
            </p>
          ) : (
            <div className="space-y-1.5">
              <Label htmlFor="item-direction">Yön</Label>
              <Select value={form.direction} onValueChange={(v) => changeDirection(v as FinanceDirection)}>
                <SelectTrigger id="item-direction" className="h-11 w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {FINANCE_DIRECTIONS.map((d) => (
                    <SelectItem key={d} value={d}>
                      {FINANCE_DIRECTION_LABELS[d]}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          )}

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="item-category">Kategori</Label>
              <Select
                value={form.category}
                onValueChange={(v) => patch({ category: v as ItemForm["category"] }, "category")}
              >
                <SelectTrigger
                  id="item-category"
                  className="h-11 w-full"
                  aria-invalid={errors.category ? true : undefined}
                  aria-describedby={describedBy("category")}
                >
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {categories.map((c) => (
                    <SelectItem key={c} value={c}>
                      {FINANCE_CATEGORY_LABELS[c]}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              {fieldError("category")}
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="item-basis">Hesap yöntemi</Label>
              <Select value={form.basis} onValueChange={(v) => patch({ basis: v as FinanceBasis }, "unit")}>
                <SelectTrigger id="item-basis" className="h-11 w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {FINANCE_BASES.map((b) => (
                    <SelectItem key={b} value={b}>
                      {FINANCE_BASIS_LABELS[b]}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="item-label">Kalem adı</Label>
            <Input
              id="item-label"
              className="h-11"
              value={form.label}
              maxLength={120}
              onChange={(e) => patch({ label: e.target.value }, "label")}
              aria-invalid={errors.label ? true : undefined}
              aria-describedby={describedBy("label")}
            />
            {fieldError("label")}
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            {perGuest ? (
              <div className="space-y-1.5">
                <Label htmlFor="item-unit">Kişi başı tutar ({currency})</Label>
                <Input
                  id="item-unit"
                  className="h-11"
                  inputMode="decimal"
                  value={form.unit}
                  onChange={(e) => patch({ unit: e.target.value }, "unit")}
                  aria-invalid={errors.unit ? true : undefined}
                  aria-describedby={errors.unit ? "item-unit-error" : "item-unit-hint"}
                />
                {fieldError("unit")}
                <p id="item-unit-hint" className="text-xs text-muted-foreground tabular-nums">
                  {preview === null
                    ? `Tahmini tutar: birim × ${expectedPeople} beklenen kişi`
                    : `× ${expectedPeople} kişi = ${formatSignedMoney(preview, currency)}`}
                </p>
              </div>
            ) : (
              <div className="space-y-1.5">
                <Label htmlFor="item-estimated">Tahmini tutar ({currency})</Label>
                <Input
                  id="item-estimated"
                  className="h-11"
                  inputMode="decimal"
                  value={form.estimated}
                  onChange={(e) => patch({ estimated: e.target.value }, "estimated")}
                  aria-invalid={errors.estimated ? true : undefined}
                  aria-describedby={describedBy("estimated")}
                />
                {fieldError("estimated")}
              </div>
            )}
            <div className="space-y-1.5">
              <Label htmlFor="item-actual">Gerçekleşen tutar ({currency})</Label>
              <Input
                id="item-actual"
                className="h-11"
                inputMode="decimal"
                value={form.actual}
                onChange={(e) => patch({ actual: e.target.value }, "actual")}
                aria-invalid={errors.actual ? true : undefined}
                aria-describedby={errors.actual ? "item-actual-error" : perGuest ? "item-actual-hint" : undefined}
              />
              {fieldError("actual")}
              {perGuest ? (
                <p id="item-actual-hint" className="text-xs text-muted-foreground">
                  Boş bırakılırsa kapıdan giren kişi sayısıyla hesaplanır.
                </p>
              ) : null}
            </div>
          </div>

          {taxable ? (
            <fieldset className={cn(SURFACE_INSET, SURFACE_PADDING.sm, "space-y-3")}>
              <legend className="px-1 text-sm font-medium">Vergiler</legend>
              <p id="item-tax-hint" className="text-xs text-muted-foreground">
                Girilen tutar sanatçının eline geçen net ücrettir. Stopaj brüt ödemeden kesilir (brüt = net ÷ (1 −
                stopaj)); KDV brüt üzerinden hesaplanır. İkisi de ayrı gider satırı olarak eklenir.
              </p>
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="item-withholding">Stopaj oranı (%)</Label>
                  <Input
                    id="item-withholding"
                    className="h-11"
                    inputMode="decimal"
                    placeholder="Yok"
                    value={form.withholdingRate}
                    onChange={(e) => patch({ withholdingRate: e.target.value }, "withholdingRate")}
                    aria-invalid={errors.withholdingRate ? true : undefined}
                    aria-describedby={errors.withholdingRate ? "item-withholdingRate-error" : "item-tax-hint"}
                  />
                  {fieldError("withholdingRate")}
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="item-vat">KDV oranı (%)</Label>
                  <Input
                    id="item-vat"
                    className="h-11"
                    inputMode="decimal"
                    placeholder="Yok"
                    value={form.vatRate}
                    onChange={(e) => patch({ vatRate: e.target.value }, "vatRate")}
                    aria-invalid={errors.vatRate ? true : undefined}
                    aria-describedby={errors.vatRate ? "item-vatRate-error" : "item-tax-hint"}
                  />
                  {fieldError("vatRate")}
                </div>
              </div>
              {taxPreview && netPreview !== null ? (
                <dl className="grid grid-cols-[1fr_auto] gap-x-4 gap-y-1 text-sm tabular-nums" aria-live="polite">
                  <dt className="text-muted-foreground">Brüt ücret</dt>
                  <dd className="text-right">{formatSignedMoney(taxPreview.gross, currency)}</dd>
                  <dt className="text-muted-foreground">Stopaj</dt>
                  <dd className="text-right">{formatSignedMoney(taxPreview.withholding, currency)}</dd>
                  <dt className="text-muted-foreground">KDV</dt>
                  <dd className="text-right">{formatSignedMoney(taxPreview.vat, currency)}</dd>
                  <dt className="font-medium">Toplam maliyet</dt>
                  <dd className="text-right font-medium">
                    {formatSignedMoney(addMoney(netPreview, taxPreview.withholding, taxPreview.vat), currency)}
                  </dd>
                </dl>
              ) : null}
            </fieldset>
          ) : null}

          {expense ? (
            <>
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="item-vendor">Tedarikçi</Label>
                  <Input
                    id="item-vendor"
                    className="h-11"
                    value={form.vendor}
                    maxLength={120}
                    onChange={(e) => patch({ vendor: e.target.value }, "vendor")}
                    aria-invalid={errors.vendor ? true : undefined}
                    aria-describedby={describedBy("vendor")}
                  />
                  {fieldError("vendor")}
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="item-due">Ödeme vadesi</Label>
                  <Input
                    id="item-due"
                    type="date"
                    className="h-11"
                    value={form.dueDate}
                    onChange={(e) => patch({ dueDate: e.target.value }, "dueDate")}
                    aria-invalid={errors.dueDate ? true : undefined}
                    aria-describedby={describedBy("dueDate")}
                  />
                  {fieldError("dueDate")}
                </div>
              </div>
              <label htmlFor="item-paid" className="flex min-h-11 cursor-pointer items-center gap-3 text-sm">
                <Checkbox
                  id="item-paid"
                  checked={form.paid}
                  onCheckedChange={(checked) => patch({ paid: checked === true })}
                />
                Ödendi
              </label>
            </>
          ) : null}

          <div className="space-y-1.5">
            <Label htmlFor="item-note">Not</Label>
            <Textarea
              id="item-note"
              value={form.note}
              maxLength={500}
              onChange={(e) => patch({ note: e.target.value }, "note")}
              aria-invalid={errors.note ? true : undefined}
              aria-describedby={describedBy("note")}
            />
            {fieldError("note")}
          </div>

          {error ? (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          ) : null}
          <DialogFooter>
            <ActionButton action="cancel" onClick={onClose} disabled={busy} />
            <ActionButton action="save" type="submit" disabled={busy} />
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
