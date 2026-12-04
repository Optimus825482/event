import { EventListView } from "@/features/monitor/components/event-list-view";
import { OmsSectionBar } from "@/features/monitor/components/oms-section-bar";
import { OmsShell } from "@/features/monitor/components/oms-shell";
import { OmsTopBar } from "@/features/monitor/components/oms-top-bar";
import { PANEL_NAME } from "@/features/monitor/constants";

export default function OmsHomePage() {
  return (
    <OmsShell
      topBar={<OmsTopBar title={PANEL_NAME} subtitle="Etkinlikler" backHref={null} />}
      tabBar={<OmsSectionBar active="events" />}
    >
      <EventListView />
    </OmsShell>
  );
}
