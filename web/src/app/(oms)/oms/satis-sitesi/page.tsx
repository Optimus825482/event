import type { Metadata } from "next";
import { OmsSectionBar } from "@/features/monitor/components/oms-section-bar";
import { OmsShell } from "@/features/monitor/components/oms-shell";
import { OmsTopBar } from "@/features/monitor/components/oms-top-bar";
import { SiteOverviewView } from "@/features/monitor/components/site-overview-view";
import { PANEL_NAME } from "@/features/monitor/constants";

export const metadata: Metadata = { title: "Satış Sitesi" };

/** Site geneli satış sitesi bölümü. HTML finansal veri taşımaz: rakamlar istemcide `/api/oms/sales-site*`'ten gelir. */
export default function OmsSalesSitePage() {
  return (
    <OmsShell
      topBar={<OmsTopBar title={PANEL_NAME} subtitle="Satış Sitesi" backHref={null} />}
      tabBar={<OmsSectionBar active="site" />}
    >
      <SiteOverviewView />
    </OmsShell>
  );
}
