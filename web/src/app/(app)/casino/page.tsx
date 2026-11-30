import { ArrowRight, CalendarDays, FileText, LayoutGrid, Ticket, UserCheck, UserRound, Users } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { EmptyState } from "@/components/layout/empty-state";
import { ModuleHero } from "@/components/layout/module-hero";
import { SummaryTile } from "@/components/layout/summary-tile";
import { buttonVariants } from "@/components/ui/button";
import { db } from "@/db/client";
import { requirePolicyActor } from "@/features/auth/permissions";
import { can } from "@/features/auth/policy";
import { getCasinoDashboard } from "@/features/casino/dashboard";
import { getEventsDashboard } from "@/features/dashboard/service";
import { AutoRefresh } from "@/features/realtime/components/auto-refresh";
import { SeatGuestButton } from "@/features/reservations/components/seat-guest-button";
import { APP_TIME_ZONE } from "@/lib/time-zone";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "MERIT CASINO | EventFlow" };

const dateFormat = new Intl.DateTimeFormat("tr-TR", {
  day: "numeric",
  month: "long",
  hour: "2-digit",
  minute: "2-digit",
  timeZone: APP_TIME_ZONE,
});

const linkClass = cn(buttonVariants({ variant: "outline", size: "sm" }), "border-slate-600 bg-transparent");

