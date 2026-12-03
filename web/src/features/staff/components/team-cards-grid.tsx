import Link from "next/link";
import { EmptyState } from "@/components/layout/empty-state";
import { Badge } from "@/components/ui/badge";
import { DataTableToolbar, SimpleDataTable } from "@/components/ui/data-table";
import { ENTITY_ICONS } from "@/components/ui/icons";
import type { EventStatus } from "@/domain/event-status";
import { EVENT_STATUS_LABELS } from "@/features/events/labels";
import type { TeamCard } from "@/features/staffing/team-cards";
import { APP_TIME_ZONE } from "@/lib/time-zone";

const dateFormat = new Intl.DateTimeFormat("tr-TR", { dateStyle: "medium", timeZone: APP_TIME_ZONE });

/** "Ekipler" sekmesi: ekipler tablosu; lider, üye sayısı ve bağlı etkinlik bilgisi. */
export function TeamCardsGrid({ teams, canOrganize }: { teams: TeamCard[]; canOrganize: boolean }) {
  if (teams.length === 0) {
    return (
      <EmptyState
        icon={<ENTITY_ICONS.team />}
        title="Henüz ekip yok"
        description="Ekipler, bir etkinliğin ekip organizasyonu ekranında oluşturulur."
      />
    );
  }
  return (
    <SimpleDataTable
      label="Ekipler"
      toolbar={<DataTableToolbar title="Ekipler" icon={<ENTITY_ICONS.team />} count={teams.length} />}
      minWidth={820}
      stickyFirst
      rows={teams}
      rowKey="id"
      columns={[
        {
          key: "name",
          header: "Ekip",
          cell: (team) => (
            <span className="inline-flex max-w-56 items-center gap-2">
              <span aria-hidden className="size-3 shrink-0 rounded-full" style={{ backgroundColor: team.color }} />
              <span className="truncate">{team.name}</span>
            </span>
          ),
        },
        { key: "leader", header: "Kaptan", cell: (team) => team.leaderName ?? "Kaptan atanmadı" },
        { key: "members", header: "Üye", numeric: true, cell: (team) => `${team.memberCount} üye` },
        {
          key: "event",
          header: "Etkinlik",
          cell: (team) =>
            team.eventId && team.eventName ? (
              canOrganize ? (
                <Link
                  href={`/events/${team.eventId}/team-organization`}
                  className="rounded-sm text-blue-400 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-500"
                >
                  {team.eventName}
                </Link>
              ) : (
                team.eventName
              )
            ) : (
              <span className="text-muted-foreground">Genel ekip (etkinliğe bağlı değil)</span>
            ),
        },
        {
          key: "date",
          header: "Tarih",
          muted: true,
          hideBelow: "md",
          cell: (team) => (team.eventStartsAt ? dateFormat.format(new Date(team.eventStartsAt)) : "—"),
        },
        {
          key: "status",
          header: "Durum",
          hideBelow: "md",
          cell: (team) =>
            team.eventStatus ? (
              <Badge variant="outline">{EVENT_STATUS_LABELS[team.eventStatus as EventStatus] ?? team.eventStatus}</Badge>
            ) : null,
        },
        {
          key: "assignments",
          header: "Atama",
          numeric: true,
          hideBelow: "sm",
          cell: (team) => (team.eventId ? <Badge variant="secondary">{team.assignmentCount} atama</Badge> : null),
        },
      ]}
    />
  );
}
