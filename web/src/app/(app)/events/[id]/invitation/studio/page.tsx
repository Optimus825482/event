import type { Metadata } from "next";
import { requirePolicyActor } from "@/features/auth/permissions";
import { can } from "@/features/auth/policy";
import { loadInvitationStudioPage } from "@/features/invitations/queries";
import { InvitationStudio } from "@/features/invitations/studio/invitation-studio";
import { EmptyState } from "@/components/layout/empty-state";
import { PageHeader } from "@/components/layout/page-header";
import { ENTITY_ICONS } from "@/components/ui/icons";

export const metadata: Metadata = { title: "Tasarım stüdyosu | EventFlow" };

export default async function InvitationStudioPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const actor = await requirePolicyActor();
  const canEdit = can(actor, "invitations", "edit");

  if (!canEdit) {
    return (
      <div className="mx-auto max-w-7xl space-y-4">
        <EmptyState icon={<ENTITY_ICONS.template />} title="Tasarım stüdyosunu kullanma yetkiniz yok." />
      </div>
    );
  }

  const data = await loadInvitationStudioPage(id);

  return (
    <div className="mx-auto max-w-[1600px] space-y-6">
      <PageHeader
        className="mb-0"
        back={{ href: `/events/${data.event.id}/invitation`, label: `${data.event.name} · E-davetiye` }}
        icon={<ENTITY_ICONS.template className="text-blue-400" />}
        title="Tasarım stüdyosu"
      />
      <InvitationStudio
        eventId={data.event.id}
        eventName={data.event.name}
        initial={data.design}
        images={data.images}
      />
    </div>
  );
}
