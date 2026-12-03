import { ActionButton } from "@/components/ui/actions";
import { canCancelEvents } from "@/features/events/cancellation";
import { Palette } from "lucide-react";
import type { Metadata } from "next";
import { PageHeader } from "@/components/layout/page-header";
import { Badge } from "@/components/ui/badge";
import { ENTITY_ICONS } from "@/components/ui/icons";
import { SURFACE, SURFACE_PADDING } from "@/components/ui/surface";
import { PageContainer } from "@/components/ui/PageContainer";
import { can } from "@/features/auth/policy";
import { requirePolicyActor } from "@/features/auth/permissions";
import { eventTypeBadge } from "@/features/events/board";
import { ArtistLine, CountdownBanner, EventSummaryCards } from "@/features/events/components/event-detail-parts";
import { DemoEventBadge } from "@/features/events/components/demo-event-badge";
import { EventActions } from "@/features/events/components/event-actions";
import { EventEditDialog } from "@/features/events/components/event-edit-dialog";
import { EventSectionNav } from "@/features/events/components/event-section-nav";
import { EVENT_STATUS_LABELS } from "@/features/events/labels";
import { loadEventDetail } from "@/features/events/queries";
import { visibleEventSections } from "@/features/events/sections";
import { canOpenVenueEditor } from "@/features/venue/access";
import { PlanningStagePanel } from "@/features/planning/components/stage-panel";
import { loadPlanningPanel } from "@/features/planning/queries";
import { APP_TIME_ZONE } from "@/lib/time-zone";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Etkinlik | EventFlow" };

const dateFormat = new Intl.DateTimeFormat("tr-TR", {
  dateStyle: "long",
  timeStyle: "short",
  timeZone: APP_TIME_ZONE,
});

const statCard = cn(SURFACE, SURFACE_PADDING.md);

export default async function EventDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const [actor, { event }, planning] = await Promise.all([
    requirePolicyActor(),
    loadEventDetail(id),
    loadPlanningPanel(id),
  ]);
  const now = new Date();
  const canEdit = can(actor, "events", "edit");
  const closed = event.status === "completed" || event.status === "cancelled";
  const editable = canEdit && !closed;
  // Satış aşaması (açık veya kapanmış) geri dönüşü olmayan durum hedeflerini kapatır.
  const saleOpened = planning?.stage === "on_sale" || planning?.stage === "sales_closed";
  const type = eventTypeBadge(event.eventType);

  return (
    <PageContainer>
      <div className="space-y-8">
        <div className="space-y-2">
          <PageHeader
            className="mb-0"
            back={{ href: "/events", label: "Etkinlikler" }}
            icon={<ENTITY_ICONS.event className="text-blue-400" />}
            title={event.name}
            badge={
              <>
                {event.isDemo ? <DemoEventBadge /> : null}
                {event.eventType ? (
                  <span className={`rounded-full border px-3 py-1 text-sm ${type.color}`}>{type.label}</span>
                ) : null}
                <Badge variant="outline">{EVENT_STATUS_LABELS[event.status]}</Badge>
              </>
            }
            description={`${dateFormat.format(event.startsAt)}${event.endsAt ? ` – ${dateFormat.format(event.endsAt)}` : ""}`}
            actions={
              <>
                <EventActions
                  id={event.id}
                  status={event.status}
                  canEdit={canEdit}
                  canDelete={can(actor, "events", "delete")}
                  deletable={event.status === "draft" && event.reservationCount === 0}
                  saleOpened={saleOpened}
                  canCancel={canCancelEvents(actor)}
                />
                {editable ? (
                  <EventEditDialog
                    event={{
                      id: event.id,
                      name: event.name,
                      description: event.description,
                      startsAt: event.startsAt.toISOString(),
                      endsAt: event.endsAt ? event.endsAt.toISOString() : null,
                      eventType: event.eventType,
                      artistName: event.artistName,
                      reservationEnabled: event.reservationEnabled,
                    }}
                  />
                ) : null}
                <ActionButton action="open" size="sm" icon={<ENTITY_ICONS.invitation />} href={`/events/${event.id}/invitation`}>
                  Davetiye
                </ActionButton>
                {canOpenVenueEditor(actor) ? (
                  <ActionButton action="open" size="sm" icon={<ENTITY_ICONS.venue />} href={`/events/${event.id}/venue`}>
                    Masa yerleşimi
                  </ActionButton>
                ) : null}
                <ActionButton action="open" size="sm" icon={<ENTITY_ICONS.checkIn />} href={`/check-in/${event.id}`}>
                  Check-in
                </ActionButton>
                {canEdit ? (
                  <ActionButton action="open" size="sm" icon={<Palette />} href={`/events/${event.id}/visual-studio?kind=hero`}>
                    Görsel Stüdyo
                  </ActionButton>
                ) : null}
              </>
            }
          />
          <ArtistLine
            artistName={event.artistName}
            href={can(actor, "archive", "view") ? (event.artistId ? `/artists/${event.artistId}` : "/artists") : undefined}
          />
          {event.description ? <p className="max-w-3xl text-sm text-slate-300">{event.description}</p> : null}
        </div>

        <EventSectionNav eventId={event.id} sections={visibleEventSections(actor)} active="overview" />

        {planning ? <PlanningStagePanel state={planning} /> : null}

        <CountdownBanner startsAt={event.startsAt} endsAt={event.endsAt} closed={closed} now={now} />

        <EventSummaryCards
          eventId={event.id}
          tableCount={event.tableCount}
          assignmentCount={event.assignmentCount}
          reservationCount={event.reservationCount}
        />

        <dl className="grid gap-4 sm:grid-cols-3">
          <div className={statCard}>
            <dt className="text-sm text-slate-400">Toplam kapasite</dt>
            <dd className="text-2xl font-bold text-white">{event.capacity}</dd>
          </div>
          <div className={statCard}>
            <dt className="text-sm text-slate-400">Masa</dt>
            <dd className="text-2xl font-bold text-white">{event.tableCount}</dd>
          </div>
          <div className={statCard}>
            <dt className="text-sm text-slate-400">Rezervasyon</dt>
            <dd className="text-2xl font-bold text-white">{event.reservationCount}</dd>
          </div>
        </dl>
      </div>
    </PageContainer>
  );
}
