import type { Metadata } from "next";
import { SectionHeading } from "@/components/layout/section-heading";
import { ActionButton } from "@/components/ui/actions";
import { EmptyState } from "@/components/layout/empty-state";
import { ENTITY_ICONS } from "@/components/ui/icons";
import { requirePolicyActor } from "@/features/auth/permissions";
import { can } from "@/features/auth/policy";
import { designFrom } from "@/features/invitations/components/editor/editor-state";
import { EventInvitationEditor } from "@/features/invitations/components/event-invitation-editor";
import { SendPanel } from "@/features/invitations/components/send-panel";
import { parseStoredElements } from "@/features/invitations/elements";
import { loadEventInvitationPage } from "@/features/invitations/queries";
import { PageHeader } from "@/components/layout/page-header";

export const metadata: Metadata = { title: "E-davetiye | EventFlow" };

export default async function EventInvitationPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const [actor, data] = await Promise.all([requirePolicyActor(), loadEventInvitationPage(id)]);
  const { event, layout, templates, recipients } = data;
  const canEdit = can(actor, "invitations", "edit");

  return (
    <div className="mx-auto max-w-7xl space-y-8">
      <PageHeader
        className="mb-0"
        back={{ href: `/events/${event.id}`, label: event.name }}
        icon={<ENTITY_ICONS.invitation className="text-blue-400" />}
        title="E-davetiye tasarımı"
        actions={
          canEdit ? (
            <ActionButton action="open" size="sm" href={`/events/${event.id}/invitation/studio`}>
              Tasarım stüdyosu
            </ActionButton>
          ) : null
        }
      />

      {canEdit ? (
        <EventInvitationEditor
          eventId={event.id}
          eventName={event.name}
          eventDescription={event.description ?? ""}
          initial={designFrom(layout)}
          images={layout.eventImages}
          templateId={layout.templateId}
          templates={templates.map((t) => ({
            id: t.id,
            name: t.name,
            isDefault: t.isDefault,
            design: designFrom({
              width: t.width,
              height: t.height,
              backgroundColor: t.backgroundColor,
              backgroundGradient: t.backgroundGradient,
              backgroundImage: null,
              elements: parseStoredElements(t.elements),
            }),
          }))}
        />
      ) : (
        <EmptyState icon={<ENTITY_ICONS.invitation />} title="Davetiye tasarımını düzenleme yetkiniz yok." />
      )}

      <section className="space-y-3">
        <SectionHeading
          title="Davetiye gönder"
          icon={<ENTITY_ICONS.invitation />}
          description="Misafire e-postayla gönderin ya da WhatsApp bağlantısı oluşturun. Bağlantı yalnızca o misafirin davetiyesini gösterir."
        />
        <SendPanel recipients={recipients} canSend={canEdit} />
      </section>
    </div>
  );
}
