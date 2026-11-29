import {
  Archive,
  ArrowRight,
  BarChart3,
  Calendar,
  CalendarCheck,
  CalendarDays,
  CheckCircle2,
  MapPin,
  Sparkles,
  Table,
  Ticket,
  Timer,
  Users,
  Wallet,
} from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Countdown } from "@/components/dashboard/countdown";
import { EmptyState } from "@/components/layout/empty-state";
import { StatCard } from "@/components/layout/stat-card";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { requirePolicyActor } from "@/features/auth/permissions";
import { can } from "@/features/auth/policy";
import { loadEventsDashboard } from "@/features/dashboard/queries";
import { AutoRefresh } from "@/features/realtime/components/auto-refresh";
import { APP_TIME_ZONE } from "@/lib/time-zone";

export const metadata: Metadata = { title: "Entertainment Panosu | EventFlow" };

const dateFormat = new Intl.DateTimeFormat("tr-TR", {
  day: "numeric",
  month: "long",
  hour: "2-digit",
  minute: "2-digit",
  timeZone: APP_TIME_ZONE,
});

const linkClass = cn(buttonVariants({ variant: "outline", size: "sm" }), "border-slate-600 bg-transparent");

export default async function EventsDashboardPage() {
  const [actor, data] = await Promise.all([requirePolicyActor(), loadEventsDashboard()]);
  // Masa sınıflandırma/satış ve gider-fiyat işleri etkinlik bazında yürür.
  const canTicketing = can(actor, "ticketing", "view");
  const canFinance = can(actor, "finance", "view");

  return (
    <div className="mx-auto w-full max-w-6xl space-y-6">
      <AutoRefresh />
      <div className="py-4 text-center">
        <h1 className="flex flex-wrap items-center justify-center gap-2 text-2xl font-bold text-white">
          <Sparkles aria-hidden="true" className="h-6 w-6 text-amber-400" />
          Entertainment Panosu
        </h1>
        <p className="mt-1 text-slate-400">Etkinlik, satış ve arşiv yönetimi</p>
      </div>

      <section aria-label="Yaklaşan etkinlikler" className="space-y-3">
        {data.upcoming.length === 0 ? (
          <EmptyState
            icon={<CalendarDays aria-hidden />}
            title="Yaklaşan etkinlik yok"
            description="Yerleşimi ve ekibi hazır bir etkinlik planlandığında burada listelenir."
          />
        ) : (
          data.upcoming.map((event) => (
            <article
              key={event.id}
              className="flex min-w-0 flex-wrap items-center justify-between gap-4 rounded-xl border border-emerald-500/30 bg-linear-to-r from-emerald-600/10 via-teal-600/10 to-cyan-600/10 px-4 py-3"
            >
              <div className="flex min-w-0 flex-1 items-center gap-3">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-emerald-500/20">
                  <Timer aria-hidden="true" className="h-5 w-5 text-emerald-400" />
                </div>
                <div className="min-w-0">
                  <h2 className="truncate text-sm font-semibold text-white">{event.name}</h2>
                  <p className="truncate text-xs text-slate-400">{dateFormat.format(event.startsAt)}</p>
                </div>
              </div>
              <Countdown target={event.startsAt.toISOString()} />
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1 whitespace-nowrap rounded-full border border-green-500/30 bg-green-500/20 px-2 py-0.5 text-xs text-green-400">
                  <MapPin aria-hidden="true" className="h-3 w-3" />
                  Yerleşim
                </span>
                <span className="inline-flex items-center gap-1 whitespace-nowrap rounded-full border border-purple-500/30 bg-purple-500/20 px-2 py-0.5 text-xs text-purple-400">
                  <Users aria-hidden="true" className="h-3 w-3" />
                  Ekip
                </span>
                {canTicketing && (
                  <Link
                    href={`/events/${event.id}/tables`}
                    aria-label={`${event.name} masalar ve satış`}
                    className={linkClass}
                  >
                    <Table aria-hidden="true" className="mr-1 h-3 w-3" />
                    Masalar ve Satış
                  </Link>
                )}
                {canFinance && (
                  <Link
                    href={`/events/${event.id}/finance`}
                    aria-label={`${event.name} finans`}
                    className={linkClass}
                  >
                    <Wallet aria-hidden="true" className="mr-1 h-3 w-3" />
                    Finans
                  </Link>
                )}
                <Link href={`/events/${event.id}`} aria-label={`${event.name} detayları`} className={buttonVariants({ size: "sm" })}>
                  Detaylar
                  <ArrowRight aria-hidden="true" className="ml-1 h-3 w-3" />
                </Link>
              </div>
            </article>
          ))
        )}
      </section>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <StatCard label="Toplam Etkinlik" value={data.totalEvents} tone="blue" icon={<Calendar aria-hidden="true" className="h-6 w-6" />} />
        <StatCard label="Tamamlanan" value={data.completedEvents} tone="emerald" icon={<CheckCircle2 aria-hidden="true" className="h-6 w-6" />} />
        <StatCard label="Yaklaşan" value={data.upcomingEvents} tone="amber" icon={<CalendarCheck aria-hidden="true" className="h-6 w-6" />} />
      </div>

      <nav aria-label="Hızlı erişim" className="flex flex-wrap items-center justify-center gap-3 rounded-xl border border-slate-700 bg-slate-800/30 p-4">
        {can(actor, "events", "create") && (
          <Link href="/events/new" className={cn(buttonVariants({ variant: "outline" }), "border-blue-500/30 text-blue-400 hover:bg-blue-500/10")}>
            <Calendar aria-hidden="true" className="mr-2 h-4 w-4" />
            Yeni Etkinlik
          </Link>
        )}
        {can(actor, "events", "view") && (
          <Link href="/events" className={cn(buttonVariants({ variant: "outline" }), "border-emerald-500/30 text-emerald-400 hover:bg-emerald-500/10")}>
            <CalendarDays aria-hidden="true" className="mr-2 h-4 w-4" />
            Etkinlikler
          </Link>
        )}
        {can(actor, "events", "view") && (
          <Link href="/sales-site" className={cn(buttonVariants({ variant: "outline" }), "border-purple-500/30 text-purple-400 hover:bg-purple-500/10")}>
            <Ticket aria-hidden="true" className="mr-2 h-4 w-4" />
            Satış Sitesi
          </Link>
        )}
        {can(actor, "archive", "view") && (
          <Link href="/archive" className={cn(buttonVariants({ variant: "outline" }), "border-amber-500/30 text-amber-400 hover:bg-amber-500/10")}>
            <Archive aria-hidden="true" className="mr-2 h-4 w-4" />
            Arşiv
          </Link>
        )}
        {can(actor, "archive", "view") && (
          <Link href="/reports" className={cn(buttonVariants({ variant: "outline" }), "border-cyan-500/30 text-cyan-400 hover:bg-cyan-500/10")}>
            <BarChart3 aria-hidden="true" className="mr-2 h-4 w-4" />
            Raporlar
          </Link>
        )}
      </nav>
    </div>
  );
}
