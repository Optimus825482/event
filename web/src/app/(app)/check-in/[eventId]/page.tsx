import type { Metadata } from "next";
import Link from "next/link";
import { PageHeader } from "@/components/layout/page-header";
import { ActionButton } from "@/components/ui/actions";
import { ENTITY_ICONS } from "@/components/ui/icons";
import { CheckInConsole } from "@/features/check-in/components/check-in-console";
import { loadCheckInConsole } from "@/features/check-in/queries";
import { EVENT_STATUS_LABELS } from "@/features/events/labels";
import { APP_TIME_ZONE } from "@/lib/time-zone";

export const metadata: Metadata = { title: "Kapı girişi | EventFlow" };

type Params = Promise<{ eventId: string }>;

const dateFormat = new Intl.DateTimeFormat("tr-TR", {
  dateStyle: "long",
  timeStyle: "short",
  timeZone: APP_TIME_ZONE,
});

export default async function CheckInEventPage({ params }: { params: Params }) {
  const { eventId } = await params;
  const { userId, event, stats, canWrite, canWalkIn, canEditGuestCount } = await loadCheckInConsole(eventId);
  const closed = event.status === "draft" || event.status === "cancelled";

  return (
    <div className="mx-auto max-w-5xl">
      <Link href="/check-in" className="mb-3 inline-block text-sm text-slate-400 hover:text-white">
        ← Etkinlikler
      </Link>
      <PageHeader
        title={event.name}
        description={`${dateFormat.format(event.startsAt)} · ${EVENT_STATUS_LABELS[event.status]}`}
        icon={<ENTITY_ICONS.checkIn className="text-emerald-400" />}
        actions={
          <ActionButton action="open" href={`/check-in/${event.id}/plan`}>
            Alan planı
          </ActionButton>
        }
      />
      {closed ? (
        <p role="alert" className="mb-5 rounded-xl border border-amber-500/40 bg-amber-500/10 p-4 text-sm text-amber-200">
          Bu etkinlik {EVENT_STATUS_LABELS[event.status].toLocaleLowerCase("tr-TR")} durumunda; check-in yapılamaz.
        </p>
      ) : null}
      <CheckInConsole
        eventId={event.id}
        eventEndsAt={event.endsAt}
        userId={userId}
        initialStats={stats}
        canWrite={canWrite && !closed}
        canWalkIn={canWalkIn && !closed}
        canEditGuestCount={canEditGuestCount && !closed}
        readOnlyNote={!closed && !canWrite ? "Bu ekranda yalnızca görüntüleme yetkiniz var." : null}
      />
    </div>
  );
}
