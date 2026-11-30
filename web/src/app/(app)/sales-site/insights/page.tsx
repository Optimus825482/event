import { ArrowLeft, BarChart3, CreditCard, Eye, MousePointerClick, ShoppingBag, Users } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { SummaryTile } from "@/components/layout/summary-tile";
import { db } from "@/db/client";
import { requirePolicyActor } from "@/features/auth/permissions";
import {
  DailyTrend,
  DeviceShare,
  EventFunnel,
  PeriodLinks,
  periodLabel,
  ReferrerShare,
} from "@/features/site-analytics/components/insights-view";
import { getSiteInsights, INSIGHT_PERIODS, type InsightDays } from "@/features/site-analytics/queries";

export const metadata: Metadata = { title: "Ziyaretçi ve İlgi | EventFlow" };

const DEFAULT_DAYS: InsightDays = 7;
const numberFormat = new Intl.NumberFormat("tr-TR");

function parseDays(raw: string | string[] | undefined): InsightDays {
  const value = Number(Array.isArray(raw) ? raw[0] : raw);
  return INSIGHT_PERIODS.find((days) => days === value) ?? DEFAULT_DAYS;
}

export default async function SalesSiteInsightsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const [actor, query] = await Promise.all([requirePolicyActor(), searchParams]);
  const days = parseDays(query.gun);
  const insights = await getSiteInsights(db, actor, { days });
  const { totals } = insights;
  const period = periodLabel(days);

  return (
    <div className="mx-auto w-full max-w-[1600px] space-y-6">
      <div>
        <Link
          href="/sales-site"
          className="mb-3 inline-flex min-h-11 items-center gap-1 rounded-sm text-sm text-muted-foreground transition-colors duration-200 ease-out-quint hover:text-foreground hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-500"
        >
          <ArrowLeft aria-hidden="true" className="size-4" />
          Satış Sitesi
        </Link>
        <section aria-labelledby="insights-heading" className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex min-w-0 items-center gap-3">
            <div className="flex size-11 shrink-0 items-center justify-center rounded-xl border border-blue-500/25 bg-blue-500/15 text-blue-300">
              <BarChart3 aria-hidden="true" className="size-5" />
            </div>
            <div className="min-w-0">
              <h1 id="insights-heading" className="text-lg font-semibold text-foreground">
                Ziyaretçi ve İlgi
              </h1>
              <p className="text-sm text-muted-foreground">Satış sitesine gelenler, baktıkları etkinlikler ve satışa dönüşüm</p>
            </div>
          </div>
          <PeriodLinks active={days} />
        </section>
      </div>

      <section aria-label={`${period} özeti`} className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-6">
        <SummaryTile
          label="Ziyaretçi"
          value={numberFormat.format(totals.visitors)}
          hint={`${numberFormat.format(totals.sessions)} oturum`}
          tone="blue"
          icon={<Users aria-hidden="true" className="size-5" />}
        />
        <SummaryTile
          label="Görüntüleme"
          value={numberFormat.format(totals.pageViews)}
          hint="Tüm sayfalar"
          tone="cyan"
          icon={<Eye aria-hidden="true" className="size-5" />}
        />
        <SummaryTile
          label="Etkinlik görüntüleme"
          value={numberFormat.format(totals.eventViews)}
          hint={`${numberFormat.format(totals.planOpens)} plan açıldı`}
          tone="purple"
          icon={<BarChart3 aria-hidden="true" className="size-5" />}
        />
        <SummaryTile
          label="Koltuk seçimi"
          value={numberFormat.format(totals.seatSelects)}
          hint="Planda yapılan seçimler"
          tone="amber"
          icon={<MousePointerClick aria-hidden="true" className="size-5" />}
        />
        <SummaryTile
          label="Ödemeye başlayan"
          value={numberFormat.format(totals.checkoutStarts)}
          hint="Ödeme adımına geçiş"
          tone="amber"
          icon={<CreditCard aria-hidden="true" className="size-5" />}
        />
        <SummaryTile
          label="Satış"
          value={numberFormat.format(totals.paidOrders)}
          hint="Ödenen sipariş"
          tone="emerald"
          icon={<ShoppingBag aria-hidden="true" className="size-5" />}
        />
      </section>

      <DailyTrend daily={insights.daily} />
      <EventFunnel events={insights.events} />

      <div className="grid gap-6 lg:grid-cols-2">
        <DeviceShare devices={insights.devices} />
        <ReferrerShare referrers={insights.referrers} />
      </div>

      <p className="text-xs text-slate-500">IP ve kişisel veri saklanmaz; ziyaretçiler anonim bir kimlikle sayılır.</p>
    </div>
  );
}
