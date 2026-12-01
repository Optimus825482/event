import { ArrowRight, CalendarDays, ClipboardCheck, LayoutGrid, MapPin, UsersRound } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import { EmptyState } from "@/components/layout/empty-state";
import { buttonVariants } from "@/components/ui/button";
import { db } from "@/db/client";
import { requirePolicyActor } from "@/features/auth/permissions";
import { authorize, can } from "@/features/auth/policy";
import { loadEventsDashboard } from "@/features/dashboard/queries";
import { listDepartmentEvents } from "@/features/events/department-list";
import { AutoRefresh } from "@/features/realtime/components/auto-refresh";
import { countPendingReviewEvents } from "@/features/reviews/pending";
import { REVIEW_ROUTES } from "@/features/reviews/routes";
import { FnbEventRow } from "@/features/staffing/components/fnb-event-row";
import { loadFnbEventAccess } from "@/features/staffing/fnb-event-access";
import { teamSectionTabs } from "@/features/staffing/team-sections";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "MERIT FOOD & BEVERAGE | EventFlow" };

/** Panoda gösterilen yaklaşan etkinlik sayısı; tamamı `/fnb/events` sayfasındadır. */
const UPCOMING_LIMIT = 6;

const focusRing = "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan-400";

type FlowStep = { title: string; description: string; href: string | null; action: string };

/** F&B iş akışı şeridi: Yerleşim → Ekip/hiyerarşi → Değerlendirme → Rapor. */
function FlowStrip({ steps }: { steps: readonly FlowStep[] }) {
  return (
    <section aria-labelledby="fnb-akis" className="rounded-xl border border-slate-700/70 bg-slate-900/60 p-4 sm:p-5">
      <h2 id="fnb-akis" className="mb-4 text-sm font-medium tracking-wide text-slate-400 uppercase">
        İş akışı
      </h2>
      <ol className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {steps.map((step, index) => (
          <li key={step.title} className="flex min-w-0 flex-col rounded-lg border border-slate-700/70 bg-slate-800/40 p-4">
            <div className="mb-2 flex min-w-0 items-center gap-2">
              <span
                aria-hidden
                className="flex size-6 shrink-0 items-center justify-center rounded-full bg-cyan-500/15 text-xs font-semibold text-cyan-300 ring-1 ring-cyan-400/25 tabular-nums"
              >
                {index + 1}
              </span>
              <h3 className="min-w-0 truncate font-medium text-white">{step.title}</h3>
            </div>
            <p className="flex-1 text-sm text-slate-400">{step.description}</p>
            {step.href ? (
              <Link
                href={step.href}
                className={cn(
                  "mt-3 inline-flex min-h-9 items-center gap-1 self-start rounded-sm text-sm font-medium text-cyan-300 transition-colors duration-200 ease-out-quint hover:text-cyan-200",
                  focusRing,
                )}
              >
                {step.action}
                <ArrowRight aria-hidden className="size-4" />
              </Link>
            ) : null}
          </li>
        ))}
      </ol>
    </section>
  );
}

/** Sayaç kartı: ekip, şablonlar ve bekleyen değerlendirmelere hızlı erişim. */
function LinkCard({
  href,
  icon,
  title,
  hover,
  children,
}: {
  href: string;
  icon: ReactNode;
  title: string;
  hover: string;
  children: ReactNode;
}) {
  return (
    <Link
      href={href}
      className={cn(
        "group block min-w-0 rounded-xl border border-slate-700/70 bg-slate-900/60 p-5 transition-colors duration-200 ease-out-quint",
        focusRing,
        hover,
      )}
    >
      <div className="mb-4 flex items-center justify-between">
        {icon}
        <ArrowRight
          aria-hidden="true"
          className="h-5 w-5 text-slate-500 transition-colors duration-200 ease-out-quint group-hover:text-slate-300"
        />
      </div>
      <h2 className="mb-1 text-lg font-semibold break-words text-white">{title}</h2>
      <div className="text-sm break-words text-slate-400">{children}</div>
    </Link>
  );
}

/** F&B panosu: iş akışı, sayaçlar ve yaklaşan etkinliklerde eksik adımlar. */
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
  const canReports = canStaff || reviewable !== null;

  const steps: FlowStep[] = [
    {
      title: "Yerleşim",
      description: "Etkinliğin salon planını çizin; masaları ve locaları yerleştirin.",
      href: "/fnb/events",
      action: "Etkinlik seç",
    },
    {
      title: "Ekip ve hiyerarşi",
      description: "Ekipleri kurun, kaptanları belirleyin, personeli masalara ve servis noktalarına atayın.",
      href: access.canTeams ? "/fnb/events" : null,
      action: "Etkinlik seç",
    },
    {
      title: "Değerlendirme",
      description: "Etkinlikten sonra kaptanlar ve şefler ekip üyelerini puanlar.",
      href: reviewable ? REVIEW_ROUTES.reviews : null,
      action: "Değerlendirmeler",
    },
    {
      title: "Rapor",
      description: "Takım özetini inceleyin, etkinliğin antetli PDF raporunu indirin.",
      href: canReports ? REVIEW_ROUTES.reports : null,
      action: "Raporlar",
    },
  ];

  return (
    <div className="mx-auto w-full max-w-[1600px] space-y-6">
      <AutoRefresh />
      <FlowStrip steps={steps} />

      {teamHref || canVenues || canStaff || pendingReviews !== null ? (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {teamHref && canStaff ? (
            <LinkCard
              href={teamHref}
              title="Ekip"
              hover="hover:border-purple-500/50"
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
              hover="hover:border-green-500/50"
              icon={
                <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-green-500/20">
                  <MapPin aria-hidden="true" className="h-6 w-6 text-green-400" />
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
              hover="hover:border-amber-500/50"
              icon={
                <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-amber-500/20">
                  <LayoutGrid aria-hidden="true" className="h-6 w-6 text-amber-400" />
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
              hover="hover:border-cyan-500/50"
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
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 id="fnb-yaklasan" className="text-lg font-semibold text-white">
            Yaklaşan etkinlikler
          </h2>
          <Link
            href="/fnb/events"
            className={cn(buttonVariants({ variant: "ghost", size: "sm" }), "text-cyan-300 hover:text-cyan-200")}
          >
            Tümü
            <ArrowRight aria-hidden className="size-4" />
          </Link>
        </div>
        {upcoming.rows.length === 0 ? (
          <EmptyState
            icon={<CalendarDays aria-hidden />}
            title="Yaklaşan etkinlik yok"
            description="Entertainment yeni bir etkinlik tanımladığında burada listelenir; yerleşim ve ekip adımlarına buradan başlarsınız."
            action={
              <Link href="/fnb/events?tab=past" className={buttonVariants({ variant: "outline", size: "sm" })}>
                Geçmiş etkinlikler
              </Link>
            }
          />
        ) : (
          <ul className="space-y-3">
            {upcoming.rows.map((event) => (
              <FnbEventRow key={event.id} event={event} access={access} showSteps />
            ))}
          </ul>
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
