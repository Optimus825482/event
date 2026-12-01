import { BarChart3, Ticket } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { SalesSiteList } from "@/features/sales-site/components/sales-site-list";
import { loadSalesSiteOverview } from "@/features/sales-site/loaders";
import { PageHeader } from "@/components/layout/page-header";

export const metadata: Metadata = { title: "Satış Sitesi | EventFlow" };

export default async function SalesSitePage() {
  const overview = await loadSalesSiteOverview();

  return (
    <div className="mx-auto w-full max-w-[1600px] space-y-6">
      <PageHeader
        className="mb-0"
        icon={<Ticket className="text-purple-400" />}
        title="Satış Sitesi"
        description="Sitede yayınlanan etkinlikler, içerikleri ve satış durumu"
        actions={
          <>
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
          </>
        }
      />

      <SalesSiteList overview={overview} />
    </div>
  );
}
