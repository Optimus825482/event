import {
  ArrowRight,
  Calendar,
  CalendarCheck,
  CalendarDays,
  CheckCircle2,
  Clock,
  MapPin,
  Plus,
  Sparkles,
  Table,
  Timer,
  Users,
  Wallet,
} from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Countdown } from "@/components/dashboard/countdown";
import { EmptyState } from "@/components/layout/empty-state";
import { ModuleHero } from "@/components/layout/module-hero";
import { SummaryTile } from "@/components/layout/summary-tile";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { requirePolicyActor } from "@/features/auth/permissions";
import { can } from "@/features/auth/policy";
import { loadEventsDashboard } from "@/features/dashboard/queries";
import { AutoRefresh } from "@/features/realtime/components/auto-refresh";
import { APP_TIME_ZONE } from "@/lib/time-zone";

export const metadata: Metadata = { title: "MERIT ENTERTAINMENT | EventFlow" };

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

export default async function EventsDashboardPage() {
  const [actor, data] = await Promise.all([requirePolicyActor(), loadEventsDashboard()]);
  // Masa sınıflandırma/satış ve gider-fiyat işleri etkinlik bazında yürür.
  const canTicketing = can(actor, "ticketing", "view");
  const canFinance = can(actor, "finance", "view");
  const canCreate = can(actor, "events", "create");
  const completedRatio = data.totalEvents > 0 ? Math.round((data.completedEvents / data.totalEvents) * 100) : 0;

  return (
    <div className="mx-auto w-full max-w-6xl space-y-6">
      <AutoRefresh />

      <ModuleHero
        title="ENTERTAINMENT"
        accent="amber"
        icon={<Sparkles aria-hidden="true" className="size-6" />}
        action={
          canCreate ? (
            <Link href="/events/new" className={cn(buttonVariants(), "gap-2 shadow-lg shadow-slate-950/40 active:scale-[0.97]")}>
              <Plus aria-hidden="true" className="size-4" />
              Yeni Etkinlik
            </Link>
          ) : undefined
        }
      />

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

      <section aria-label="Yaklaşan etkinlikler" className="space-y-3">
        <div className="flex items-center justify-between gap-3">
          <h2 className="flex items-center gap-2 text-sm font-semibold tracking-wide text-slate-200 uppercase">
            <span aria-hidden="true" className="size-1.5 rounded-full bg-emerald-400" />
            Yaklaşan Etkinlikler
          </h2>
          <span className="rounded-full border border-slate-700 bg-slate-800/60 px-2.5 py-0.5 text-xs text-slate-300 tabular-nums">
            {data.upcoming.length}
          </span>
        </div>

        {data.upcoming.length === 0 ? (
          <EmptyState
            icon={<CalendarDays aria-hidden />}
            title="Yaklaşan etkinlik yok"
            description="Yerleşimi ve ekibi hazır bir etkinlik planlandığında burada listelenir."
            action={
              canCreate ? (
                <Link href="/events/new" className={cn(buttonVariants({ variant: "outline", size: "sm" }), "gap-2 border-slate-600")}>
                  <Plus aria-hidden="true" className="size-4" />
                  İlk etkinliği oluştur
                </Link>
              ) : undefined
            }
          />
        ) : (
          data.upcoming.map((event) => (
            <article
              key={event.id}
              className="flex min-w-0 flex-wrap items-center gap-4 rounded-xl border border-emerald-500/25 bg-linear-to-r from-emerald-600/10 via-teal-600/5 to-transparent px-4 py-3.5 transition-colors duration-200 ease-out-quint hover:border-emerald-400/40"
            >
              <div className="flex size-12 shrink-0 flex-col items-center justify-center rounded-lg bg-emerald-500/15 ring-1 ring-emerald-400/25">
                <span className="text-lg leading-none font-bold text-emerald-300 tabular-nums">{dayFormat.format(event.startsAt)}</span>
                <span className="mt-0.5 text-[10px] font-medium tracking-wider text-emerald-400/80 uppercase">
                  {monthFormat.format(event.startsAt)}
                </span>
              </div>
              <div className="min-w-0 flex-1">
                <h3 className="truncate text-sm font-semibold text-white">{event.name}</h3>
                <p className="mt-0.5 flex items-center gap-1 truncate text-xs text-slate-400">
                  <Clock aria-hidden="true" className="size-3 shrink-0" />
                  {dateFormat.format(event.startsAt)}
                </p>
              </div>
              <Countdown target={event.startsAt.toISOString()} />
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1 rounded-md border border-emerald-500/25 bg-emerald-500/10 px-2 py-0.5 text-[11px] font-medium whitespace-nowrap text-emerald-300">
                  <MapPin aria-hidden="true" className="size-3" />
                  Yerleşim
                </span>
                <span className="inline-flex items-center gap-1 rounded-md border border-purple-500/25 bg-purple-500/10 px-2 py-0.5 text-[11px] font-medium whitespace-nowrap text-purple-300">
                  <Users aria-hidden="true" className="size-3" />
                  Ekip
                </span>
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
                <Link href={`/events/${event.id}`} aria-label={`${event.name} detayları`} className={buttonVariants({ size: "sm" })}>
                  Detaylar
                  <ArrowRight aria-hidden="true" className="ml-1 size-3" />
                </Link>
              </div>
            </article>
          ))
        )}
      </section>

      <p className="flex items-center justify-center gap-2 pt-2 text-xs text-slate-500">
        <Timer aria-hidden="true" className="size-3.5" />
        Liste ve sayılar otomatik yenilenir
      </p>
    </div>
  );
}
