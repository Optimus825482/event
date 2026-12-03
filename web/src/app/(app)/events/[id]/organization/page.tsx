import type { Metadata } from "next";
import { EmptyState } from "@/components/layout/empty-state";
import { PageHeader } from "@/components/layout/page-header";
import { SectionHeading } from "@/components/layout/section-heading";
import { Badge } from "@/components/ui/badge";
import {
  DataTable,
  DataTableBody,
  DataTableCell,
  DataTableHead,
  DataTableHeader,
  DataTableRow,
  DataTableToolbar,
} from "@/components/ui/data-table";
import { ENTITY_ICONS } from "@/components/ui/icons";
import { SURFACE, SURFACE_PADDING } from "@/components/ui/surface";
import { requirePolicyActor } from "@/features/auth/permissions";
import { loadOrganizationOverview } from "@/features/events/organization-overview";
import { EventSectionNav } from "@/features/events/components/event-section-nav";
import { visibleEventSections } from "@/features/events/sections";
import { FloorPlan3D } from "@/features/venue/components/floor-plan-3d";
import { FloorPlanView } from "@/features/venue/components/floor-plan-view";
import { loadEventPlanPreview } from "@/features/venue/queries";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Organizasyon Alanı | EventFlow" };

const statusCard = cn(SURFACE, SURFACE_PADDING.md);

