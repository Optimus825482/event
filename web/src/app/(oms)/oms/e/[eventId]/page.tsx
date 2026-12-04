import { requireMonitorActor } from "@/features/monitor/access";
import { SummaryView } from "@/features/monitor/components/summary-view";

export default async function OmsEventSummaryPage() {
  await requireMonitorActor();
  return <SummaryView />;
}
