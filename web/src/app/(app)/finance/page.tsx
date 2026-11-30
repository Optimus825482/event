import { ArrowRight, Coins, Wallet } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { EmptyState } from "@/components/layout/empty-state";
import { ModuleHero } from "@/components/layout/module-hero";
import { buttonVariants } from "@/components/ui/button";
import { db } from "@/db/client";
import { requirePolicyActor } from "@/features/auth/permissions";
import { EVENT_STATUS_LABELS } from "@/features/events/labels";
import { listFinanceHub } from "@/features/finance/hub";
import { formatMoney } from "@/features/ticketing/view-model";
import { APP_TIME_ZONE } from "@/lib/time-zone";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Finans | EventFlow" };

const dateFormat = new Intl.DateTimeFormat("tr-TR", {
  day: "numeric",
  month: "short",
  year: "numeric",
  timeZone: APP_TIME_ZONE,
});

/** Entertainment > Finans: etkinlik seçip gider/gelir parametrelerini girmek için giriş noktası. */
export default async function FinanceHubPage() {
  const actor = await requirePolicyActor();
  const rows = await listFinanceHub(db, actor);

  return (
    <div className="mx-auto w-full max-w-6xl space-y-6">
      <ModuleHero
        title="FİNANS"
        accent="emerald"
        icon={<Wallet aria-hidden="true" className="size-6" />}
        action={
          <span className="inline-flex items-center gap-2 rounded-lg border border-slate-700 bg-slate-900/60 px-3 py-2 text-xs text-slate-400">
            <Coins aria-hidden className="size-4 text-emerald-300" />
            {rows.length} etkinlik
          </span>
        }
      />

      {rows.length === 0 ? (
        <EmptyState
          icon={<Wallet aria-hidden />}
          title="Etkinlik yok"
          description="Finansal parametreleri girmek için önce bir etkinlik oluşturun."
        />
      ) : (
        <section aria-labelledby="finance-events-heading" className="space-y-3">
          <h2 id="finance-events-heading" className="text-sm font-semibold tracking-wide text-slate-200 uppercase">
            Etkinlik finansmanı
          </h2>
          <ul className="space-y-2">
            {rows.map((row) => (
              <li
                key={row.eventId}
                className="flex min-w-0 flex-wrap items-center gap-4 rounded-xl border border-slate-700/70 bg-slate-900/60 px-4 py-3.5 transition-colors duration-200 ease-out-quint hover:border-emerald-400/40"
              >
                <div className="min-w-0 flex-1">
                  <h3 className="truncate text-sm font-semibold text-white">{row.name}</h3>
                  <p className="mt-0.5 truncate text-xs text-slate-400">
                    {dateFormat.format(new Date(row.startsAt))} · {EVENT_STATUS_LABELS[row.status]} · {row.itemCount} kalem
                  </p>
                </div>

                <dl className="flex min-w-0 flex-wrap items-center gap-x-5 gap-y-1 text-xs">
                  <div>
                    <dt className="text-slate-500">Tahmini gider</dt>
                    <dd className="font-medium text-slate-200 tabular-nums">{formatMoney(row.estimatedExpense, row.currency)}</dd>
                  </div>
                  <div>
                    <dt className="text-slate-500">Gerçekleşen gider</dt>
                    <dd className="font-medium text-red-300 tabular-nums">{formatMoney(row.actualExpense, row.currency)}</dd>
                  </div>
                  <div>
                    <dt className="text-slate-500">Diğer gelir</dt>
                    <dd className="font-medium text-emerald-300 tabular-nums">{formatMoney(row.actualIncome, row.currency)}</dd>
                  </div>
                </dl>

                <Link
                  href={`/events/${row.eventId}/finance`}
                  className={cn(buttonVariants({ size: "sm" }), "shrink-0 gap-1.5")}
                  aria-label={`${row.name} finans sayfası`}
                >
                  Finansı aç
                  <ArrowRight aria-hidden className="size-3.5" />
                </Link>
              </li>
            ))}
          </ul>
          <p className="text-xs text-slate-500">
            Gider/gelir kalemleri, hedef kâr ve bilet fiyatları etkinliğin Finans sayfasında girilir.
          </p>
        </section>
      )}
    </div>
  );
}
