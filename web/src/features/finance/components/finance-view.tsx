"use client";

import { useState } from "react";
import { cn } from "@/lib/utils";
import type { FinanceOverview } from "../overview";
import { summaryCards } from "../view-model";
import { FinanceCharts } from "./finance-charts";
import { ItemsSection } from "./items-section";
import { PlanForm } from "./plan-form";
import { PricingSection, type ComputedRecommendation } from "./pricing-section";

/** Finans ekranı gövdesi: özet, kalemler, hedef/Casino payı ve fiyatlandırma. */
export function FinanceView({ overview }: { overview: FinanceOverview }) {
  const [computed, setComputed] = useState<ComputedRecommendation | null>(null);
  const cards = summaryCards(overview);
  // Sunucu verisi yenilenince form kayıtlı değerlerle yeniden kurulur; ancak kullanıcının kaydedilmemiş
  // (kirli) girdisi varsa remount yapılmaz, değer korunur ve form "sunucudaki değer değişti" uyarısı verir.
  const planKey = [overview.plan.targetProfit, overview.plan.casinoCostMode, overview.plan.casinoTransferPrice].join("|");
  const [planDirty, setPlanDirty] = useState(false);
  const [formKey, setFormKey] = useState(planKey);
  if (!planDirty && planKey !== formKey) setFormKey(planKey);

  return (
    <div className="min-w-0 space-y-6">
      <section
        role="region"
        aria-label="Özet"
        className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3"
      >
        {cards.map((card) => (
          <div key={card.key} className="rounded-xl border border-border bg-card p-4 text-card-foreground">
            <p className="text-sm text-muted-foreground">{card.label}</p>
            <p className={cn("mt-1 text-xl font-semibold tabular-nums", card.negative && "text-red-700 dark:text-red-300")}>
              {card.value}
            </p>
            {card.difference ? (
              <p className={cn("mt-1 text-xs", card.difference.warning ? "text-amber-600 dark:text-amber-400" : "text-emerald-700 dark:text-emerald-400")}>
                {card.difference.text}
              </p>
            ) : null}
          </div>
        ))}
      </section>
      <FinanceCharts overview={overview} />
      <ItemsSection overview={overview} />
      <PlanForm
        key={formKey}
        overview={overview}
        serverChanged={planKey !== formKey}
        onDirtyChange={setPlanDirty}
      />
      <PricingSection overview={overview} computed={computed} onComputed={setComputed} />
    </div>
  );
}
