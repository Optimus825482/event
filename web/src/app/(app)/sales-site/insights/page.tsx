import { BarChart3 } from "lucide-react";
import type { Metadata } from "next";
import type { ReactNode } from "react";
import { db } from "@/db/client";
import type { PolicyActor } from "@/features/auth/policy";
import { requirePolicyActor } from "@/features/auth/permissions";
import { DaysOutPanel, EventFunnel } from "@/features/site-analytics/components/funnel-view";
import { InsightsTabs, OverviewTab, PeriodLinks } from "@/features/site-analytics/components/insights-view";
import { PageTable, ZoneHeatmap, ZoneTable } from "@/features/site-analytics/components/pages-view";
import { SalonTab } from "@/features/site-analytics/components/salon-view";
import { TrafficTab } from "@/features/site-analytics/components/traffic-view";
import { getDaysOutCurve, getEventFunnels, listReportEvents } from "@/features/site-analytics/funnel";
import { getSiteOverview } from "@/features/site-analytics/overview";
import { getPageReport, getZoneHeatmap, getZoneReport } from "@/features/site-analytics/pages";
import { readSiteReport } from "@/features/site-analytics/report-core";
import { getTableHeatReport } from "@/features/site-analytics/tables";
import { getTrafficQuality } from "@/features/site-analytics/traffic";
import { parseInsightsState, type InsightsState } from "@/features/site-analytics/view-params";
import { PageHeader } from "@/components/layout/page-header";

export const metadata: Metadata = { title: "Ziyaretçi ve İlgi | EventFlow" };

/** Yalnız etkin sekmenin verisi okunur; her sekme tek anlık görüntüden (repeatable read, salt okunur) beslenir. */
function renderTab(actor: PolicyActor, state: InsightsState): Promise<ReactNode> {
  const { days } = state;
  return readSiteReport(db, async (tx) => {
    switch (state.tab) {
      case "genel":
        return <OverviewTab overview={await getSiteOverview(tx, actor, { days })} state={state} />;
      case "huni": {
        const funnels = await getEventFunnels(tx, actor, { days });
        const options = await listReportEvents(tx, actor);
        const curve = state.eventId ? await getDaysOutCurve(tx, actor, { eventId: state.eventId }) : null;
        const compare =
          curve && state.compareId && state.compareId !== curve.eventId
            ? await getDaysOutCurve(tx, actor, { eventId: state.compareId })
            : null;
        return (
          <div className="space-y-6">
            <EventFunnel events={funnels} />
            <DaysOutPanel state={state} options={options} curve={curve} compare={compare} />
          </div>
        );
      }
      case "salon": {
        const options = await listReportEvents(tx, actor);
        const report = state.eventId ? await getTableHeatReport(tx, actor, { eventId: state.eventId, days }) : null;
        return <SalonTab state={state} options={options} report={report} />;
      }
      case "sayfalar": {
        const pages = await getPageReport(tx, actor, { days });
        const { path, zone } = state;
        const zones = path ? await getZoneReport(tx, actor, { days, path }) : null;
        const grid = path && zone ? await getZoneHeatmap(tx, actor, { days, path, zone, device: state.device }) : null;
        return (
          <div className="space-y-6">
            <PageTable pages={pages} state={state} />
            {zones && <ZoneTable report={zones} state={state} />}
            {grid && <ZoneHeatmap grid={grid} state={state} />}
          </div>
        );
      }
      case "trafik":
        return <TrafficTab traffic={await getTrafficQuality(tx, actor, { days })} />;
    }
  });
}

export default async function SalesSiteInsightsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const [actor, query] = await Promise.all([requirePolicyActor(), searchParams]);
  const state = parseInsightsState(query);
  const content = await renderTab(actor, state);

  return (
    <div className="mx-auto w-full max-w-[1600px] space-y-6">
      <PageHeader
        className="mb-0"
        back={{ href: "/sales-site", label: "Satış Sitesi" }}
        icon={<BarChart3 className="text-blue-400" />}
        title="Ziyaretçi ve İlgi"
        description="Satış sitesine gelenler, baktıkları etkinlikler ve satışa dönüşüm"
        actions={<PeriodLinks state={state} />}
      />

      <InsightsTabs state={state} />
      {content}

      <p className="text-xs text-slate-500">
        IP ve kişisel veri saklanmaz; ziyaretçiler anonim bir kimlikle sayılır. Sayılar yalnız insan sayılan kayıtları içerir.
      </p>
    </div>
  );
}