/** Casino panosu: rezervasyon/müşteri özeti, yaklaşan etkinlikler ve masa tahsisi kısayolları. */
export default async function CasinoDashboardPage() {
  const actor = await requirePolicyActor();
  // Etkinlik verisi yalnızca `events:view` olanlara yüklenir; diğerlerinde kart ve liste gizlenir.
  const seeEvents = can(actor, "events", "view");
  const [data, events] = await Promise.all([
    getCasinoDashboard(db, actor),
    seeEvents ? getEventsDashboard(db, actor) : Promise.resolve(null),
  ]);
  const canReservations = can(actor, "reservations", "view");

  return (
    <div className="mx-auto w-full max-w-6xl space-y-6">
      <AutoRefresh />
      <ModuleHero title="CASINO" accent="purple" icon={<Ticket aria-hidden="true" className="size-6" />} />

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        {events && (
          <SummaryTile
            label="Yaklaşan Etkinlik"
            value={events.upcomingEvents}
            tone="purple"
            hint="Planlanan etkinlikler"
            icon={<CalendarDays aria-hidden="true" className="size-5" />}
          />
        )}
        <SummaryTile
          label="Toplam Rezervasyon"
          value={data.reservationCount}
          tone="emerald"
          hint="Tüm zamanlar"
          icon={<Ticket aria-hidden="true" className="size-5" />}
        />
        {data.customerCount !== null && (
          <SummaryTile
            label="Müşteri Kaydı"
            value={data.customerCount}
            tone="amber"
            hint="Kayıtlı casino misafirleri"
            icon={<UserRound aria-hidden="true" className="size-5" />}
          />
        )}
      </div>

      {data.releasableTables > 0 && (
        <section
          aria-label="Serbest bırakılabilir masalar"
          className="flex min-w-0 flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-500/30 bg-amber-500/10 p-4"
        >
          <div className="min-w-0">
            <p className="font-medium text-amber-300">Serbest bırakılabilir {data.releasableTables} masa</p>
            <p className="text-sm text-slate-400">
              Casino&apos;ya ayrılmış ve rezervasyonu olmayan masalar. İstediğiniz zaman serbest bırakabilirsiniz.
            </p>
          </div>
          <Link href="/reservations" className={linkClass}>
            <LayoutGrid aria-hidden className="size-4" />
            Masa tahsisi
          </Link>
        </section>
      )}

      {data.releasable.length > 0 && (
        <section aria-label="Bırakılabilir masalar" className="space-y-3">
          <h2 className="flex items-center gap-2 text-sm font-semibold tracking-wide text-slate-200 uppercase">
            <LayoutGrid aria-hidden="true" className="h-4 w-4 text-amber-400" />
            Bırakılabilir Masalar
          </h2>
          {data.releasable.map((item) => (
            <article
              key={item.eventId}
              className="flex min-w-0 flex-wrap items-start justify-between gap-3 rounded-xl border border-slate-700/70 bg-slate-900/60 transition-colors duration-200 ease-out-quint hover:border-slate-500/70 px-4 py-3"
            >
              <div className="min-w-0 flex-1 space-y-2">
                <div className="min-w-0">
                  <h3 className="truncate text-sm font-semibold text-white">{item.eventName}</h3>
                  <p className="truncate text-xs text-slate-400">{dateFormat.format(new Date(item.startsAt))}</p>
                </div>
                <ul aria-label={`${item.eventName} bırakılabilir masaları`} className="flex min-w-0 flex-wrap gap-1.5">
                  {item.tables.map((label) => (
                    <li
                      key={label}
                      className="max-w-28 truncate rounded-md border border-amber-500/30 bg-amber-500/10 px-2 py-0.5 text-xs text-amber-300"
                    >
                      {label}
                    </li>
                  ))}
                </ul>
              </div>
              <Link
                href={`/reservations/${item.eventId}/allocation`}
                aria-label={`${item.eventName} masa tahsisi`}
                className={linkClass}
              >
                <LayoutGrid aria-hidden className="size-4" />
                Masa tahsisi
              </Link>
            </article>
          ))}
        </section>
      )}

      {data.awaitingSeating.length > 0 && (
        <section aria-label="Karşılama" className="space-y-3">
          <h2 className="flex items-center gap-2 text-sm font-semibold tracking-wide text-slate-200 uppercase">
            <UserCheck aria-hidden="true" className="h-4 w-4 text-emerald-400" />
            Karşılama
          </h2>
          {data.awaitingSeating.map((item) => (
            <article key={item.eventId} className="min-w-0 rounded-xl border border-slate-700/70 bg-slate-900/60 transition-colors duration-200 ease-out-quint hover:border-slate-500/70 px-4 py-3">
              <div className="min-w-0">
                <h3 className="truncate text-sm font-semibold text-white">{item.eventName}</h3>
                <p className="truncate text-xs text-slate-400">{dateFormat.format(new Date(item.startsAt))}</p>
              </div>
              <ul aria-label={`${item.eventName} karşılanmayı bekleyen misafirler`} className="mt-2 divide-y divide-slate-700/60">
                {item.rows.map((row) => (
                  <li
                    key={row.reservationId}
                    className="flex min-w-0 flex-wrap items-center justify-between gap-3 py-2"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium text-white">{row.guestName ?? "Misafir"}</p>
                      <p className="truncate text-xs text-slate-400">
                        {row.tableLabel}
                        {row.checkedInAt ? ` · Giriş ${dateFormat.format(new Date(row.checkedInAt))}` : ""}
                      </p>
                    </div>
                    <SeatGuestButton
                      eventId={item.eventId}
                      reservationId={row.reservationId}
                      size="sm"
                      ariaLabel={`${row.guestName ?? "Misafir"} masaya ulaştır`}
                    />
                  </li>
                ))}
              </ul>
            </article>
          ))}
        </section>
      )}

      {events && (
        <section aria-label="Yaklaşan etkinlikler" className="space-y-3">
          <h2 className="flex items-center gap-2 text-sm font-semibold tracking-wide text-slate-200 uppercase">
            <CalendarDays aria-hidden="true" className="h-4 w-4 text-purple-400" />
            Yaklaşan Etkinlikler
          </h2>
          {events.upcoming.length === 0 ? (
            <EmptyState
              icon={<CalendarDays aria-hidden />}
              title="Yaklaşan etkinlik yok"
              description="Yerleşimi ve ekibi hazır bir etkinlik planlandığında burada listelenir."
            />
          ) : (
            events.upcoming.map((event) => (
              <article
                key={event.id}
                className="flex min-w-0 flex-wrap items-center justify-between gap-4 rounded-xl border border-slate-700/70 bg-slate-900/60 transition-colors duration-200 ease-out-quint hover:border-slate-500/70 px-4 py-3"
              >
                <div className="flex min-w-0 flex-1 items-center gap-3">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-purple-500/20">
                    <Ticket aria-hidden="true" className="h-5 w-5 text-purple-400" />
                  </div>
                  <div className="min-w-0">
                    <h3 className="truncate text-sm font-semibold text-white">{event.name}</h3>
                    <p className="truncate text-xs text-slate-400">{dateFormat.format(event.startsAt)}</p>
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {canReservations && (
                    <>
                      <Link
                        href={`/reservations/${event.id}`}
                        aria-label={`${event.name} rezervasyonları`}
                        className={linkClass}
                      >
                        <Users aria-hidden className="size-4" />
                        Rezervasyonlar
                      </Link>
                      <Link
                        href={`/reservations/${event.id}/allocation`}
                        aria-label={`${event.name} masa tahsisi`}
                        className={linkClass}
                      >
                        <LayoutGrid aria-hidden className="size-4" />
                        Masa Tahsisi
                      </Link>
                      <a
                        href={`/api/reports/organization/${event.id}/pdf?departman=casino`}
                        aria-label={`${event.name} Casino raporu (PDF)`}
                        className={linkClass}
                      >
                        <FileText aria-hidden className="size-4" />
                        Rapor indir
                      </a>
                      <Link
                        href={`/reservations/${event.id}`}
                        aria-label={`${event.name} detayları`}
                        className={buttonVariants({ size: "sm" })}
                      >
                        Detaylar
                        <ArrowRight aria-hidden="true" className="ml-1 h-3 w-3" />
                      </Link>
                    </>
                  )}
                </div>
              </article>
            ))
          )}
        </section>
      )}
    </div>
  );
}
