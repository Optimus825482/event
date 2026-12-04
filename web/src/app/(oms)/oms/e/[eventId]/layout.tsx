import { notFound } from "next/navigation";
import type { ReactNode } from "react";
import { MonitorEventProvider } from "@/features/monitor/components/monitor-event-provider";
import { OmsEventChrome } from "@/features/monitor/components/oms-event-chrome";
import { isUuid } from "@/lib/identifiers";

/** Etkinlik sekmelerinin ortak kabuğu. HTML veri taşımaz: anlık görüntü istemciden `/api/oms/...` ile gelir. */
export default async function OmsEventLayout({ children, params }: { children: ReactNode; params: Promise<{ eventId: string }> }) {
  const { eventId } = await params;
  if (!isUuid(eventId)) notFound();
  return (
    <MonitorEventProvider eventId={eventId}>
      <OmsEventChrome eventId={eventId}>{children}</OmsEventChrome>
    </MonitorEventProvider>
  );
}
