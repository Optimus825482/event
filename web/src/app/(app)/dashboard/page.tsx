import {
  Archive,
  ArrowRight,
  Calendar,
  CalendarDays,
  CheckCircle2,
  ChevronRight,
  ClipboardList,
  FileDown,
  Globe,
  Plus,
  Tags,
  Timer,
  Wallet,
} from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import { EmptyState } from "@/components/layout/empty-state";
import { buttonVariants } from "@/components/ui/button";
import { db } from "@/db/client";
import type { EventStatus } from "@/domain/event-status";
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

const linkClass = cn(buttonVariants({ variant: "outline", size: "sm" }), "border-slate-600 bg-transparent");
const badgeClass = "inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] font-medium whitespace-nowrap";
const sectionTitleClass = "flex items-center gap-2 text-sm font-semibold tracking-wide text-slate-200 uppercase";

/** Zeminden ayrılan bölüm paneli: üst kenarda ince ışık çizgisi, altta yumuşak gölge. */
const panelClass =
  "rounded-2xl border border-slate-700/60 bg-slate-900/55 p-4 shadow-[inset_0_1px_0_rgb(255_255_255/0.06),0_18px_40px_-24px_rgb(0_0_0/0.9)] sm:p-5";
/** Modül seçim kartlarıyla aynı dil: renkli degrade yüzey, kenar ışığı ve derinlik veren gölge. */
const cardClass =
  "group relative block h-full overflow-hidden rounded-xl border bg-linear-to-br p-4 shadow-[inset_0_1px_0_rgb(255_255_255/0.08),0_14px_28px_-18px_rgb(0_0_0/0.95)] sm:rounded-2xl sm:p-5";
const cardMotionClass =
  "transition-[transform,box-shadow,border-color] duration-200 ease-out-quint hover:-translate-y-0.5 hover:shadow-[inset_0_1px_0_rgb(255_255_255/0.1),0_22px_36px_-18px_rgb(0_0_0/1)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white active:scale-[0.98] motion-reduce:transform-none";

type Tone = "blue" | "purple" | "amber" | "emerald" | "cyan";

// Tailwind sınıfları taranabilsin diye tam metin.
const TONES: Record<Tone, { surface: string; hover: string; iconBox: string }> = {
  blue: {
    surface: "from-blue-500/20 via-blue-600/10 to-slate-900/40 border-blue-500/30",
    hover: "hover:border-blue-400/60",
    iconBox: "bg-blue-600/25 text-blue-300",
  },
  purple: {
    surface: "from-purple-500/20 via-purple-600/10 to-slate-900/40 border-purple-500/30",
    hover: "hover:border-purple-400/60",
    iconBox: "bg-purple-600/25 text-purple-300",
  },
  amber: {
    surface: "from-amber-500/20 via-amber-600/10 to-slate-900/40 border-amber-500/30",
    hover: "hover:border-amber-400/60",
    iconBox: "bg-amber-600/25 text-amber-300",
  },
  emerald: {
    surface: "from-emerald-500/20 via-emerald-600/10 to-slate-900/40 border-emerald-500/30",
    hover: "hover:border-emerald-400/60",
    iconBox: "bg-emerald-600/25 text-emerald-300",
  },
  cyan: {
    surface: "from-cyan-500/20 via-cyan-600/10 to-slate-900/40 border-cyan-500/30",
    hover: "hover:border-cyan-400/60",
    iconBox: "bg-cyan-600/25 text-cyan-300",
  },
};

const STATUS_BADGE: Record<EventStatus, string> = {
  draft: "border-slate-600 bg-slate-800/60 text-slate-300",
  published: "border-blue-500/30 bg-blue-500/10 text-blue-300",
  active: "border-emerald-500/30 bg-emerald-500/10 text-emerald-300",
  completed: "border-slate-600 bg-slate-800/60 text-slate-300",
  cancelled: "border-red-500/30 bg-red-500/10 text-red-300",
};

type FlowStep = { title: string; description: string; href: string; icon: ReactNode; allowed: boolean; tone: Tone };
type Stat = { label: string; value: number; hint: string; href: string; icon: ReactNode; tone: Tone };

