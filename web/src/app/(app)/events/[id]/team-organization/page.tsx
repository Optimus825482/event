import { ArrowLeft, FileSpreadsheet, Users } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { PageHeader } from "@/components/layout/page-header";
import { buttonVariants } from "@/components/ui/button";
import { can } from "@/features/auth/policy";
import { requirePolicyActor } from "@/features/auth/permissions";
import { fnbEventBackLink } from "@/features/events/fnb-list";
import { ReviewToggles } from "@/features/events/components/review-toggles";
import { PlanningStagePanel } from "@/features/planning/components/stage-panel";
import { loadPlanningPanel } from "@/features/planning/queries";
import { TeamOrganizationWizard } from "@/features/staffing/components/wizard";
import { loadTeamOrganization } from "@/features/staffing/queries";

export const metadata: Metadata = { title: "Ekip organizasyonu | EventFlow" };

export default async function TeamOrganizationPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const [{ id }, query] = await Promise.all([params, searchParams]);
  const adim = query.adim;
  const initialStepSlug = Array.isArray(adim) ? adim[0] : adim;
  const actor = await requirePolicyActor();
  const [data, planning] = await Promise.all([loadTeamOrganization(id), loadPlanningPanel(id)]);
  const { event } = data.organization;
  const canReviewEdit = can(actor, "reviews", "edit");
  const back = fnbEventBackLink(actor, event);

  return (
    <div className="mx-auto max-w-6xl">
      <p className="mb-4 flex min-w-0 flex-wrap items-center gap-x-2 text-sm text-slate-400">
        <Link href={back.href} className="inline-flex items-center gap-1 rounded-sm transition-colors duration-200 ease-out-quint hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan-400">
          <ArrowLeft aria-hidden className="size-4" />
          {back.label}
        </Link>
        {back.label === event.name ? null : (
          <>
            <span aria-hidden>/</span>
            {back.eventHref ? (
              <Link href={back.eventHref} className="min-w-0 truncate rounded-sm transition-colors duration-200 ease-out-quint hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan-400">
                {event.name}
              </Link>
            ) : (
              <span className="min-w-0 truncate">{event.name}</span>
            )}
          </>
        )}
      </p>
      <PageHeader
        title="Ekip organizasyonu"
        description="Masaları gruplara ayırın, ekipleri kurun ve personeli atayın."
        icon={
          <div className="flex size-10 items-center justify-center rounded-lg bg-blue-500/20 text-blue-400">
            <Users aria-hidden className="size-5" />
          </div>
        }
        actions={
          data.canImport ? (
            <Link href={`/import/assignments/${id}`} className={buttonVariants({ variant: "outline" })}>
              <FileSpreadsheet aria-hidden className="size-4" />
              Excel&apos;den içe aktar
            </Link>
          ) : null
        }
      />
      {planning ? (
        <div className="mb-4">
          <PlanningStagePanel state={planning} compact />
        </div>
      ) : null}
      {data.organization.editable ? null : (
        <p className="mb-4 rounded-lg border border-amber-500/30 bg-amber-500/10 p-3 text-sm text-amber-400">
          Tamamlanmış veya iptal edilmiş etkinlik: organizasyon yalnızca görüntülenir.
        </p>
      )}
      <div className="mb-4">
        <ReviewToggles
          id={event.id}
          reviewEnabled={event.reviewEnabled}
          reviewHistoryVisible={event.reviewHistoryVisible}
          canEdit={canReviewEdit}
        />
      </div>
      <TeamOrganizationWizard data={data} initialStepSlug={initialStepSlug} />
    </div>
  );
}
