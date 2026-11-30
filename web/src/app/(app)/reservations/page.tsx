import { Calendar, Clock, History, Search, Ticket, UserCheck } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { EmptyState } from "@/components/layout/empty-state";
import { PageHeader } from "@/components/layout/page-header";
import { StatCard } from "@/components/layout/stat-card";
import { buttonVariants } from "@/components/ui/button";
import { can } from "@/features/auth/policy";
import { ReservationEventCard } from "@/features/reservations/components/event-card";
import { ReservationsHero } from "@/features/reservations/components/reservations-hero";
import { loadReservationDashboard } from "@/features/reservations/queries";

export const metadata: Metadata = { title: "Rezervasyonlar | EventFlow" };

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

const first = (value: string | string[] | undefined) =>
  Array.isArray(value) ? value[0] : value;

const TABS = [
  { scope: "upcoming", label: "Yaklaşan", href: "/reservations" },
  { scope: "past", label: "Geçmiş", href: "/reservations?tab=past" },
] as const;

export default async function ReservationsDashboardPage({
  searchParams,
}: {
  searchParams: SearchParams;
}) {
  const sp = await searchParams;
  const { actor, search, scope, items, todayCount } = await loadReservationDashboard({
    search: first(sp.search),
    tab: first(sp.tab),
  });
  const past = scope === "past";
  // Hero yalnızca "Yaklaşan" sekmesinde ve arama yokken en yakın etkinliği öne çıkarır.
  const next = past || search ? undefined : items[0];
  const listed = next ? items.slice(1) : items;
  const showList = past || Boolean(search) || items.length > 1;
  const basePath = past ? "/reservations?tab=past" : "/reservations";

  return (
    <div className="mx-auto max-w-6xl space-y-6 pb-8 md:space-y-8">
      <PageHeader
        title="Rezervasyonlar"
        description="Rezervasyonlarını yönetmek için bir etkinlik seçin."
        icon={<Ticket className="size-8 text-purple-400" />}
      />

      <nav aria-label="Etkinlik dönemi" className="flex gap-2">
        {TABS.map((tab) => {
          const active = tab.scope === scope;
          return (
            <Link
              key={tab.scope}
              href={tab.href}
              aria-current={active ? "page" : undefined}
              className={buttonVariants({
                variant: active ? "default" : "outline",
                className: active ? "h-11 bg-purple-600 text-white hover:bg-purple-500" : "h-11",
              })}
            >
              {tab.label}
            </Link>
          );
        })}
      </nav>

      {past ? null : next ? (
        <ReservationsHero
          event={next}
          canCheckIn={can(actor, "check_in", "view")}
        />
      ) : search ? null : (
        <EmptyState
          icon={<Calendar />}
          title="Yaklaşan etkinlik bulunmuyor"
          description="Entertainment bir etkinlik tanımladığında burada görünür. Önceki etkinlikler Geçmiş sekmesindedir."
        />
      )}

      {past ? null : (
        <div className="grid grid-cols-2 gap-4 md:grid-cols-3">
          <StatCard
            tone="purple"
            icon={<Calendar className="size-5" />}
            value={items.length}
            label="Yaklaşan Etkinlik"
          />
          <StatCard
            tone="amber"
            icon={<Clock className="size-5" />}
            value={todayCount}
            label="Bugün"
          />
          <StatCard
            tone="emerald"
            icon={<UserCheck className="size-5" />}
            value={items[0]?.checkedInCount ?? 0}
            label="Check-in"
            className="col-span-2 md:col-span-1"
          />
        </div>
      )}

      {showList ? (
        <section className="space-y-4" aria-labelledby="all-events">
          <div className="flex items-center justify-between px-1">
            <h2
              id="all-events"
              className="text-base font-semibold tracking-wide text-white md:text-lg"
            >
              {past ? "Geçmiş Etkinlikler" : "Tüm Yaklaşan Etkinlikler"}
            </h2>
            <span className="rounded-full border border-purple-500/30 px-3 py-1 text-sm text-purple-300 tabular-nums">
              {items.length}
            </span>
          </div>

          <form className="flex flex-wrap gap-2" role="search">
            {past ? <input type="hidden" name="tab" value="past" /> : null}
            <div className="relative min-w-0 flex-1 basis-56">
              <Search
                className="absolute left-4 top-1/2 size-5 -translate-y-1/2 text-slate-500"
                aria-hidden
              />
              <input
                name="search"
                defaultValue={search ?? ""}
                placeholder="Etkinlik ara..."
                aria-label="Etkinlik ara"
                className="h-12 w-full rounded-2xl border border-slate-700/50 bg-slate-800/50 pl-12 pr-4 text-base text-white placeholder:text-slate-500 focus:border-purple-500/50 focus:outline-none focus:ring-2 focus:ring-purple-500/20"
              />
            </div>
            <button
              type="submit"
              className={buttonVariants({
                variant: "outline",
                className: "h-12",
              })}
            >
              Ara
            </button>
            {search ? (
              <Link href={basePath} className={buttonVariants({ variant: "ghost", className: "h-12" })}>
                Temizle
              </Link>
            ) : null}
          </form>

          {listed.length === 0 ? (
            <EmptyState
              icon={past ? <History /> : <Calendar />}
              title={
                search
                  ? "Aramaya uyan etkinlik bulunamadı"
                  : past
                    ? "Geçmiş etkinlik bulunmuyor"
                    : "Yaklaşan etkinlik bulunmuyor"
              }
              description={
                search
                  ? "Yazımı kontrol edin ya da aramayı temizleyin."
                  : past
                    ? "Tarihi geçen etkinlikler burada listelenir; rezervasyon listelerine buradan ulaşılır."
                    : undefined
              }
            />
          ) : (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              {listed.map((event) => (
                <ReservationEventCard key={event.id} event={event} />
              ))}
            </div>
          )}
        </section>
      ) : null}
    </div>
  );
}
