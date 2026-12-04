import { requireMonitorActor } from "@/features/monitor/access";
import { SalesSiteView } from "@/features/monitor/components/sales-site-view";

export const metadata = { title: "Satış" };

/** Sayfa HTML'i satış verisi taşımaz: veri istemcide `/api/oms/events/<id>/sales-site` ile gelir. */
export default async function OmsSalesSitePage({ params }: { params: Promise<{ eventId: string }> }) {
  await requireMonitorActor();
  const { eventId } = await params;
  return <SalesSiteView eventId={eventId} />;
}
