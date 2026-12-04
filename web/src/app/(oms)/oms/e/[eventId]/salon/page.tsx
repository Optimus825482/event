import { requireMonitorActor } from "@/features/monitor/access";
import { SalonView } from "@/features/monitor/components/salon-view";

export const metadata = { title: "Salon" };

/** Sayfa HTML'i doluluk verisi taşımaz: veri istemcide `/api/oms/events/<id>/snapshot` ile gelir. */
export default async function OmsSalonPage() {
  await requireMonitorActor();
  return <SalonView />;
}
