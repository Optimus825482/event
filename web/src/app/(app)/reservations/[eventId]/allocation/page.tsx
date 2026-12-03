import type { Metadata } from "next";
import { db } from "@/db/client";
import { ForbiddenError } from "@/features/auth/errors";
import { can } from "@/features/auth/policy";
import { getEventOrThrow } from "@/features/events/service";
import { CasinoAllocation } from "@/features/seating/components/casino-allocation";
import { loadSeatingOverview, type SeatingOverview } from "@/features/seating/queries";
import { PageHeader } from "@/components/layout/page-header";
import { ENTITY_ICONS } from "@/components/ui/icons";
import { SURFACE, SURFACE_PADDING } from "@/components/ui/surface";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Masa tahsisi | EventFlow" };

export default async function CasinoAllocationPage({ params }: { params: Promise<{ eventId: string }> }) {
  const { eventId } = await params;
  const loaded = await loadSeatingOverview(eventId);
  const { actor } = loaded;
  if (!can(actor, "reservations", "view")) throw new ForbiddenError();
  const event = await getEventOrThrow(db, eventId);
  // Aktör istemciye geçirilmez: yalnızca genel bakış alanları.
  const overview: SeatingOverview = {
    eventName: loaded.eventName,
    stage: loaded.stage,
    settings: loaded.settings,
    tables: loaded.tables,
    plan: loaded.plan,
  };
  const closed = event.status === "completed" || event.status === "cancelled";
  const canEdit = can(actor, "reservations", "edit") && !closed;

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <PageHeader
        className="mb-0"
        back={{ href: `/reservations/${eventId}`, label: "Rezervasyonlar" }}
        icon={<ENTITY_ICONS.table className="text-purple-400" />}
        title="Masa tahsisi"
        description={
          <>
            {overview.eventName}
            <br />
            Rezervasyon yapacağınız masaları ayırın. Ayırdığınız masalar online satışa kapanır; rezerve etmediklerinizi
            serbest bırakabilirsiniz.
          </>
        }
      />
      {closed ? (
        <p className={cn(SURFACE, SURFACE_PADDING.sm, "text-sm")}>
          Tamamlanmış veya iptal edilmiş etkinlikte masa tahsisi değiştirilemez; yalnızca görüntüleyebilirsiniz.
        </p>
      ) : null}
      <CasinoAllocation eventId={eventId} initial={overview} canEdit={canEdit} />
    </div>
  );
}
