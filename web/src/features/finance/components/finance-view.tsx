"use client";

import { useCallback, useState } from "react";
import { SECTION_ICONS } from "@/components/ui/icons";
import { SURFACE, SURFACE_PADDING } from "@/components/ui/surface";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { cn } from "@/lib/utils";
import type { FinanceOverview } from "../overview";
import { DEFAULT_FINANCE_TAB, FINANCE_TAB_PARAM, parseFinanceTab, type FinanceTab } from "../tabs";
import { summaryCards } from "../view-model";
import { FinanceCharts } from "./finance-charts";
import { CasinoAndPayables, FinanceKpis, ProfitLossStatement } from "./finance-statement";
import { ItemsSection } from "./items-section";
import { PlanForm } from "./plan-form";
import { PricingSection, type ComputedRecommendation } from "./pricing-section";

/**
 * Finans ekranı gövdesi, üç sekme: Grafikler (özet, göstergeler, grafikler), Fiyatlandırma (hedef/Casino payı ve
 * fiyatlar) ve Gelir – Gider (tablo, kalemler, Casino/ödemeler). Sekmeler `forceMount` ile hep bağlı kalır, etkin
 * olmayanlar gizlenir: sekme değişince `computed`, `planDirty` ve formlardaki kaydedilmemiş girdi kaybolmaz.
 */
export function FinanceView({
  overview,
  initialTab = DEFAULT_FINANCE_TAB,
}: {
  overview: FinanceOverview;
  initialTab?: FinanceTab;
}) {
  const [tab, setTab] = useState<FinanceTab>(initialTab);
  const [prevInitialTab, setPrevInitialTab] = useState<FinanceTab>(initialTab);
  // URL'deki sekme değişince (bileşen yeniden bağlanmadan) state'i prop'a eşitle.
  if (initialTab !== prevInitialTab) {
    setPrevInitialTab(initialTab);
    setTab(initialTab);
  }
  // Gezinme/sunucu yeniden çizimi olmadan adres çubuğunu günceller; kaydırma konumu değişmez.
  const changeTab = useCallback((next: string) => {
    const value = parseFinanceTab(next);
    setTab(value);
    try {
      const url = new URL(window.location.href);
      if (value === DEFAULT_FINANCE_TAB) url.searchParams.delete(FINANCE_TAB_PARAM);
      else url.searchParams.set(FINANCE_TAB_PARAM, value);
      window.history.replaceState(window.history.state, "", url);
    } catch {
      // Adres güncellenemese de sekme çalışır.
    }
  }, []);

  const [computed, setComputed] = useState<ComputedRecommendation | null>(null);
  const cards = summaryCards(overview);
  // Sunucu verisi yenilenince form kayıtlı değerlerle yeniden kurulur; ancak kullanıcının kaydedilmemiş
  // (kirli) girdisi varsa remount yapılmaz, değer korunur ve form "sunucudaki değer değişti" uyarısı verir.
  const planKey = [overview.plan.targetProfit, overview.plan.casinoCostMode, overview.plan.casinoTransferPrice].join("|");
  const [planDirty, setPlanDirty] = useState(false);
  const [formKey, setFormKey] = useState(planKey);
  if (!planDirty && planKey !== formKey) setFormKey(planKey);

  // Plandan otomatik oluşan Casino payı kalemi listede gösterilmez: tutar gelir tablosunda
  // "Casino iç transferi" satırında yer alır.
  const items = overview.items.filter((item) => !item.auto);

  // `forceMount` yalnızca bağlı tutar; Radix bu durumda `hidden` eklemez, bu yüzden etkin olmayanı biz gizleriz.
  const mount = (value: FinanceTab) => ({
    forceMount: true as const,
    hidden: tab !== value,
    className: "min-w-0 space-y-6 data-[state=inactive]:hidden",
  });

  return (
    <Tabs value={tab} onValueChange={changeTab} className="min-w-0 gap-6">
      <TabsList aria-label="Finans bölümleri" className="h-auto max-w-full justify-start overflow-x-auto">
        <TabsTrigger value="grafikler" className="min-h-11 flex-none px-4">
          <SECTION_ICONS.charts aria-hidden />
          Grafikler
        </TabsTrigger>
        <TabsTrigger value="fiyatlandirma" className="min-h-11 flex-none px-4">
          <SECTION_ICONS.pricing aria-hidden />
          Fiyatlandırma
          {planDirty && tab !== "fiyatlandirma" ? (
            <>
              <span aria-hidden className="size-2 shrink-0 rounded-full bg-amber-500" />
              <span className="sr-only">kaydedilmedi</span>
            </>
          ) : null}
        </TabsTrigger>
        <TabsTrigger value="gelir-gider" className="min-h-11 flex-none px-4">
          <SECTION_ICONS.incomeExpense aria-hidden />
          Gelir – Gider
        </TabsTrigger>
      </TabsList>

      <TabsContent value="grafikler" {...mount("grafikler")}>
        <section role="region" aria-label="Özet" className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {cards.map((card) => (
            <div key={card.key} className={cn(SURFACE, SURFACE_PADDING.md, "min-w-0")}>
              <p className="text-sm text-muted-foreground">{card.label}</p>
              <p
                className={cn(
                  "mt-1 text-xl font-semibold break-words tabular-nums",
                  card.negative && "text-red-400",
                )}
              >
                {card.value}
              </p>
              {card.hint ? <p className="mt-1 text-xs break-words text-muted-foreground tabular-nums">{card.hint}</p> : null}
              {card.difference ? (
                <p
                  className={cn(
                    "mt-1 text-xs",
                    card.difference.warning ? "text-amber-300" : "text-emerald-400",
                  )}
                >
                  {card.difference.text}
                </p>
              ) : null}
            </div>
          ))}
        </section>
        <FinanceKpis overview={overview} />
        <FinanceCharts overview={overview} />
      </TabsContent>

      <TabsContent value="fiyatlandirma" {...mount("fiyatlandirma")}>
        <PlanForm key={formKey} overview={overview} serverChanged={planKey !== formKey} onDirtyChange={setPlanDirty} />
        <PricingSection overview={overview} computed={computed} onComputed={setComputed} />
      </TabsContent>

      <TabsContent value="gelir-gider" {...mount("gelir-gider")}>
        <ProfitLossStatement overview={overview} />
        <ItemsSection
          eventId={overview.event.id}
          currency={overview.currency}
          items={items}
          expectedPeople={overview.headcount.expected}
          today={overview.today}
          permissions={overview.permissions}
          {...(overview.metrics.fnbSourced.count > 0
            ? { footnote: "\"F&B girdi\" etiketli kalemler Food & Beverage panelinden girilir ve buraya kendiliğinden yansır." }
            : {})}
        />
        <CasinoAndPayables overview={overview} />
      </TabsContent>
    </Tabs>
  );
}
