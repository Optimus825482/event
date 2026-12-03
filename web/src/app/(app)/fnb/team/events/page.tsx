import type { Metadata } from "next";
import Link from "next/link";
import { EmptyState } from "@/components/layout/empty-state";
import { PageHeader } from "@/components/layout/page-header";
import { Badge } from "@/components/ui/badge";
import { ActionButton } from "@/components/ui/actions";
import { DataTableToolbar, SimpleDataTable } from "@/components/ui/data-table";
import { ENTITY_ICONS } from "@/components/ui/icons";
import { Input } from "@/components/ui/input";
import { db } from "@/db/client";
import { EVENT_STATUSES } from "@/domain/event-status";
import { requirePolicyActor } from "@/features/auth/permissions";
import { EVENT_STATUS_LABELS } from "@/features/events/labels";
import { EventStatusBadge, formatDateTime, LeaderNoAccess, LIST_LINK } from "@/features/reviews/components/leader-ui";
import { listLeaderEvents } from "@/features/reviews/leader-queries";
import { canUseLeaderPanel } from "@/features/reviews/leader-scope";
import { REVIEW_ROUTES } from "@/features/reviews/routes";

export const metadata: Metadata = { title: "Etkinlikler | Kaptan | EventFlow" };

function first(value: string | string[] | undefined): string | undefined {
  return (Array.isArray(value) ? value[0] : value) || undefined;
}

export default async function LeaderEventsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const actor = await requirePolicyActor();
  if (!canUseLeaderPanel(actor)) return <LeaderNoAccess />;
  const raw = await searchParams;
  const search = first(raw.search);
  const rawStatus = first(raw.status);
  const status = EVENT_STATUSES.find((s) => s === rawStatus);
  const events = await listLeaderEvents(db, actor, { search, status });

  return (
    <div className="mx-auto max-w-6xl">
      <PageHeader
        title="Etkinlikler"
        description="Ekibinizin görev aldığı etkinlikler"
        icon={<ENTITY_ICONS.event className="text-cyan-400" />}
      />
      <form method="get" className="mb-6 flex flex-wrap items-end gap-3">
        <div className="min-w-56 flex-1">
          <label htmlFor="search" className="mb-1 block text-xs text-slate-400">
            Etkinlik ara
          </label>
          <Input id="search" name="search" type="search" defaultValue={search ?? ""} placeholder="Etkinlik adı" />
        </div>
        <div>
          <label htmlFor="status" className="mb-1 block text-xs text-slate-400">
            Durum
          </label>
          <select
            id="status"
            name="status"
            defaultValue={status ?? ""}
            className="h-9 rounded-md border border-input bg-transparent px-3 text-sm dark:bg-input/30"
          >
            <option value="">Tüm durumlar</option>
            {EVENT_STATUSES.map((s) => (
              <option key={s} value={s}>
                {EVENT_STATUS_LABELS[s]}
              </option>
            ))}
          </select>
        </div>
        <ActionButton action="filter" type="submit" />
      </form>

      {events.length === 0 ? (
        <EmptyState
          icon={<ENTITY_ICONS.event />}
          title="Etkinlik bulunamadı"
          description="Kriterlere uyan atanmış etkinlik yok. Bir etkinlikte ekip kaptanı, şef ya da kısım sorumlusu olarak atandığınızda burada görünür."
        />
      ) : (
        <SimpleDataTable
          label="Etkinlikler"
          toolbar={<DataTableToolbar title="Etkinlikler" icon={<ENTITY_ICONS.event />} count={events.length} />}
          minWidth={720}
          stickyFirst
          rows={events}
          rowKey="id"
          columns={[
            {
              key: "name",
              header: "Etkinlik",
              cell: (event) => (
                <Link href={REVIEW_ROUTES.event(event.id)} className={LIST_LINK}>
                  {event.name}
                </Link>
              ),
            },
            { key: "date", header: "Tarih", muted: true, cell: (event) => formatDateTime(event.startsAt) },
            { key: "teams", header: "Ekip", numeric: true, hideBelow: "sm", cell: (event) => event.teamCount },
            { key: "members", header: "Üye", numeric: true, hideBelow: "sm", cell: (event) => event.memberCount },
            { key: "status", header: "Durum", cell: (event) => <EventStatusBadge status={event.status} /> },
            {
              key: "reviews",
              header: "Değerlendirme",
              cell: (event) =>
                event.reviewEnabled ? (
                  <Badge variant="warning">
                    {event.completedCount}/{event.memberCount} değerlendirildi
                  </Badge>
                ) : null,
            },
          ]}
        />
      )}
    </div>
  );
}
