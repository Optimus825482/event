import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ClipboardList } from "lucide-react";
import { Fragment } from "react";
import { PageHeader } from "@/components/layout/page-header";
import { actionLinkClass } from "@/components/ui/actions";
import {
  DataTable,
  DataTableBody,
  DataTableCell,
  DataTableEmpty,
  DataTableGroupRow,
  DataTableHead,
  DataTableHeader,
  DataTableRow,
} from "@/components/ui/data-table";
import { ENTITY_ICONS, SECTION_ICONS } from "@/components/ui/icons";
import { db } from "@/db/client";
import { requirePolicyActor } from "@/features/auth/permissions";
import { LeaderEventPlan } from "@/features/reviews/components/leader-event-plan";
import {
  EventStatusBadge,
  formatDateTime,
  LeaderNoAccess,
  LeaderStat,
  LIST_LINK,
  Panel,
  SectionTitle,
} from "@/features/reviews/components/leader-ui";
import { orNotFound } from "@/features/reviews/leader-page";
import { getLeaderEventDetail } from "@/features/reviews/leader-queries";
import { canUseLeaderPanel } from "@/features/reviews/leader-scope";
import { REVIEW_ROUTES } from "@/features/reviews/routes";
import { isUuid } from "@/lib/identifiers";

export const metadata: Metadata = { title: "Etkinlik | Kaptan | EventFlow" };

export default async function LeaderEventPage({ params }: { params: Promise<{ eventId: string }> }) {
  const { eventId } = await params;
  if (!isUuid(eventId)) notFound();
  const actor = await requirePolicyActor();
  if (!canUseLeaderPanel(actor)) return <LeaderNoAccess />;
  const detail = await orNotFound(() => getLeaderEventDetail(db, actor, eventId));

  return (
    <div className="mx-auto max-w-6xl">
      <PageHeader
        back={{ href: REVIEW_ROUTES.events, label: "Etkinlikler" }}
        icon={<ENTITY_ICONS.event className="text-cyan-400" />}
        title={detail.event.name}
        description={formatDateTime(detail.event.startsAt)}
        actions={
          <>
            <EventStatusBadge status={detail.event.status} />
            <Link href={REVIEW_ROUTES.reviewBoard(detail.event.id)} className={actionLinkClass("open", { size: "sm" })}>
              <SECTION_ICONS.reviews aria-hidden />
              Değerlendir
            </Link>
          </>
        }
      />
      <div className="mb-6 grid grid-cols-2 gap-4 lg:grid-cols-4">
        <LeaderStat label="Takım" value={detail.teams.length} icon={<ENTITY_ICONS.team className="size-5" />} />
        <LeaderStat label="Ekip Üyesi" value={detail.memberCount} icon={<ENTITY_ICONS.staff className="size-5" />} />
        <LeaderStat label="Atanan Masa" value={detail.assignedTableIds.length} icon={<SECTION_ICONS.cards className="size-5" />} />
        <LeaderStat
          label="Toplam Misafir"
          value={detail.guestCount}
          icon={<ClipboardList className="size-5" />}
          hint="Atanan masalardaki aktif rezervasyonlar"
        />
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <Panel className="lg:col-span-2">
          <SectionTitle>Masa yerleşimi</SectionTitle>
          <LeaderEventPlan
            plan={detail.plan}
            teams={detail.teams}
            assignedTableIds={detail.assignedTableIds}
            tableLabels={detail.tableLabels}
          />
        </Panel>
        <DataTable label="Ekibim" className="self-start">
          <DataTableHeader>
            <DataTableRow>
              <DataTableHead>Ekip üyesi</DataTableHead>
              <DataTableHead numeric>Masa</DataTableHead>
            </DataTableRow>
          </DataTableHeader>
          <DataTableBody>
            {detail.teams.map((team) => (
              <Fragment key={team.id}>
                <DataTableGroupRow
                  colSpan={2}
                  icon={<span aria-hidden className="size-3 rounded-full" style={{ backgroundColor: team.color }} />}
                  title={team.name}
                  count={team.members.length}
                />
                {team.members.length === 0 ? (
                  <DataTableEmpty colSpan={2} title="Bu ekipte üye yok." />
                ) : (
                  team.members.map((m) => (
                    <DataTableRow key={m.staffId}>
                      <DataTableCell primary>
                        <Link href={REVIEW_ROUTES.member(m.staffId)} className={LIST_LINK}>
                          {m.fullName}
                        </Link>
                      </DataTableCell>
                      <DataTableCell numeric muted>
                        {m.tableIds.length > 0 ? `${m.tableIds.length} masa` : "Masa yok"}
                      </DataTableCell>
                    </DataTableRow>
                  ))
                )}
              </Fragment>
            ))}
          </DataTableBody>
        </DataTable>
      </div>
    </div>
  );
}
