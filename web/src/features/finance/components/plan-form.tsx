"use client";

import { useEffect, useState, type FormEvent } from "react";
import { SectionHeading } from "@/components/layout/section-heading";
import { ActionButton } from "@/components/ui/actions";
import { SECTION_ICONS } from "@/components/ui/icons";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { SURFACE, SURFACE_PADDING } from "@/components/ui/surface";
import { cn } from "@/lib/utils";
import { saveFinancePlanAction } from "../actions";
import { CASINO_COST_MODE_LABELS, CASINO_COST_MODES, type CasinoCostMode } from "../constants";
import { parseMoneyInput } from "../money";
import type { FinanceOverview } from "../overview";
import { AMOUNT_INPUT_ERROR } from "../view-model";
import { firstFieldErrors, useFinanceAction } from "./use-finance-action";

type Errors = Partial<Record<"targetProfit" | "casinoTransferPrice", string>>;

const toText = (amount: string) => amount.replace(".", ",");

/** Yazılan tutar kayıtlı değerle sayısal olarak aynı mı? Ayrıştırılamayan girdi kirli sayılır. */
function sameAmount(text: string, saved: string): boolean {
  return parseMoneyInput(text) === saved;
}

/** Hedef kâr ve Casino maliyet payı formu. */
export function PlanForm({
  overview,
  serverChanged,
  onDirtyChange,
}: {
  overview: FinanceOverview;
  /** Sunucudaki plan değerleri kullanıcı düzenlerken değişti mi? */
  serverChanged: boolean;
  /** Kaydedilmemiş (kirli) girdi durumunu üst bileşene bildirir. */
  onDirtyChange: (dirty: boolean) => void;
}) {
  const { plan, currency, event, permissions } = overview;
  const canEdit = permissions.edit;
  const { busy, error, setError, run } = useFinanceAction();
  const [targetProfit, setTargetProfit] = useState(toText(plan.targetProfit));
  const [mode, setMode] = useState<CasinoCostMode>(plan.casinoCostMode);
  const [transfer, setTransfer] = useState(toText(plan.casinoTransferPrice));
  const [errors, setErrors] = useState<Errors>({});

  // Sunucu değeriyle sayısal eşitlik temiz kabul edilir; böylece kendi kaydımız formu gereksiz kirli göstermez.
  const dirty =
    !sameAmount(targetProfit, plan.targetProfit) ||
    mode !== plan.casinoCostMode ||
    (mode === "transfer" && !sameAmount(transfer, plan.casinoTransferPrice));
  useEffect(() => {
    onDirtyChange(dirty);
  }, [dirty, onDirtyChange]);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!canEdit) return;
    const next: Errors = {};
    const profit = parseMoneyInput(targetProfit);
    if (profit === null) next.targetProfit = AMOUNT_INPUT_ERROR;
    // Fiyat alanı yalnızca "transfer" seçiliyken görünür; aksi hâlde kayıtlı değer korunur.
    const transferPrice = mode === "transfer" ? parseMoneyInput(transfer) : plan.casinoTransferPrice;
    if (transferPrice === null) next.casinoTransferPrice = AMOUNT_INPUT_ERROR;
    if (profit === null || transferPrice === null) {
      setErrors(next);
      setError(null);
      return;
    }
    setErrors({});
    const result = await run(
      () =>
        saveFinancePlanAction({
          eventId: event.id,
          targetProfit: profit,
          casinoCostMode: mode,
          casinoTransferPrice: transferPrice,
        }),
      "Plan kaydedildi",
    );
    if (result && !result.ok) {
      const server = firstFieldErrors(result.fieldErrors);
      setErrors({ targetProfit: server.targetProfit, casinoTransferPrice: server.casinoTransferPrice });
    }
  }

  return (
    <section
      role="region"
      aria-labelledby="finance-plan-heading"
      className={cn(SURFACE, SURFACE_PADDING.md, "min-w-0 space-y-4")}
    >
      <SectionHeading id="finance-plan-heading" title="Hedef kâr ve Casino payı" icon={<SECTION_ICONS.pricing />} />
      <form onSubmit={submit} noValidate aria-busy={busy} className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor="plan-target-profit">Hedef kâr</Label>
            <div className="flex items-center gap-2">
              <Input
                id="plan-target-profit"
                className="h-11"
                inputMode="decimal"
                value={targetProfit}
                readOnly={!canEdit || busy}
                onChange={(e) => {
                  setTargetProfit(e.target.value);
                  setErrors((prev) => ({ ...prev, targetProfit: undefined }));
                }}
                aria-invalid={errors.targetProfit ? true : undefined}
                aria-describedby={errors.targetProfit ? "plan-target-profit-error" : undefined}
              />
              <span className="text-sm text-muted-foreground">{currency}</span>
            </div>
            {errors.targetProfit ? (
              <p id="plan-target-profit-error" className="text-sm text-destructive">
                {errors.targetProfit}
              </p>
            ) : null}
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="plan-casino-mode">Casino maliyet payı</Label>
            <Select value={mode} onValueChange={(v) => setMode(v as CasinoCostMode)} disabled={!canEdit || busy}>
              <SelectTrigger id="plan-casino-mode" className="h-11 w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {CASINO_COST_MODES.map((m) => (
                  <SelectItem key={m} value={m}>
                    {CASINO_COST_MODE_LABELS[m]}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          {mode === "transfer" ? (
            <div className="space-y-1.5">
              <Label htmlFor="plan-transfer-price">Sandalye başı transfer fiyatı</Label>
              <div className="flex items-center gap-2">
                <Input
                  id="plan-transfer-price"
                  className="h-11"
                  inputMode="decimal"
                  value={transfer}
                  readOnly={!canEdit || busy}
                  onChange={(e) => {
                    setTransfer(e.target.value);
                    setErrors((prev) => ({ ...prev, casinoTransferPrice: undefined }));
                  }}
                  aria-invalid={errors.casinoTransferPrice ? true : undefined}
                  aria-describedby={errors.casinoTransferPrice ? "plan-transfer-price-error" : undefined}
                />
                <span className="text-sm text-muted-foreground">{currency}</span>
              </div>
              {errors.casinoTransferPrice ? (
                <p id="plan-transfer-price-error" className="text-sm text-destructive">
                  {errors.casinoTransferPrice}
                </p>
              ) : null}
            </div>
          ) : null}
        </div>

        {mode === "transfer" ? (
          <p className="text-sm text-muted-foreground">
            Kaydedince Casino maliyet payı gider kalemi otomatik oluşur/güncellenir.
          </p>
        ) : null}

        {serverChanged && dirty ? (
          <p role="status" className="text-sm text-amber-400">
            Sunucudaki plan değerleri değişti; girdiğiniz değerler korundu.
          </p>
        ) : null}

        {error ? (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        ) : null}
        {canEdit ? (
          <ActionButton action="save" type="submit" disabled={busy}>
            {busy ? "Kaydediliyor…" : "Planı kaydet"}
          </ActionButton>
        ) : null}
      </form>
    </section>
  );
}
