import { requireMonitorActor } from "@/features/monitor/access";
import { StagesView } from "@/features/monitor/components/stages-view";

export const metadata = { title: "Aşamalar" };

/** Sayfa HTML'i aşama verisi taşımaz: veri istemcide `/api/oms/events/<id>/snapshot` ile gelir. */
export default async function OmsStagesPage() {
  await requireMonitorActor();
  return <StagesView />;
}
