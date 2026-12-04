import { requireMonitorActor } from "@/features/monitor/access";
import { FinanceView } from "@/features/monitor/components/finance-view";

export const metadata = { title: "Finans" };

/** Sayfa HTML'i finans verisi taşımaz: veri istemcide `/api/oms/events/<id>/snapshot` ile gelir. */
export default async function OmsFinancePage() {
  await requireMonitorActor();
  return <FinanceView />;
}
