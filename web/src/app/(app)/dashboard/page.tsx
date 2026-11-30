import {
  Archive,
  ArrowRight,
  Calendar,
  CalendarCheck,
  CalendarDays,
  CheckCircle2,
  ChevronRight,
  Clock,
  FileDown,
  Globe,
  MapPin,
  Plus,
  Receipt,
  Table,
  Tags,
  Timer,
  Users,
  Wallet,
} from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import { Countdown } from "@/components/dashboard/countdown";
import { EmptyState } from "@/components/layout/empty-state";
import { SummaryTile } from "@/components/layout/summary-tile";
import { buttonVariants } from "@/components/ui/button";
import { db } from "@/db/client";
import type { EventStatus } from "@/domain/event-status";
import { STAGE_LABELS } from "@/domain/planning-stage";
import { cn } from "@/lib/utils";
import { requirePolicyActor } from "@/features/auth/permissions";
import { can } from "@/features/auth/policy";
import { inDepartment, isAdmin } from "@/features/auth/scope";
import { loadEventsDashboard } from "@/features/dashboard/queries";
import { listDepartmentEvents } from "@/features/events/department-list";
import { EVENT_STATUS_LABELS } from "@/features/events/labels";
import { AutoRefresh } from "@/features/realtime/components/auto-refresh";
import { LiveVisitorsCard } from "@/features/site-analytics/components/live-visitors-card";
import { getSiteLiveSummary } from "@/features/site-analytics/queries";
import { APP_TIME_ZONE } from "@/lib/time-zone";

export const metadata: Metadata = { title: "MERIT ENTERTAINMENT | EventFlow" };

/** Panoda gösterilen tamamlanan etkinlik sayısı. */
const PAST_LIMIT = 5;

const dateFormat = new Intl.DateTimeFormat("tr-TR", {
  day: "numeric",
  month: "long",
  hour: "2-digit",
  minute: "2-digit",
  timeZone: APP_TIME_ZONE,
});

const dayFormat = new Intl.DateTimeFormat("tr-TR", { day: "numeric", timeZone: APP_TIME_ZONE });
const monthFormat = new Intl.DateTimeFormat("tr-TR", { month: "short", timeZone: APP_TIME_ZONE });

const linkClass = cn(buttonVariants({ variant: "outline", size: "sm" }), "border-slate-600 bg-transparent");
const badgeClass = "inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] font-medium whitespace-nowrap";
const sectionTitleClass = "flex items-center gap-2 text-sm font-semibold tracking-wide text-slate-200 uppercase";
const countClass = "rounded-full border border-slate-700 bg-slate-800/60 px-2.5 py-0.5 text-xs text-slate-300 tabular-nums";
const textLinkClass =
  "rounded-sm text-blue-300 underline-offset-2 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-500";

const STATUS_BADGE: Record<EventStatus, string> = {
  draft: "border-slate-600 bg-slate-800/60 text-slate-300",
  published: "border-blue-500/30 bg-blue-500/10 text-blue-300",
  active: "border-emerald-500/30 bg-emerald-500/10 text-emerald-300",
  completed: "border-slate-600 bg-slate-800/60 text-slate-300",
  cancelled: "border-red-500/30 bg-red-500/10 text-red-300",
};

type FlowStep = { title: string; description: string; href: string; icon: ReactNode; allowed: boolean };