export default async function EventsDashboardPage() {
  const actor = await requirePolicyActor();
  // Satış sitesi ölçümü Entertainment'ın alanıdır; diğer görüntüleyenlere kart çizilmez.
  const canSiteAnalytics = can(actor, "events", "view") && (isAdmin(actor) || inDepartment(actor, "entertainment"));
  const [data, past, siteLive] = await Promise.all([
    loadEventsDashboard(),
    listDepartmentEvents(db, actor, { scope: "past", limit: PAST_LIMIT }),
    canSiteAnalytics ? getSiteLiveSummary(db, actor) : null,
  ]);
  const canTicketing = can(actor, "ticketing", "view");
  const canFinance = can(actor, "finance", "view");
  const canCreate = can(actor, "events", "create");
  const canArchive = can(actor, "archive", "view");
  const completedRatio = data.totalEvents > 0 ? Math.round((data.completedEvents / data.totalEvents) * 100) : 0;
  const emptySystem = data.totalEvents === 0 && past.rows.length === 0;

  const flow: FlowStep[] = [
    {
      title: "Tanımla",
      description: "Etkinliği, tarihini ve sanatçısını oluştur.",
      href: "/events/new",
      icon: <Plus aria-hidden="true" className="size-5" />,
      allowed: canCreate,
      tone: "blue",
    },
    {
      title: "Sınıfla",
      description: "Masaları kategorilere ayır, satışa açılacakları seç.",
      href: "/events",
      icon: <Tags aria-hidden="true" className="size-5" />,
      allowed: true,
      tone: "purple",
    },
    {
      title: "Fiyatla",
      description: "Giderleri gir, kesin bilet fiyatlarını belirle.",
      href: "/finance",
      icon: <Wallet aria-hidden="true" className="size-5" />,
      allowed: canFinance,
      tone: "amber",
    },
    {
      title: "Sat",
      description: "Satış sitesinde yayınla, siparişleri izle.",
      href: "/sales-site",
      icon: <Globe aria-hidden="true" className="size-5" />,
      allowed: canTicketing,
      tone: "emerald",
    },
    {
      title: "Arşivle",
      description: "Tamamlanan etkinliğin sonuçlarını ve raporunu incele.",
      href: "/archive",
      icon: <Archive aria-hidden="true" className="size-5" />,
      allowed: canArchive,
      tone: "cyan",
    },
  ];

  const stats: Stat[] = [
    {
      label: "Toplam Etkinlik",
      value: data.totalEvents,
      hint: "Tüm zamanlar",
      href: "/events",
      icon: <Calendar aria-hidden="true" className="size-5" />,
      tone: "blue",
    },
    {
      label: "Tamamlanan",
      value: data.completedEvents,
      hint: `%${completedRatio} tamamlandı`,
      href: "/events?tab=completed",
      icon: <CheckCircle2 aria-hidden="true" className="size-5" />,
      tone: "emerald",
    },
    {
      label: "Planlama Aşamasında",
      value: data.planningEvents,
      hint: "Alan düzeni ya da ekibi eksik",
      href: "/events?tab=planning",
      icon: <ClipboardList aria-hidden="true" className="size-5" />,
      tone: "amber",
    },
  ];

  const newEventButton = canCreate ? (
    <Link href="/events/new" className={cn(buttonVariants({ size: "sm" }), "gap-1.5 active:scale-[0.97]")}>
      <Plus aria-hidden="true" className="size-3.5" />
      Yeni Etkinlik
    </Link>
  ) : undefined;

  return (
    <div className="mx-auto w-full max-w-[1600px] space-y-5">
      <AutoRefresh />

      <section aria-labelledby="flow-heading" className={cn(panelClass, "space-y-4")}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 id="flow-heading" className={sectionTitleClass}>
            <span aria-hidden="true" className="size-1.5 rounded-full bg-blue-400" />
            Departman Akışı
          </h2>
          {newEventButton}
        </div>
        <ol className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
          {flow.map((step, index) => {
            const tone = TONES[step.tone];
            const content = (
              <>
                <span className="flex items-start justify-between gap-2">
                  <span className={cn("flex size-11 shrink-0 items-center justify-center rounded-xl", tone.iconBox)}>{step.icon}</span>
                  {step.allowed ? (
                    <ChevronRight
                      aria-hidden="true"
                      className="size-4 shrink-0 text-slate-500 transition-transform duration-200 ease-out-quint group-hover:translate-x-0.5 motion-reduce:transform-none"
                    />
                  ) : null}
                </span>
                <span className="mt-3 block text-base font-semibold text-white">
                  <span className="mr-1.5 text-slate-400 tabular-nums">{index + 1}.</span>
                  {step.title}
                </span>
                <span className="mt-1 block text-xs leading-relaxed text-slate-400">{step.description}</span>
              </>
            );
            return (
              <li key={step.title} className="min-w-0">
                {step.allowed ? (
                  <Link href={step.href} className={cn(cardClass, cardMotionClass, tone.surface, tone.hover)}>
                    {content}
                  </Link>
                ) : (
                  <div className={cn(cardClass, "border-slate-800 from-slate-800/30 via-slate-900/30 to-slate-900/30 opacity-60")}>{content}</div>
                )}
              </li>
            );
          })}
        </ol>
      </section>

      <section aria-label="Genel bakış" className="grid grid-cols-1 gap-3 sm:grid-cols-3 sm:gap-4">
        {stats.map((stat) => {
          const tone = TONES[stat.tone];
          return (
            <Link
              key={stat.label}
              href={stat.href}
              aria-label={`${stat.label}: ${stat.value}`}
              className={cn(cardClass, cardMotionClass, tone.surface, tone.hover)}
            >
              <span className="flex items-start justify-between gap-3">
                <span className="min-w-0">
                  <span className="block text-4xl font-semibold tracking-tight text-white tabular-nums">{stat.value}</span>
                  <span className="mt-1 block truncate text-xs font-medium tracking-wide text-slate-300 uppercase">{stat.label}</span>
                </span>
                <span className={cn("flex size-11 shrink-0 items-center justify-center rounded-xl", tone.iconBox)}>{stat.icon}</span>
              </span>
              <span className="mt-3 block text-xs text-slate-400">{stat.hint}</span>
            </Link>
          );
        })}
      </section>

      {siteLive && <LiveVisitorsCard initial={siteLive} />}

      {emptySystem ? (
        <EmptyState
          icon={<CalendarDays aria-hidden />}
          title="Henüz etkinlik yok"
          description="Akış ilk etkinliği tanımlamakla başlar. Etkinlik oluşturulduğunda planlama aşamasıyla birlikte etkinlik listesinde görünür."
          action={newEventButton}
        />
      ) : (
        <section aria-labelledby="past-heading" className={cn(panelClass, "space-y-3")}>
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
            <ul className="divide-y divide-slate-800 overflow-hidden rounded-xl border border-slate-700/60 bg-slate-950/40">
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
      )}

      <p className="flex items-center justify-center gap-2 pt-2 text-xs text-slate-500">
        <Timer aria-hidden="true" className="size-3.5" />
        Sayılar otomatik yenilenir
      </p>
    </div>
  );
}
