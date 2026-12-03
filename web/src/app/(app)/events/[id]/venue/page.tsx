import type { Metadata } from "next";
import { requirePolicyActor } from "@/features/auth/permissions";
import { fnbEventBackLink } from "@/features/events/fnb-list";
import { EVENT_STATUS_LABELS } from "@/features/events/labels";
import { PlanningStagePanel } from "@/features/planning/components/stage-panel";
import { loadPlanningPanel } from "@/features/planning/queries";
import { VenueEditor } from "@/features/venue/components/venue-editor";
import { loadVenueEditor } from "@/features/venue/queries";
import { PageHeader } from "@/components/layout/page-header";
import { Badge } from "@/components/ui/badge";
import { ENTITY_ICONS } from "@/components/ui/icons";
import { SURFACE, SURFACE_PADDING } from "@/components/ui/surface";
import { cn } from "@/lib/utils";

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
      <PageHeader
        className="mb-0"
        back={{ href: back.href, label: back.label }}
        icon={<ENTITY_ICONS.venue className="text-blue-400" />}
        title="Masa yerleşimi"
        description={back.label === layout.event.name ? undefined : layout.event.name}
        badge={
          <Badge variant="outline">{EVENT_STATUS_LABELS[layout.event.status]}</Badge>
        }
      />
      {planning ? <PlanningStagePanel state={planning} compact /> : null}
      {!layout.editable ? (
        <p className={cn(SURFACE, SURFACE_PADDING.sm, "text-sm text-muted-foreground")}>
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
