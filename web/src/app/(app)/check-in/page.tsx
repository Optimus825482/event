import { ChevronRight } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { NavIcon } from "@/components/layout/nav-icons";
import { PageHeader } from "@/components/layout/page-header";
import { EmptyState } from "@/components/layout/empty-state";
import { Badge } from "@/components/ui/badge";
import { ENTITY_ICONS } from "@/components/ui/icons";
import { loadCheckInEvents } from "@/features/check-in/queries";
import { EVENT_STATUS_LABELS } from "@/features/events/labels";
import { APP_TIME_ZONE } from "@/lib/time-zone";

export const metadata: Metadata = { title: "MERIT CHECK-IN | EventFlow" };

const dateFormat = new Intl.DateTimeFormat("tr-TR", {
  dateStyle: "medium",
  timeStyle: "short",
  timeZone: APP_TIME_ZONE,
});

export default async function CheckInEventsPage() {
  const events = await loadCheckInEvents();

  return (
    <div className="mx-auto w-full max-w-4xl space-y-6">
      <PageHeader
        className="mb-0"
        title="Check-in"
        description="Kapıda karşılanacak etkinliği seçin."
        icon={<NavIcon name="scan-line" className="text-emerald-400" />}
      />
      {events.length === 0 ? (
        <EmptyState
          icon={<ENTITY_ICONS.event aria-hidden="true" />}
          title="Etkinlik seçilmedi"
          description="Check-in yapılabilecek etkinlik yok. Yalnızca yayında, devam eden ya da son üç günde tamamlanmış etkinlikler listelenir."
        />
      ) : (
        <ul className="grid gap-3 sm:grid-cols-2">
          {events.map((event) => (
            <li key={event.id}>
              <Link
                href={`/check-in/${event.id}`}
                className="group flex h-full items-center justify-between gap-3 rounded-xl border border-slate-700 bg-gradient-to-br from-emerald-500/10 via-slate-800 to-slate-800 p-4 transition-colors hover:border-emerald-500/50"
              >
                <div className="min-w-0 space-y-2">
                  <p className="truncate font-medium text-white">{event.name}</p>
                  <p className="flex items-center gap-1.5 text-sm text-slate-400">
                    <ENTITY_ICONS.event className="h-4 w-4" aria-hidden="true" />
                    {dateFormat.format(event.startsAt)}
                  </p>
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    {event.isToday ? (
                      <Badge variant="success">Bugün</Badge>
                    ) : null}
                    <Badge variant="outline">{EVENT_STATUS_LABELS[event.status]}</Badge>
                  </div>
                </div>
                <ChevronRight
                  className="h-5 w-5 shrink-0 text-slate-500 transition-colors group-hover:text-emerald-400"
                  aria-hidden="true"
                />
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
