import type { Metadata } from "next";
import Link from "next/link";
import { requirePolicyActor } from "@/features/auth/permissions";
import { can } from "@/features/auth/policy";
import { loadInvitationStudioPage } from "@/features/invitations/queries";
import { InvitationStudio } from "@/features/invitations/studio/invitation-studio";

export const metadata: Metadata = { title: "Tasarım stüdyosu | EventFlow" };

export default async function InvitationStudioPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const actor = await requirePolicyActor();
  const canEdit = can(actor, "invitations", "edit");

  if (!canEdit) {
    return (
      <div className="mx-auto max-w-7xl space-y-4">
        <p className="rounded-md border border-dashed border-border p-6 text-sm text-muted-foreground">
          Tasarım stüdyosunu kullanma yetkiniz yok.
        </p>
      </div>
    );
  }

  const data = await loadInvitationStudioPage(id);

  return (
    <div className="mx-auto max-w-[1600px] space-y-6">
      <div className="space-y-1">
        <Link href={`/events/${data.event.id}/invitation`} className="text-sm text-muted-foreground hover:underline">
          {data.event.name} · E-davetiye
        </Link>
        <h1 className="text-2xl font-semibold">Tasarım stüdyosu</h1>
      </div>
      <InvitationStudio
        eventId={data.event.id}
        eventName={data.event.name}
        initial={data.design}
        images={data.images}
      />
    </div>
  );
}