export default async function EventsDashboardPage() {
  const actor = await requirePolicyActor();
  // Satış sitesi ölçümü Entertainment'ın alanıdır; diğer görüntüleyenlere kart çizilmez.
  const canSiteAnalytics = can(actor, "events", "view") && (isAdmin(actor) || inDepartment(actor, "entertainment"));
  const [data, upcoming, past, siteLive] = await Promise.all([
    loadEventsDashboard(),
    listDepartmentEvents(db, actor, { scope: "upcoming" }),
    listDepartmentEvents(db, actor, { scope: "past", limit: PAST_LIMIT }),
    canSiteAnalytics ? getSiteLiveSummary(db, actor) : null,
  ]);
  // Masa sınıflandırma/satış ve gider-fiyat işleri etkinlik bazında yürür.
  const canTicketing = can(actor, "ticketing", "view");
  const canFinance = can(actor, "finance", "view");
  const canCreate = can(actor, "events", "create");
  const canArchive = can(actor, "archive", "view");
  const completedRatio = data.totalEvents > 0 ? Math.round((data.completedEvents / data.totalEvents) * 100) : 0;
  const emptySystem = upcoming.rows.length === 0 && past.rows.length === 0;

  const flow: FlowStep[] = [
    {
      title: "Tanımla",
      description: "Etkinliği, tarihini ve sanatçısını oluştur.",
      href: "/events/new",
      icon: <Plus aria-hidden="true" className="size-4" />,
      allowed: canCreate,
    },
    {
      title: "Sınıfla",
      description: "Masaları kategorilere ayır, satışa açılacakları seç.",
      href: "/events",
      icon: <Tags aria-hidden="true" className="size-4" />,
      allowed: true,
    },
    {
      title: "Fiyatla",
      description: "Giderleri gir, kesin bilet fiyatlarını belirle.",
      href: "/finance",
      icon: <Wallet aria-hidden="true" className="size-4" />,
      allowed: canFinance,
    },
    {
      title: "Sat",
      description: "Satış sitesinde yayınla, siparişleri izle.",
      href: "/sales-site",
      icon: <Globe aria-hidden="true" className="size-4" />,
      allowed: canTicketing,
    },
    {
      title: "Arşivle",
      description: "Tamamlanan etkinliğin sonuçlarını ve raporunu incele.",
      href: "/archive",
      icon: <Archive aria-hidden="true" className="size-4" />,
      allowed: canArchive,
    },
  ];

  const newEventButton = canCreate ? (
    <Link href="/events/new" className={cn(buttonVariants({ size: "sm" }), "gap-1.5 active:scale-[0.97]")}>
      <Plus aria-hidden="true" className="size-3.5" />
      Yeni Etkinlik
    </Link>
  ) : undefined;

  return (
    <div className="mx-auto w-full max-w-[1600px] space-y-6">
      <AutoRefresh />

      <section aria-label="Genel bakış" className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <SummaryTile
          label="Toplam Etkinlik"
          value={data.totalEvents}
          hint="Tüm zamanlar"
          tone="blue"
          icon={<Calendar aria-hidden="true" className="size-5" />}
        />
        <SummaryTile
          label="Tamamlanan"
          value={data.completedEvents}
          hint={`${completedRatio}% tamamlandı`}
          tone="emerald"
          icon={<CheckCircle2 aria-hidden="true" className="size-5" />}
        />
        <SummaryTile
          label="Yaklaşan"
          value={data.upcomingEvents}
          hint="Planlanan etkinlikler"
          tone="amber"
          icon={<CalendarCheck aria-hidden="true" className="size-5" />}
        />
      </section>

      {siteLive && <LiveVisitorsCard initial={siteLive} />}

      <section aria-labelledby="flow-heading" className="space-y-3">
        <h2 id="flow-heading" className={sectionTitleClass}>
          <span aria-hidden="true" className="size-1.5 rounded-full bg-blue-400" />
          Departman Akışı
        </h2>
        <ol className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
          {flow.map((step, index) => {
            const content = (
              <>
                <span className="flex items-center gap-2">
                  <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-blue-500/15 text-blue-300 ring-1 ring-blue-400/25">
                    {step.icon}
                  </span>
                  <span className="min-w-0 flex-1 truncate text-sm font-semibold text-white">
                    <span className="mr-1 text-slate-500 tabular-nums">{index + 1}.</span>
                    {step.title}
                  </span>
                  {step.allowed ? <ChevronRight aria-hidden="true" className="size-4 shrink-0 text-slate-500" /> : null}
                </span>
                <span className="mt-2 block text-xs leading-relaxed text-slate-400">{step.description}</span>
              </>
            );
            return (
              <li key={step.title} className="min-w-0">
                {step.allowed ? (
                  <Link
                    href={step.href}
                    className="block h-full rounded-xl border border-slate-700/70 bg-slate-900/60 p-3.5 transition-colors duration-200 ease-out-quint hover:border-blue-400/50 focus-visible:ring-2 focus-visible:ring-blue-500/60 focus-visible:outline-none"
                  >
                    {content}
                  </Link>
                ) : (
                  <div className="h-full rounded-xl border border-slate-800 bg-slate-900/30 p-3.5 opacity-70">{content}</div>
                )}
              </li>
            );
          })}
        </ol>
      </section>

      {emptySystem ? (
        <EmptyState
          icon={<CalendarDays aria-hidden />}
          title="Henüz etkinlik yok"
          description="Akış ilk etkinliği tanımlamakla başlar. Etkinlik oluşturulduğunda planlama aşamasıyla birlikte burada görünür."
          action={newEventButton}
        />
      ) : (
        <>
          <section aria-labelledby="upcoming-heading" className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 id="upcoming-heading" className={sectionTitleClass}>
                <span aria-hidden="true" className="size-1.5 rounded-full bg-emerald-400" />
                Yaklaşan Etkinlikler
              </h2>
              <div className="flex items-center gap-2">
                <span className={countClass}>
                  {upcoming.rows.length}
                  {upcoming.truncated ? "+" : ""}
                </span>
                {newEventButton}
              </div>
            </div>

            {upcoming.rows.length === 0 ? (
              <EmptyState
                icon={<CalendarDays aria-hidden />}
                title="Yaklaşan etkinlik yok"
                description="Bugün ve sonrasına tarihlenen etkinlikler, yerleşimi ya da ekibi hazır olmasa da burada listelenir."
                action={newEventButton}
              />
            ) : (
              upcoming.rows.map((event) => (
                <article
                  key={event.id}
                  className="flex min-w-0 flex-wrap items-center gap-x-4 gap-y-3 rounded-xl border border-emerald-500/25 bg-linear-to-r from-emerald-600/10 via-teal-600/5 to-transparent px-4 py-3.5 transition-colors duration-200 ease-out-quint hover:border-emerald-400/40"
                >
                  <div className="flex size-12 shrink-0 flex-col items-center justify-center rounded-lg bg-emerald-500/15 ring-1 ring-emerald-400/25">
                    <span className="text-lg leading-none font-bold text-emerald-300 tabular-nums">{dayFormat.format(event.startsAt)}</span>
                    <span className="mt-0.5 text-[10px] font-medium tracking-wider text-emerald-400/80 uppercase">
                      {monthFormat.format(event.startsAt)}
                    </span>
                  </div>
                  <div className="min-w-0 flex-1 basis-40">
                    <h3 className="truncate text-sm font-semibold text-white" title={event.name}>{event.name}</h3>
                    <p className="mt-0.5 flex items-center gap-1 truncate text-xs text-slate-400">
                      <Clock aria-hidden="true" className="size-3 shrink-0" />
                      {dateFormat.format(event.startsAt)}
                    </p>
                    <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                      <span className={cn(badgeClass, STATUS_BADGE[event.status])}>{EVENT_STATUS_LABELS[event.status]}</span>
                      <span className={cn(badgeClass, "border-blue-500/30 bg-blue-500/10 text-blue-300")}>
                        {STAGE_LABELS[event.planningStage]}
                      </span>
                      <span
                        className={cn(
                          badgeClass,
                          event.tableCount > 0
                            ? "border-emerald-500/25 bg-emerald-500/10 text-emerald-300"
                            : "border-amber-500/30 bg-amber-500/10 text-amber-300",
                        )}
                      >
                        <MapPin aria-hidden="true" className="size-3" />
                        {event.tableCount > 0 ? `Yerleşim · ${event.tableCount} masa` : "Yerleşim eksik"}
                      </span>
                      <span
                        className={cn(
                          badgeClass,
                          event.teamCount > 0
                            ? "border-purple-500/25 bg-purple-500/10 text-purple-300"
                            : "border-amber-500/30 bg-amber-500/10 text-amber-300",
                        )}
                      >
                        <Users aria-hidden="true" className="size-3" />
                        {event.teamCount > 0 ? `Ekip · ${event.teamCount}` : "Ekip eksik"}
                      </span>
                    </div>
                  </div>
                  <Countdown target={event.startsAt.toISOString()} />
                  <div className="flex flex-wrap items-center gap-2">
                    {canTicketing && (
                      <Link href={`/events/${event.id}/tables`} aria-label={`${event.name} masalar ve satış`} className={linkClass}>
                        <Table aria-hidden="true" className="mr-1 size-3" />
                        Masalar ve Satış
                      </Link>
                    )}
                    {canFinance && (
                      <Link href={`/events/${event.id}/finance`} aria-label={`${event.name} finans`} className={linkClass}>
                        <Wallet aria-hidden="true" className="mr-1 size-3" />
                        Finans
                      </Link>
                    )}
                    {canTicketing && (
                      <Link href={`/events/${event.id}/orders`} aria-label={`${event.name} siparişler`} className={linkClass}>
                        <Receipt aria-hidden="true" className="mr-1 size-3" />
                        Siparişler
                      </Link>
                    )}
                    <Link href={`/events/${event.id}`} aria-label={`${event.name} detayları`} className={buttonVariants({ size: "sm" })}>
                      Detaylar
                      <ArrowRight aria-hidden="true" className="ml-1 size-3" />
                    </Link>
                  </div>
                </article>
              ))
            )}
            {upcoming.truncated ? (
              <p className="text-xs text-slate-400">
                Liste ilk {upcoming.rows.length} etkinlikle sınırlı.{" "}
                <Link href="/events" className={textLinkClass}>
                  Tüm etkinlikler
                </Link>
              </p>
            ) : null}
          </section>

          <section aria-labelledby="past-heading" className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 id="past-heading" className={sectionTitleClass}>
                <span aria-hidden="true" className="size-1.5 rounded-full bg-slate-400" />
                Tamamlanan Etkinlikler
              </h2>
              {canArchive ? (
                <Link href="/archive" className={linkClass}>
                  <Archive aria-hidden="true" className="mr-1 size-3" />
                  Tüm arşiv
                </Link>
              ) : null}
            </div>

            {past.rows.length === 0 ? (
              <EmptyState
                icon={<Archive aria-hidden />}
                title="Geçmiş etkinlik yok"
                description="Tarihi geçen etkinlikler burada listelenir; tamamlananların arşivi ve raporu buradan açılır."
              />
            ) : (
              <ul className="divide-y divide-slate-800 overflow-hidden rounded-xl border border-slate-700/70 bg-slate-900/60">
                {past.rows.map((event) => {
                  // Arşiv kaydı tamamlanma ile aynı işlemde yazılır; yalnızca tamamlanan etkinlikte vardır.
                  const archived = canArchive && event.status === "completed";
                  return (
                    <li key={event.id} className="flex min-w-0 flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3">
                      <div className="min-w-0 flex-1 basis-40">
                        <p className="truncate text-sm font-medium text-white" title={event.name}>{event.name}</p>
                        <p className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-400">
                          <span>{dateFormat.format(event.startsAt)}</span>
                          <span className={cn(badgeClass, STATUS_BADGE[event.status])}>{EVENT_STATUS_LABELS[event.status]}</span>
                        </p>
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        {archived ? (
                          <>
                            <Link href={`/archive/${event.id}`} aria-label={`${event.name} arşiv kaydı`} className={linkClass}>
                              <Archive aria-hidden="true" className="mr-1 size-3" />
                              Arşiv
                            </Link>
                            <a
                              href={`/api/reports/organization/${event.id}/pdf?departman=entertainment`}
                              aria-label={`${event.name} raporunu PDF indir`}
                              className={linkClass}
                            >
                              <FileDown aria-hidden="true" className="mr-1 size-3" />
                              Rapor (PDF)
                            </a>
                          </>
                        ) : null}
                        <Link href={`/events/${event.id}`} aria-label={`${event.name} detayları`} className={linkClass}>
                          Detaylar
                          <ArrowRight aria-hidden="true" className="ml-1 size-3" />
                        </Link>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
        </>
      )}

      <p className="flex items-center justify-center gap-2 pt-2 text-xs text-slate-500">
        <Timer aria-hidden="true" className="size-3.5" />
        Liste ve sayılar otomatik yenilenir
      </p>
    </div>
  );
}
