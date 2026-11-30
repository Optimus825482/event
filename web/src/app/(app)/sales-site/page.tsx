import { BarChart3, Ticket } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { SalesSiteList } from "@/features/sales-site/components/sales-site-list";
import { loadSalesSiteOverview } from "@/features/sales-site/loaders";

export const metadata: Metadata = { title: "Satış Sitesi | EventFlow" };

export default async function SalesSitePage() {
  const overview = await loadSalesSiteOverview();

  return (
    <div className="mx-auto w-full max-w-[1600px] space-y-6">
      <section role="region" aria-labelledby="sales-site-heading" className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3">
          <div className="flex size-11 shrink-0 items-center justify-center rounded-xl border border-purple-500/25 bg-purple-500/15 text-purple-300">
            <Ticket aria-hidden className="size-5" />
          </div>
          <div className="min-w-0">
            <h1 id="sales-site-heading" className="text-lg font-semibold text-foreground">
              Satış Sitesi
            </h1>
            <p className="text-sm text-muted-foreground">Sitede yayınlanan etkinlikler, içerikleri ve satış durumu</p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Link
            href="/sales-site/insights"
            className="inline-flex min-h-9 items-center gap-1.5 rounded-md border border-blue-500/30 bg-blue-500/10 px-3 text-sm font-medium text-blue-200 transition-colors duration-200 ease-out-quint hover:border-blue-400/50 hover:bg-blue-500/20 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-500 max-sm:min-h-11"
          >
            <BarChart3 aria-hidden className="size-4" />
            Ziyaretçi ve İlgi
          </Link>
          <span className="rounded-full border border-border bg-card px-3 py-1 text-xs text-muted-foreground tabular-nums">
            {overview.rows.length} etkinlik
          </span>
        </div>
      </section>

      <SalesSiteList overview={overview} />
    </div>
  );
}
