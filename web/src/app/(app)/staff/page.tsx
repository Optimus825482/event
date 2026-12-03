import type { Metadata } from "next";
import { notFound } from "next/navigation";
import Link from "next/link";
import { UserCheck, UserMinus, UserX } from "lucide-react";
import { EmptyState } from "@/components/layout/empty-state";
import { PageHeader } from "@/components/layout/page-header";
import { SectionHeading } from "@/components/layout/section-heading";
import { StatCard } from "@/components/layout/stat-card";
import { actionLinkClass } from "@/components/ui/actions";
import { Badge } from "@/components/ui/badge";
import { SimpleDataTable } from "@/components/ui/data-table";
import { ENTITY_ICONS, SECTION_ICONS } from "@/components/ui/icons";
import { SURFACE, SURFACE_PADDING } from "@/components/ui/surface";
import { db } from "@/db/client";
import { requirePolicyActor } from "@/features/auth/permissions";
import { can } from "@/features/auth/policy";
import { isAdmin } from "@/features/auth/scope";
import { REVIEW_ROUTES } from "@/features/reviews/routes";
import { listStaffReviewSummaries } from "@/features/reviews/staff-summary";
import { DepartmentCards } from "@/features/staff/components/department-cards";
import { ReviewSummaryTable } from "@/features/staff/components/review-summary-table";
import { StaffFilters } from "@/features/staff/components/staff-filters";
import { StaffForm } from "@/features/staff/components/staff-form";
import { StaffImport } from "@/features/staff/components/staff-import";
import type { StaffTabKey } from "@/features/staff/components/staff-tabs";
import { TeamCardsGrid } from "@/features/staff/components/team-cards-grid";
import { getStaffStats, listDepartmentCards } from "@/features/staff/overview-queries";
import { getStaffFormOptions, listStaff } from "@/features/staff/queries";
import { staffFilterSchema } from "@/features/staff/schemas";
import { TeamSectionTabs } from "@/features/staffing/components/team-section-tabs";
import { listTeamCards } from "@/features/staffing/team-cards";
import { canOpenTeamOrganization } from "@/features/staffing/team-organization-access";
import { teamSectionTabs } from "@/features/staffing/team-sections";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Personel | EventFlow" };

const STATUS_LABELS = { active: "Çalışıyor", inactive: "Pasif", terminated: "Ayrıldı" } as const;

function first(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

export default async function StaffPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const actor = await requirePolicyActor();
  if (!can(actor, "staff", "view")) notFound();

  const raw = await searchParams;
  const canReviews = can(actor, "reviews", "view");
  const available: StaffTabKey[] = canReviews ? ["people", "teams", "reviews"] : ["people", "teams"];
  const requested = first(raw.tab);
  const tab: StaffTabKey = available.find((key) => key === requested) ?? "people";

  const canImport = can(actor, "staff", "create");
  // Kuruluş katalogları Sistem Yönetimi → Tanımlamalar altındadır; kısayol yalnızca admine gösterilir.
  const canSettings = isAdmin(actor) && can(actor, "settings", "view");
  const sectionTabs = teamSectionTabs(actor);
  const hasReviewsSection = sectionTabs.some((item) => item.key === "reviews");
  const headerActions =
    canImport || canSettings ? (
      <div className="flex flex-wrap gap-2">
        {canImport ? <StaffImport /> : null}
        {canSettings ? (
          <Link href="/admin/definitions" className={actionLinkClass("open", { size: "sm" })}>
            <ENTITY_ICONS.settings aria-hidden />
            Tanımlamalar
          </Link>
        ) : null}
      </div>
    ) : null;

  return (
    <div className="mx-auto max-w-6xl">
      <PageHeader
        title="Personel"
        description="Personel, ekipler ve değerlendirmeler"
        icon={<ENTITY_ICONS.staff className="text-cyan-400" />}
        actions={headerActions}
      />
      <TeamSectionTabs tabs={sectionTabs} active={tab === "reviews" ? (hasReviewsSection ? "reviews" : null) : tab} />
      {tab === "people" ? <PeopleTab actor={actor} raw={raw} /> : null}
      {tab === "teams" ? <TeamsTab actor={actor} /> : null}
      {tab === "reviews" ? (
        <ReviewsTab actor={actor} backHref={hasReviewsSection ? REVIEW_ROUTES.reviews : null} />
      ) : null}
    </div>
  );
}

