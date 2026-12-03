import { ClipboardCheck, UsersRound } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import { EmptyState } from "@/components/layout/empty-state";
import { SectionHeading } from "@/components/layout/section-heading";
import { ActionButton } from "@/components/ui/actions";
import { NavIcon } from "@/components/layout/nav-icons";
import { PageHeader } from "@/components/layout/page-header";
import { ACTION_ICONS, ENTITY_ICONS, SECTION_ICONS } from "@/components/ui/icons";
import { SURFACE_INTERACTIVE, SURFACE_PADDING } from "@/components/ui/surface";
import { db } from "@/db/client";
import { requirePolicyActor } from "@/features/auth/permissions";
import { authorize, can } from "@/features/auth/policy";
import { loadEventsDashboard } from "@/features/dashboard/queries";
import { listDepartmentEvents } from "@/features/events/department-list";
import { AutoRefresh } from "@/features/realtime/components/auto-refresh";
import { countPendingReviewEvents } from "@/features/reviews/pending";
import { REVIEW_ROUTES } from "@/features/reviews/routes";
import { FnbEventsTable } from "@/features/staffing/components/fnb-event-row";
import { loadFnbEventAccess } from "@/features/staffing/fnb-event-access";
import { teamSectionTabs } from "@/features/staffing/team-sections";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "MERIT FOOD & BEVERAGE | EventFlow" };

/** Panoda gösterilen yaklaşan etkinlik sayısı; tamamı `/fnb/events` sayfasındadır. */
const UPCOMING_LIMIT = 6;

const focusRing = "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan-400";

/** Sayaç kartı: ekip, şablonlar ve bekleyen değerlendirmelere hızlı erişim. */
function LinkCard({
  href,
  icon,
  title,
  children,
}: {
  href: string;
  icon: ReactNode;
  title: string;
  children: ReactNode;
}) {
  return (
    <Link
      href={href}
      className={cn(SURFACE_INTERACTIVE, SURFACE_PADDING.md, "group block min-w-0")}
    >
      <div className="mb-4 flex items-center justify-between">
        {icon}
        <ACTION_ICONS.next
          aria-hidden="true"
          className="h-5 w-5 text-slate-500 transition-colors duration-200 ease-out-quint group-hover:text-slate-300"
        />
      </div>
      <h2 className="mb-1 text-lg font-semibold break-words text-white">{title}</h2>
      <div className="text-sm break-words text-slate-400">{children}</div>
    </Link>
  );
}

/** F&B panosu: sayaçlar ve yaklaşan etkinliklerde eksik adımlar. */
export default async function FnbDashboardPage() {
  const actor = await requirePolicyActor();
  authorize(actor, "venues", "view");
  // Menü bu sayfayı `events:view` olmadan göstermez (nav.ts `alsoRequires`); adresle açılış da aynı kurala uyar.
  authorize(actor, "events", "view");
  const [dashboard, upcoming, { access, reviewable }] = await Promise.all([
    loadEventsDashboard(),
    listDepartmentEvents(db, actor, { scope: "upcoming", limit: UPCOMING_LIMIT }),
    loadFnbEventAccess(db, actor),
  ]);

  const canStaff = can(actor, "staff", "view");
  const canVenues = can(actor, "venues", "view");
  const teamHref = teamSectionTabs(actor)[0]?.href ?? null;
  const pendingReviews = reviewable ? countPendingReviewEvents(reviewable) : null;

  return (
    <div className="mx-auto w-full max-w-[1600px] space-y-6">
      <AutoRefresh />
      <PageHeader
        className="mb-0"
        title="F&B Panosu"
        description="Salon yerleşimi, ekip organizasyonu ve değerlendirme hazırlıkları."
        icon={<NavIcon name="layout-dashboard" className="text-cyan-400" />}
      />

      {teamHref || canVenues || canStaff || pendingReviews !== null ? (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {teamHref && canStaff ? (
            <LinkCard
              href={teamHref}
              title="Ekip"
              icon={
                <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-purple-500/20">
                  <UsersRound aria-hidden="true" className="h-6 w-6 text-purple-400" />
                </div>
              }
            >
              <span className="mr-4">
                <span className="font-bold text-purple-400 tabular-nums">{dashboard.totalStaff}</span> Personel
              </span>
              <span>
                <span className="font-bold text-purple-400 tabular-nums">{dashboard.totalTeams}</span> Ekip
              </span>
            </LinkCard>
          ) : null}
          {canVenues ? (
            <LinkCard
              href="/fnb/templates"
              title="Yerleşim Şablonları"
              icon={
                <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-green-500/20">
                  <ENTITY_ICONS.location aria-hidden="true" className="h-6 w-6 text-green-400" />
                </div>
              }
            >
              <span className="font-bold text-green-400 tabular-nums">{dashboard.venueTemplates}</span> şablon kayıtlı
            </LinkCard>
          ) : null}
          {canStaff ? (
            <LinkCard
              href="/fnb/templates/team"
              title="Ekip Şablonları"
              icon={
                <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-amber-500/20">
                  <SECTION_ICONS.cards aria-hidden="true" className="h-6 w-6 text-amber-400" />
                </div>
              }
            >
              <span className="font-bold text-amber-400 tabular-nums">{dashboard.organizationTemplates}</span> şablon
              kayıtlı
            </LinkCard>
          ) : null}
          {pendingReviews !== null ? (
            <LinkCard
              href={REVIEW_ROUTES.reviews}
              title="Bekleyen Değerlendirmeler"
              icon={
                <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-cyan-500/20">
                  <ClipboardCheck aria-hidden="true" className="h-6 w-6 text-cyan-400" />
                </div>
              }
            >
              {pendingReviews === 0 ? (
                "Bekleyen değerlendirme yok"
              ) : (
                <>
                  <span className="font-bold text-cyan-400 tabular-nums">{pendingReviews}</span> etkinlikte değerlendirme
                  bekliyor
                </>
              )}
            </LinkCard>
          ) : null}
        </div>
      ) : null}

      <section aria-labelledby="fnb-yaklasan" className="space-y-3">
        <SectionHeading
          id="fnb-yaklasan"
          title="Yaklaşan etkinlikler"
          icon={<ENTITY_ICONS.event />}
          actions={
            <ActionButton action="open" href="/fnb/events" size="sm" className="text-cyan-300 hover:text-cyan-200">
              Tümü
            </ActionButton>
          }
        />
        {upcoming.rows.length === 0 ? (
          <EmptyState
            icon={<ENTITY_ICONS.event aria-hidden />}
            title="Yaklaşan etkinlik yok"
            description="Entertainment yeni bir etkinlik tanımladığında burada listelenir; yerleşim ve ekip adımlarına buradan başlarsınız."
            action={
              <ActionButton action="open" href="/fnb/events?tab=past" size="sm">
                Geçmiş etkinlikler
              </ActionButton>
            }
          />
        ) : (
          <FnbEventsTable events={upcoming.rows} access={access} label="Yaklaşan etkinlikler" showSteps />
        )}
        {upcoming.truncated ? (
          <p className="text-sm text-slate-400">
            En yakın {UPCOMING_LIMIT} etkinlik gösteriliyor.{" "}
            <Link href="/fnb/events" className={cn("rounded-sm text-cyan-300 hover:underline", focusRing)}>
              Tüm etkinlikleri görüntüle
            </Link>
          </p>
        ) : null}
      </section>
    </div>
  );
}
