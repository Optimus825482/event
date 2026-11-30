import type { Metadata } from "next";
import Link from "next/link";
import { requirePolicyActor } from "@/features/auth/permissions";
import { fnbEventBackLink } from "@/features/events/fnb-list";
import { EVENT_STATUS_LABELS } from "@/features/events/labels";
import { PlanningStagePanel } from "@/features/planning/components/stage-panel";
import { loadPlanningPanel } from "@/features/planning/queries";
import { VenueEditor } from "@/features/venue/components/venue-editor";
import { loadVenueEditor } from "@/features/venue/queries";

export const metadata: Metadata = { title: "Masa yerleşimi | EventFlow" };

export default async function EventVenuePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const [actor, data, planning] = await Promise.all([
    requirePolicyActor(),
    loadVenueEditor(id),
    loadPlanningPanel(id),
  ]);
  const { layout } = data;
  const back = fnbEventBackLink(actor, layout.event);

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div className="min-w-0 space-y-1">
          <p className="flex min-w-0 flex-wrap items-center gap-x-2 text-sm text-muted-foreground">
            <Link href={back.href} className="rounded-sm hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan-400">
              {back.label}
            </Link>
            {back.label === layout.event.name ? null : (
              <>
                <span aria-hidden>/</span>
                {back.eventHref ? (
                  <Link href={back.eventHref} className="min-w-0 truncate rounded-sm hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan-400">
                    {layout.event.name}
                  </Link>
                ) : (
                  <span className="min-w-0 truncate">{layout.event.name}</span>
                )}
              </>
            )}
          </p>
          <h1 className="text-2xl font-semibold">Masa yerleşimi</h1>
        </div>
        <span className="rounded-full border border-border px-3 py-1 text-sm">
          {EVENT_STATUS_LABELS[layout.event.status]}
        </span>
      </div>
      {planning ? <PlanningStagePanel state={planning} compact /> : null}
      {!layout.editable ? (
        <p className="rounded-md border border-border p-3 text-sm text-muted-foreground">
          Tamamlanmış veya iptal edilmiş etkinliğin yerleşimi değiştirilemez; yalnızca görüntüleyebilirsiniz.
        </p>
      ) : null}
      <VenueEditor
        eventId={layout.event.id}
        userId={data.userId}
        tableGroups={data.tableGroups}
        viewSettings={data.viewSettings}
        initial={{
          tables: layout.tables.map((t) => ({
            id: t.id,
            label: t.label,
            capacity: t.capacity,
            tableTypeId: t.tableTypeId,
            x: t.x,
            y: t.y,
            rotation: t.rotation,
            isLoca: t.isLoca,
            isVip: t.isVip,
            isPinned: t.isPinned,
            size: t.size,
            floor: t.floor,
            sortNumber: t.sortNumber,
          })),
          decor: layout.decor,
          lockedTableIds: layout.lockedTableIds,
        }}
        tableTypes={data.tableTypes}
        templates={data.templates}
        lock={{ locked: layout.layoutLocked, readOnly: layout.layoutReadOnly, frozenTableIds: layout.frozenTableIds }}
        canEdit={data.canEdit}
        canSaveTemplate={data.canSaveTemplate}
      />
    </div>
  );
}