type Actor = Awaited<ReturnType<typeof requirePolicyActor>>;

async function PeopleTab({ actor, raw }: { actor: Actor; raw: Record<string, string | string[] | undefined> }) {
  const parsed = staffFilterSchema.safeParse({
    search: first(raw.search) || undefined,
    status: first(raw.status) || undefined,
    departmentId: first(raw.departmentId) || undefined,
    positionId: first(raw.positionId) || undefined,
    workLocationId: first(raw.workLocationId) || undefined,
  });
  const filter = parsed.success ? parsed.data : {};

  const [rows, options, stats, departmentCards] = await Promise.all([
    listStaff(db, actor, filter),
    getStaffFormOptions(db, actor),
    getStaffStats(db, actor),
    listDepartmentCards(db, actor),
  ]);

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatCard label="Toplam" value={stats.total} icon={<ENTITY_ICONS.team className="size-5" />} tone="blue" />
        <StatCard label="Aktif" value={stats.active} icon={<UserCheck className="size-5" />} tone="emerald" />
        <StatCard label="Pasif" value={stats.inactive} icon={<UserMinus className="size-5" />} tone="amber" />
        <StatCard label="Ayrılan" value={stats.terminated} icon={<UserX className="size-5" />} tone="red" />
      </div>

      <DepartmentCards cards={departmentCards} activeId={filter.departmentId} />

      {can(actor, "staff", "create") ? (
        <details className={cn(SURFACE, SURFACE_PADDING.sm, "sm:p-4")}>
          <summary className="cursor-pointer text-sm font-medium">Yeni personel ekle</summary>
          <div className="mt-4">
            <StaffForm options={options} />
          </div>
        </details>
      ) : null}

      <StaffFilters options={options} />

      <p className="text-sm text-slate-400">{rows.length} kişi listeleniyor</p>
      {rows.length === 0 ? (
        <EmptyState icon={<ENTITY_ICONS.team />} title="Kriterlere uyan personel yok" />
      ) : (
        <SimpleDataTable
          label="Personel listesi"
          minWidth={760}
          stickyFirst
          rows={rows}
          rowKey="id"
          columns={[
            {
              key: "name",
              header: "Ad soyad",
              cell: (row) => (
                <Link
                  href={`/staff/${row.id}`}
                  className="inline-flex items-center gap-2 rounded-sm hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-500"
                >
                  <span
                    aria-hidden
                    className="inline-block size-3 rounded-full"
                    style={{ backgroundColor: row.color ?? "#94a3b8" }}
                  />
                  {row.fullName}
                </Link>
              ),
            },
            { key: "sicil", header: "Sicil", muted: true, cell: (row) => row.sicilNo },
            { key: "department", header: "Bölüm", hideBelow: "md", cell: (row) => row.departmentName ?? "—" },
            { key: "position", header: "Unvan", hideBelow: "md", cell: (row) => row.positionName ?? "—" },
            { key: "location", header: "Görev yeri", hideBelow: "lg", cell: (row) => row.workLocationName ?? "—" },
            {
              key: "status",
              header: "Durum",
              cell: (row) => (
                <Badge variant={row.status === "active" ? "success" : "secondary"}>{STATUS_LABELS[row.status]}</Badge>
              ),
            },
          ]}
        />
      )}
    </div>
  );
}

async function TeamsTab({ actor }: { actor: Actor }) {
  const teamCards = await listTeamCards(db, actor);
  return <TeamCardsGrid teams={teamCards} canOrganize={canOpenTeamOrganization(actor)} />;
}

/**
 * Personel puan özeti. Sekme çubuğunda ayrı sekmesi yoktur ("Değerlendirmeler" sekmesi etkinlik bazlı
 * değerlendirme listesidir); o sayfadan bağlantıyla açılır ve aynı sekme etkin görünür.
 */
async function ReviewsTab({ actor, backHref }: { actor: Actor; backHref: string | null }) {
  const rows = await listStaffReviewSummaries(db, actor);
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <SectionHeading title="Personel puan özeti" icon={<SECTION_ICONS.reviews />} />
        {backHref ? (
          <Link href={backHref} className={actionLinkClass("open", { size: "sm" })}>
            Etkinlik değerlendirmeleri
          </Link>
        ) : null}
      </div>
      <ReviewSummaryTable rows={rows} />
    </div>
  );
}
