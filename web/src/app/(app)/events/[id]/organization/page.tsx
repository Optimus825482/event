import { ArrowLeft, LayoutGrid } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { PageHeader } from "@/components/layout/page-header";
import { requirePolicyActor } from "@/features/auth/permissions";
import { loadOrganizationOverview } from "@/features/events/organization-overview";
import { EventSectionNav } from "@/features/events/components/event-section-nav";
import { visibleEventSections } from "@/features/events/sections";
import { FloorPlan3D } from "@/features/venue/components/floor-plan-3d";
import { FloorPlanView } from "@/features/venue/components/floor-plan-view";
import { loadEventPlanPreview } from "@/features/venue/queries";

export const metadata: Metadata = { title: "Organizasyon Alanı | EventFlow" };

const statusCard = "rounded-xl border border-slate-700 bg-slate-800/50 p-4";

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
      <Link
        href={`/events/${event.id}`}
        className="mb-4 inline-flex items-center gap-1 text-sm text-slate-400 hover:text-white"
      >
        <ArrowLeft aria-hidden className="size-4" />
        {event.name}
      </Link>
      <PageHeader
        title="Organizasyon Alanı"
        description="Food & Beverage tarafından hazırlanan salon düzeni ve ekip organizasyonu"
        icon={
          <div className="flex size-10 items-center justify-center rounded-lg bg-blue-500/20 text-blue-400">
            <LayoutGrid aria-hidden className="size-5" />
          </div>
        }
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
          <section className="rounded-xl border border-slate-700 bg-slate-800/50 p-4">
            <h2 className="mb-3 text-lg font-medium text-white">2B Görünüm</h2>
            <FloorPlanView plan={plan} compact height={420} ariaLabel="Salon düzeni (2B)" />
          </section>
          <section className="rounded-xl border border-slate-700 bg-slate-800/50 p-4">
            <h2 className="mb-3 text-lg font-medium text-white">3B Görünüm</h2>
            <FloorPlan3D plan={plan} height={420} ariaLabel="Salon düzeni" />
          </section>
        </div>
      ) : (
        <p className="rounded-xl border border-dashed border-slate-700 p-6 text-center text-sm text-slate-500">
          Salon düzeni henüz kaydedilmedi.
        </p>
      )}

      <section className="mt-6 space-y-2">
        <h2 className="text-lg font-medium text-white">Masalar</h2>
        {tables.length === 0 ? (
          <p className="rounded-xl border border-dashed border-slate-700 p-6 text-center text-sm text-slate-500">
            Bu etkinlik için henüz masa yok.
          </p>
        ) : (
          <ul className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
            {tables.map((table) => (
              <li key={table.id} className="rounded-lg border border-slate-700 bg-slate-800/50 p-3 text-sm">
                <span className="font-medium text-white">{table.label}</span>
                <span className="ml-2 text-slate-400">{table.capacity} kişilik</span>
                {table.isLoca ? (
                  <span className="ml-2 rounded-full border border-amber-500/30 bg-amber-500/20 px-2 py-0.5 text-xs text-amber-400">
                    Loca
                  </span>
                ) : null}
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="mt-6 space-y-3">
        <h2 className="text-lg font-medium text-white">Ekip organizasyonu</h2>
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
              <ul className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                {teams.map((team) => (
                  <li key={team.id} className="rounded-lg border border-slate-700 bg-slate-800/50 p-3 text-sm">
                    <span className="font-medium text-white">{team.name}</span>
                    {team.leaderName ? (
                      <span className="ml-2 text-slate-400">Kaptan: {team.leaderName}</span>
                    ) : null}
                  </li>
                ))}
              </ul>
            ) : null}
          </>
        ) : (
          <p className="rounded-xl border border-dashed border-slate-700 p-6 text-center text-sm text-slate-500">
            Ekip organizasyonu henüz kaydedilmedi.
          </p>
        )}
      </section>
    </div>
  );
}
