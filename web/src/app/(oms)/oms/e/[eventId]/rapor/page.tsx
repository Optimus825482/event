import { requireMonitorActor } from "@/features/monitor/access";
import { ReportView } from "@/features/monitor/components/report-view";

export const metadata = { title: "Rapor" };

/** Sayfa HTML'i rapor verisi taşımaz: veri istemcide `/api/oms/events/<id>/report` ile gelir. */
export default async function OmsReportPage({ params }: { params: Promise<{ eventId: string }> }) {
  await requireMonitorActor();
  const { eventId } = await params;
  return <ReportView eventId={eventId} />;
}
