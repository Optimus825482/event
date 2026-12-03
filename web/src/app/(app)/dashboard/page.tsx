import { ClipboardList } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import { EmptyState } from "@/components/layout/empty-state";
import { PageHeader } from "@/components/layout/page-header";
import { ActionButton } from "@/components/ui/actions";
import { ENTITY_ICONS, STATUS_ICONS } from "@/components/ui/icons";
import { db } from "@/db/client";
import { cn } from "@/lib/utils";
import { requirePolicyActor } from "@/features/auth/permissions";
import { can } from "@/features/auth/policy";
import { inDepartment, isAdmin } from "@/features/auth/scope";
import { loadEventsDashboard } from "@/features/dashboard/queries";
import { AutoRefresh } from "@/features/realtime/components/auto-refresh";
import { LiveVisitorsCard } from "@/features/site-analytics/components/live-visitors-card";
import { getSiteLiveSummary } from "@/features/site-analytics/queries";

export const metadata: Metadata = { title: "MERIT ENTERTAINMENT | EventFlow" };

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

type Stat = { label: string; value: number; hint: string; href: string; icon: ReactNode; tone: Tone };

export default async function EventsDashboardPage() {
  const actor = await requirePolicyActor();
  // Satış sitesi ölçümü Entertainment'ın alanıdır; diğer görüntüleyenlere kart çizilmez.
  const canSiteAnalytics = can(actor, "events", "view") && (isAdmin(actor) || inDepartment(actor, "entertainment"));
  const [data, siteLive] = await Promise.all([
    loadEventsDashboard(),
    canSiteAnalytics ? getSiteLiveSummary(db, actor) : null,
  ]);
  const canCreate = can(actor, "events", "create");
  const completedRatio = data.totalEvents > 0 ? Math.round((data.completedEvents / data.totalEvents) * 100) : 0;

  const stats: Stat[] = [
    {
      label: "Toplam Etkinlik",
      value: data.totalEvents,
      hint: "Tüm zamanlar",
      href: "/events",
      icon: <ENTITY_ICONS.event aria-hidden="true" className="size-5" />,
      tone: "blue",
    },
    {
      label: "Tamamlanan",
      value: data.completedEvents,
      hint: `%${completedRatio} tamamlandı`,
      href: "/events?tab=completed",
      icon: <STATUS_ICONS.completed aria-hidden="true" className="size-5" />,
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
    <ActionButton action="create" size="sm" href="/events/new">
      Yeni Etkinlik
    </ActionButton>
  ) : undefined;

  return (
    <div className="mx-auto w-full max-w-[1600px] space-y-5">
      <AutoRefresh />

      <PageHeader
        title="Entertainment"
        icon={<ENTITY_ICONS.dashboard className="text-blue-400" />}
        actions={newEventButton}
        className="mb-0"
      />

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

      {data.totalEvents === 0 ? (
        <EmptyState
          icon={<ENTITY_ICONS.event aria-hidden />}
          title="Henüz etkinlik yok"
          description="Akış ilk etkinliği tanımlamakla başlar. Etkinlik oluşturulduğunda planlama aşamasıyla birlikte etkinlik listesinde görünür."
          action={newEventButton}
        />
      ) : null}

      <p className="flex items-center justify-center gap-2 pt-2 text-xs text-slate-500">
        <ENTITY_ICONS.time aria-hidden="true" className="size-3.5" />
        Sayılar otomatik yenilenir
      </p>
    </div>
  );
}
