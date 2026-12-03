"use client";

import { formatCurrency, withCurrency } from "@/lib/money-format";
import { useState } from "react";
import { SectionHeading } from "@/components/layout/section-heading";
import { ActionButton } from "@/components/ui/actions";
import { Badge } from "@/components/ui/badge";
import {
  DataTable,
  DataTableBody,
  DataTableCell,
  DataTableHead,
  DataTableHeader,
  DataTableRow,
} from "@/components/ui/data-table";
import { SECTION_ICONS, STATUS_ICONS } from "@/components/ui/icons";
import { Input } from "@/components/ui/input";
import { SURFACE, SURFACE_PADDING } from "@/components/ui/surface";
import { SALE_CATEGORIES, type SaleCategory } from "@/domain/seating";
import { cn, formatDate } from "@/lib/utils";
import { computeRecommendationAction, saveCoefficientsAction, saveFinalPricesAction } from "../actions";
import { CASINO_COST_MODE_LABELS } from "../constants";
import { parseMoneyInput, toMilli } from "../money";
import type { FinanceOverview } from "../overview";
import type { RecommendationView } from "../recommendation-service";
import {
  coefficientValue,
  coefficientsDirty,
  finalPricesFromForm,
  priceRows,
  recommendationNote,
  recommendationStamp,
} from "../view-model";
import { firstFieldErrors, useFinanceAction } from "./use-finance-action";

export type ComputedRecommendation = { view: RecommendationView; stamp: string };

type Texts = Record<SaleCategory, string>;
type CategoryErrors = Partial<Record<SaleCategory, string>>;

function pickTexts(read: (category: SaleCategory) => string): Texts {
  return { standard: read("standard"), premium: read("premium"), vip: read("vip") };
}

/** Katsayı metinleri sayısal olarak aynı mı? Ayrıştırılamayan girdi farklı sayılır. */
function sameCoefficient(a: string, b: string): boolean {
  try {
    return toMilli(coefficientValue(a)) === toMilli(coefficientValue(b));
  } catch {
    return false;
  }
}

/** Tutar metinleri sayısal olarak aynı mı? İki taraf da boşsa aynıdır. */
function sameAmount(a: string, b: string): boolean {
  const left = parseMoneyInput(a);
  const right = parseMoneyInput(b);
  if (left === null || right === null) return a.trim() === "" && b.trim() === "";
  return left === right;
}

/**
 * Sunucu değerleri değişince yalnız temiz alanları günceller. Kullanıcı girdisi önceki sunucu
 * değerinden farklıysa (kirli) korunur; yeni sunucu değeriyle aynıysa kanonik biçime çevrilir.
 */
function mergeClean(
  current: Texts,
  previous: Texts,
  next: Texts,
  same: (a: string, b: string) => boolean,
): Texts {
  const merged = { ...current };
  for (const category of SALE_CATEGORIES) {
    if (same(current[category], previous[category]) || same(current[category], next[category])) {
      merged[category] = next[category];
    }
  }
  return merged;
}