export default async function EventOrganizationPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const [actor, { event, teams, teamCount, groupCount, assignmentCount, roleRequirementCount, extraStaffCount }, plan] =
    await Promise.all([requirePolicyActor(), loadOrganizationOverview(id), loadEventPlanPreview(id)]);

  const tables = plan?.tables ?? [];
  const locaCount = tables.filter((table) => table.isLoca).length;
  const capacity = tables.reduce((total, table) => total + table.capacity, 0);
  const hasPlan = tables.length > 0;
  const hasOrganization =
    teamCount > 0 || groupCount > 0 || assignmentCount > 0 || roleRequirementCount > 0 || extraStaffCount > 0;

  return (
    <div className="mx-auto max-w-6xl">
      <PageHeader
        title="Organizasyon Alanı"
        description="Food & Beverage tarafından hazırlanan salon düzeni ve ekip organizasyonu"
        icon={<ENTITY_ICONS.organizationArea className="text-blue-400" />}
        back={{ href: `/events/${event.id}`, label: event.name }}
      />
      <div className="mb-6">
        <EventSectionNav eventId={event.id} sections={visibleEventSections(actor)} active="organization" />
      </div>

      <dl className="mb-6 grid gap-4 sm:grid-cols-2">
        <div className={statusCard}>
          <dt className="text-sm text-slate-400">Salon düzeni</dt>
          <dd className="mt-1 text-lg font-semibold text-white">
            {hasPlan
              ? `Hazır · ${tables.length} masa · ${capacity} kişi${locaCount > 0 ? ` (${locaCount} loca)` : ""}`
              : "Hazır değil"}
          </dd>
        </div>
        <div className={statusCard}>
          <dt className="text-sm text-slate-400">Ekip organizasyonu</dt>
          <dd className="mt-1 text-lg font-semibold text-white">
            {teamCount > 0 || assignmentCount > 0
              ? `Hazır · ${teamCount} ekip · ${assignmentCount} personel`
              : "Hazır değil"}
          </dd>
        </div>
      </dl>

      {plan ? (
        <div className="grid gap-4 lg:grid-cols-2">
          <section className={cn(SURFACE, SURFACE_PADDING.md, "space-y-3")}>
            <SectionHeading title="2B Görünüm" />
            <FloorPlanView plan={plan} compact height={420} ariaLabel="Salon düzeni (2B)" />
          </section>
          <section className={cn(SURFACE, SURFACE_PADDING.md, "space-y-3")}>
            <SectionHeading title="3B Görünüm" />
            <FloorPlan3D plan={plan} height={420} ariaLabel="Salon düzeni" />
          </section>
        </div>
      ) : (
        <EmptyState icon={<ENTITY_ICONS.venue />} title="Salon düzeni henüz kaydedilmedi." />
      )}

      <section className="mt-6 space-y-2" aria-labelledby="org-tables-h">
        <SectionHeading id="org-tables-h" title="Masalar" icon={<ENTITY_ICONS.table />} />
        {tables.length === 0 ? (
          <EmptyState icon={<ENTITY_ICONS.table />} title="Bu etkinlik için henüz masa yok." />
        ) : (
          <DataTable
            label="Masalar"
            toolbar={<DataTableToolbar title="Masalar" icon={<ENTITY_ICONS.table />} count={tables.length} />}
            minWidth="28rem"
            stickyFirst
          >
            <DataTableHeader>
              <DataTableRow>
                <DataTableHead>Masa</DataTableHead>
                <DataTableHead numeric>Kapasite</DataTableHead>
                <DataTableHead>Tür</DataTableHead>
              </DataTableRow>
            </DataTableHeader>
            <DataTableBody>
              {tables.map((table) => (
                <DataTableRow key={table.id}>
                  <DataTableCell primary>{table.label}</DataTableCell>
                  <DataTableCell numeric>{table.capacity} kişilik</DataTableCell>
                  <DataTableCell>{table.isLoca ? <Badge variant="warning">Loca</Badge> : "Masa"}</DataTableCell>
                </DataTableRow>
              ))}
            </DataTableBody>
          </DataTable>
        )}
      </section>

      <section className="mt-6 space-y-3" aria-labelledby="org-teams-h">
        <SectionHeading id="org-teams-h" title="Ekip organizasyonu" icon={<ENTITY_ICONS.team />} />
        {hasOrganization ? (
          <>
            <dl className="grid gap-3 text-sm sm:grid-cols-2 lg:grid-cols-3">
              <div className={statusCard}>
                <dt className="text-slate-400">Ekip</dt>
                <dd className="text-xl font-bold text-white">{teamCount}</dd>
              </div>
              <div className={statusCard}>
                <dt className="text-slate-400">Masa grubu</dt>
                <dd className="text-xl font-bold text-white">{groupCount}</dd>
              </div>
              <div className={statusCard}>
                <dt className="text-slate-400">Personel ataması</dt>
                <dd className="text-xl font-bold text-white">{assignmentCount}</dd>
              </div>
              <div className={statusCard}>
                <dt className="text-slate-400">Servis noktası rol gereksinimi</dt>
                <dd className="text-xl font-bold text-white">{roleRequirementCount}</dd>
              </div>
              <div className={statusCard}>
                <dt className="text-slate-400">Ekstra personel</dt>
                <dd className="text-xl font-bold text-white">{extraStaffCount}</dd>
              </div>
            </dl>
            {teams.length > 0 ? (
              <DataTable
                label="Ekipler"
                toolbar={<DataTableToolbar title="Ekipler" icon={<ENTITY_ICONS.team />} count={teams.length} />}
                minWidth="24rem"
                stickyFirst
              >
                <DataTableHeader>
                  <DataTableRow>
                    <DataTableHead>Ekip</DataTableHead>
                    <DataTableHead>Kaptan</DataTableHead>
                  </DataTableRow>
                </DataTableHeader>
                <DataTableBody>
                  {teams.map((team) => (
                    <DataTableRow key={team.id}>
                      <DataTableCell primary>{team.name}</DataTableCell>
                      <DataTableCell className="text-muted-foreground">{team.leaderName ?? "—"}</DataTableCell>
                    </DataTableRow>
                  ))}
                </DataTableBody>
              </DataTable>
            ) : null}
          </>
        ) : (
          <EmptyState icon={<ENTITY_ICONS.team />} title="Ekip organizasyonu henüz kaydedilmedi." />
        )}
      </section>
    </div>
  );
}
