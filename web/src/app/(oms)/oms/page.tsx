import { OmsRail } from "@/features/monitor/components/oms-rail";
import { OmsShell } from "@/features/monitor/components/oms-shell";
import { OmsTopBar } from "@/features/monitor/components/oms-top-bar";
import { PANEL_NAME } from "@/features/monitor/constants";

/** Geçici açılış sayfası: etkinlik listesi bir sonraki görevde gelir. */
export default function OmsHomePage() {
  return (
    <OmsShell
      topBar={<OmsTopBar title={PANEL_NAME} subtitle="Etkinlikler" backHref={null} />}
      rail={<OmsRail eventId={null} active={null} />}
    >
      <section aria-labelledby="oms-events-heading" className="lg:col-span-12">
        <h2 id="oms-events-heading" className="text-lg font-semibold text-white">
          Etkinlikler
        </h2>
        <p role="status" className="mt-3 rounded-xl border border-white/10 bg-card px-4 py-6 text-sm text-muted-foreground">
          Etkinlikler yükleniyor
        </p>
      </section>
    </OmsShell>
  );
}