/** Katsayılar, tavsiye hesabı ve kesin fiyatlar. */
export function PricingSection({
  overview,
  computed,
  onComputed,
}: {
  overview: FinanceOverview;
  computed: ComputedRecommendation | null;
  onComputed: (value: ComputedRecommendation) => void;
}) {
  const { currency, event, plan, permissions, pricesLocked } = overview;
  const rows = priceRows(overview);
  const canEdit = permissions.edit && !pricesLocked;
  const readOnly = !permissions.edit;

  const [coefficients, setCoefficients] = useState<Texts>(() =>
    pickTexts((c) => rows.find((r) => r.category === c)!.coefficient),
  );
  const [finals, setFinals] = useState<Texts>(() => pickTexts((c) => rows.find((r) => r.category === c)!.finalPrice));
  const [coefficientErrors, setCoefficientErrors] = useState<CategoryErrors>({});
  const [finalErrors, setFinalErrors] = useState<CategoryErrors>({});

  // Her alan grubu yalnızca kendi sunucu değeri değişince sıfırlanır; kullanıcının yazdığı (kirli)
  // alanlar korunur, öbür grubun kaydedilmemiş girdisi de olduğu gibi kalır.
  const savedCoefficients = pickTexts((c) => rows.find((r) => r.category === c)!.coefficient);
  const savedFinals = pickTexts((c) => rows.find((r) => r.category === c)!.finalPrice);
  const coefficientsSeen = JSON.stringify(savedCoefficients);
  const finalsSeen = JSON.stringify(savedFinals);
  const [seenCoefficients, setSeenCoefficients] = useState(coefficientsSeen);
  const [seenFinals, setSeenFinals] = useState(finalsSeen);
  const [serverChanged, setServerChanged] = useState(false);
  if (seenCoefficients !== coefficientsSeen) {
    const previous = JSON.parse(seenCoefficients) as Texts;
    const merged = mergeClean(coefficients, previous, savedCoefficients, sameCoefficient);
    if (SALE_CATEGORIES.some((c) => !sameCoefficient(merged[c], savedCoefficients[c]))) setServerChanged(true);
    setSeenCoefficients(coefficientsSeen);
    setCoefficients(merged);
    setCoefficientErrors({});
  }
  if (seenFinals !== finalsSeen) {
    const previous = JSON.parse(seenFinals) as Texts;
    const merged = mergeClean(finals, previous, savedFinals, sameAmount);
    if (SALE_CATEGORIES.some((c) => !sameAmount(merged[c], savedFinals[c]))) setServerChanged(true);
    setSeenFinals(finalsSeen);
    setFinals(merged);
    setFinalErrors({});
  }

  const coefficientsAction = useFinanceAction();
  const computeAction = useFinanceAction();
  const finalsAction = useFinanceAction();
  const busy = coefficientsAction.busy || computeAction.busy || finalsAction.busy;

  // Varsayımlar yalnızca hesaplandıkları verilerle birlikte geçerlidir; veri değişince gizlenir.
  const stamp = recommendationStamp(overview);
  const assumptions = computed && computed.stamp === stamp ? computed.view : null;
  const note = assumptions ? recommendationNote(assumptions) : null;

  const finalsForm = finalPricesFromForm(finals);
  const hasFinals = finalsForm.ok ? Object.values(finalsForm.prices).some((price) => price !== null) : true;
  // Kayıtlı fiyat varsa alanlar boşaltılarak da kaydedilebilir (boş = fiyatı kaldır).
  const hasSavedFinals = SALE_CATEGORIES.some((c) => savedFinals[c] !== "");
  const hasAnyFinals = hasFinals || hasSavedFinals;
  const dirty = coefficientsDirty(coefficients, savedCoefficients);
  const finalsDirty = SALE_CATEGORIES.some((c) => !sameAmount(finals[c], savedFinals[c]));

  async function saveCoefficients() {
    const result = await coefficientsAction.run(
      () =>
        saveCoefficientsAction({
          eventId: event.id,
          coefficients: {
            standard: coefficientValue(coefficients.standard),
            premium: coefficientValue(coefficients.premium),
            vip: coefficientValue(coefficients.vip),
          },
        }),
      "Katsayılar kaydedildi",
    );
    if (result && !result.ok) {
      const server = firstFieldErrors(result.fieldErrors);
      const next: CategoryErrors = {};
      for (const c of SALE_CATEGORIES) next[c] = server[`coefficients.${c}`];
      setCoefficientErrors(next);
    } else {
      setCoefficientErrors({});
    }
    if (result?.ok) setServerChanged(false);
  }

  async function compute() {
    const result = await computeAction.run(() => computeRecommendationAction({ eventId: event.id }), "Tavsiye hesaplandı");
    if (result?.ok) onComputed({ view: result.data, stamp });
  }

  async function saveFinals() {
    const parsed = finalPricesFromForm(finals);
    if (!parsed.ok) {
      setFinalErrors(parsed.errors);
      finalsAction.setError(null);
      return;
    }
    const hasValues = Object.values(parsed.prices).some((price) => price !== null);
    if (!hasValues && !SALE_CATEGORIES.some((c) => savedFinals[c] !== "")) return;
    setFinalErrors({});
    const result = await finalsAction.run(
      () => saveFinalPricesAction({ eventId: event.id, prices: parsed.prices }),
      "Fiyatlar kaydedildi",
    );
    if (result && !result.ok) {
      const server = firstFieldErrors(result.fieldErrors);
      const next: CategoryErrors = {};
      for (const c of SALE_CATEGORIES) next[c] = server[`prices.${c}`];
      setFinalErrors(next);
    }
    if (result?.ok) setServerChanged(false);
  }

  return (
    <section role="region" aria-labelledby="finance-pricing-heading" aria-busy={busy} className="min-w-0 space-y-4">
      <SectionHeading
        id="finance-pricing-heading"
        title="Fiyatlandırma"
        icon={<SECTION_ICONS.pricing />}
        description="Tavsiye yalnızca öneridir; kesin fiyatı siz girersiniz."
      />
      {pricesLocked ? (
        <p className="rounded-lg border border-amber-500/30 bg-amber-500/10 p-3 text-sm text-amber-400">
          Tamamlanmış veya iptal edilmiş etkinliğin fiyatı değiştirilemez.
        </p>
      ) : null}

      <DataTable label="Kategori fiyatları" minWidth="44rem" stickyFirst>
        <DataTableHeader>
          <DataTableRow>
            <DataTableHead>Kategori</DataTableHead>
            <DataTableHead numeric>Satılabilir sandalye</DataTableHead>
            <DataTableHead>Katsayı</DataTableHead>
            <DataTableHead numeric>Tavsiye</DataTableHead>
            <DataTableHead>Kesin fiyat ({currency})</DataTableHead>
          </DataTableRow>
        </DataTableHeader>
        <DataTableBody>
          {rows.map((row) => {
            const coefficientError = coefficientErrors[row.category];
            const finalError = finalErrors[row.category];
            const finalHintId = `final-${row.category}-hint`;
            const finalDescribedBy = [finalError ? `final-${row.category}-error` : null, canEdit ? finalHintId : null]
              .filter(Boolean)
              .join(" ");
            return (
              <DataTableRow key={row.category}>
                <DataTableCell primary className="align-top">
                  {row.label}
                </DataTableCell>
                <DataTableCell numeric className="align-top">
                  {row.seats}
                </DataTableCell>
                <DataTableCell className="align-top">
                  <Input
                    aria-label={`${row.label} katsayı`}
                    className="h-9 w-28"
                    inputMode="decimal"
                    value={coefficients[row.category]}
                    readOnly={readOnly || busy}
                    disabled={pricesLocked}
                    onChange={(e) => {
                      setCoefficients((prev) => ({ ...prev, [row.category]: e.target.value }));
                      setCoefficientErrors((prev) => ({ ...prev, [row.category]: undefined }));
                    }}
                    aria-invalid={coefficientError ? true : undefined}
                    aria-describedby={coefficientError ? `coefficient-${row.category}-error` : undefined}
                  />
                  {coefficientError ? (
                    <p id={`coefficient-${row.category}-error`} className="mt-1 whitespace-normal text-sm text-destructive">
                      {coefficientError}
                    </p>
                  ) : null}
                </DataTableCell>
                <DataTableCell numeric className="align-top">
                  {row.recommended === null ? (
                    <>
                      <span aria-hidden="true">—</span>
                      <span className="sr-only">Hesaplanmadı</span>
                    </>
                  ) : (
                    withCurrency(row.recommended, currency)
                  )}
                </DataTableCell>
                <DataTableCell className="align-top">
                  <div className="flex flex-wrap items-center gap-2">
                    <Input
                      aria-label={`${row.label} kesin fiyat`}
                      className="h-9 w-36"
                      inputMode="decimal"
                      value={finals[row.category]}
                      readOnly={readOnly || busy}
                      disabled={pricesLocked}
                      onChange={(e) => {
                        setFinals((prev) => ({ ...prev, [row.category]: e.target.value }));
                        setFinalErrors((prev) => ({ ...prev, [row.category]: undefined }));
                      }}
                      aria-invalid={finalError ? true : undefined}
                      aria-describedby={finalDescribedBy || undefined}
                    />
                    {row.required ? (
                      <Badge variant="warning">
                        <STATUS_ICONS.warning aria-hidden />
                        Kesin fiyat gerekli
                      </Badge>
                    ) : null}
                  </div>
                  {finalError ? (
                    <p id={`final-${row.category}-error`} className="mt-1 whitespace-normal text-sm text-destructive">
                      {finalError}
                    </p>
                  ) : null}
                  {canEdit ? (
                    <p id={finalHintId} className="mt-1 whitespace-normal text-xs text-muted-foreground">
                      Boş bırakıp kaydederseniz bu kategorinin fiyatı kaldırılır.
                    </p>
                  ) : null}
                </DataTableCell>
              </DataTableRow>
            );
          })}
        </DataTableBody>
      </DataTable>

      {canEdit ? (
        <div className="space-y-3">
          <div className="flex flex-wrap gap-2">
            <ActionButton action="save" disabled={busy} onClick={saveCoefficients}>
              {coefficientsAction.busy ? "Kaydediliyor…" : "Katsayıları kaydet"}
            </ActionButton>
            <ActionButton action="refresh" disabled={busy} onClick={compute}>
              {computeAction.busy ? "Hesaplanıyor…" : "Tavsiye fiyatı hesapla"}
            </ActionButton>
            <ActionButton action="save" disabled={busy || !hasAnyFinals} onClick={saveFinals}>
              {finalsAction.busy ? "Kaydediliyor…" : "Fiyatları kaydet"}
            </ActionButton>
          </div>
          {dirty ? (
            <p className="text-sm text-muted-foreground">Kaydedilmemiş katsayılar tavsiye hesabına girmez.</p>
          ) : null}
          {!hasAnyFinals ? (
            <p className="text-sm text-muted-foreground">Fiyatları kaydetmek için en az bir kesin fiyat girin.</p>
          ) : null}
        </div>
      ) : null}

      {serverChanged && (dirty || finalsDirty) ? (
        <p role="status" className="text-sm text-amber-400">
          Sunucudaki değerler siz düzenlerken değişti; girdiğiniz değerler korundu.
        </p>
      ) : null}

      {[coefficientsAction, computeAction, finalsAction].map((action, index) =>
        action.error ? (
          <p key={index} role="alert" className="text-sm text-destructive">
            {action.error}
          </p>
        ) : null,
      )}

      {plan.recommendedAt ? (
        <p className="text-sm text-muted-foreground">Son hesaplama: {formatDate(plan.recommendedAt, "datetime")}</p>
      ) : null}

      {assumptions ? (
        <div className={cn(SURFACE, SURFACE_PADDING.sm, "space-y-2")}>
          <h3 className="text-sm font-semibold">Varsayımlar</h3>
          <ul className="space-y-1 text-sm">
            <li>
              Tahmini gider: {formatCurrency(assumptions.assumptions.estimatedExpense, currency)}
            </li>
            <li>
              Hedef kâr: {formatCurrency(assumptions.assumptions.targetProfit, currency)}
            </li>
            <li>
              Casino payı: {formatCurrency(assumptions.assumptions.casinoShare, currency)} (
              {CASINO_COST_MODE_LABELS[assumptions.assumptions.casinoCostMode]},{" "}
              {assumptions.assumptions.casinoCapacity} sandalye)
            </li>
            <li>
              Tahmini diğer gelir: {formatCurrency(assumptions.assumptions.estimatedOtherIncome, currency)}
            </li>
            <li>
              Dağıtılacak tutar: {formatCurrency(assumptions.assumptions.distributable, currency)}
            </li>
            <li>
              Katsayı 1 için birim: {formatCurrency(assumptions.base, currency)}
            </li>
            <li>Loca dahil: {assumptions.assumptions.locaOnline ? "Evet" : "Hayır"}</li>
          </ul>
          {note ? (
            <p role="status" className="rounded-md border border-amber-500/30 bg-amber-500/10 p-2 text-sm text-amber-400">
              {note}
            </p>
          ) : null}
        </div>
      ) : null}
    </section>
  );
}
