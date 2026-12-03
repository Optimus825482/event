import type { Metadata } from "next";
import { SalesSiteList } from "@/features/sales-site/components/sales-site-list";
import { loadSalesSiteOverview } from "@/features/sales-site/loaders";
import { ActionButton } from "@/components/ui/actions";
import { Badge } from "@/components/ui/badge";
import { ENTITY_ICONS } from "@/components/ui/icons";
import { PageHeader } from "@/components/layout/page-header";

export const metadata: Metadata = { title: "Satış Sitesi | EventFlow" };

export default async function SalesSitePage() {
  const overview = await loadSalesSiteOverview();

  return (
    <div className="mx-auto w-full max-w-[1600px] space-y-6">
      <PageHeader
        className="mb-0"
        icon={<ENTITY_ICONS.salesSite className="text-purple-400" />}
        title="Satış Sitesi"
        description="Sitede yayınlanan etkinlikler, içerikleri ve satış durumu"
        actions={
          <>
            <ActionButton action="open" href="/sales-site/insights">
              Ziyaretçi ve İlgi
            </ActionButton>
            <Badge variant="secondary" className="tabular-nums">
              {overview.rows.length} etkinlik
            </Badge>
          </>
        }
      />

      <SalesSiteList overview={overview} />
    </div>
  );
}
