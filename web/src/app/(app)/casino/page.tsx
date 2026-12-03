import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import { EmptyState } from "@/components/layout/empty-state";
import { SectionHeading } from "@/components/layout/section-heading";
import { SummaryTile } from "@/components/layout/summary-tile";
import { ActionButton, actionLinkClass } from "@/components/ui/actions";
import { NavIcon } from "@/components/layout/nav-icons";
import { PageHeader } from "@/components/layout/page-header";
import { ACTION_ICONS, ENTITY_ICONS, SECTION_ICONS } from "@/components/ui/icons";
import { DataTableToolbar, SimpleDataTable } from "@/components/ui/data-table";
import { SURFACE, SURFACE_INTERACTIVE } from "@/components/ui/surface";
import { db } from "@/db/client";
import { requirePolicyActor } from "@/features/auth/permissions";
import { can } from "@/features/auth/policy";
import { getCasinoDashboard, getCasinoEventCounts, type CasinoEventCounts } from "@/features/casino/dashboard";
import { listDepartmentEvents } from "@/features/events/department-list";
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

const linkClass = actionLinkClass("open", { size: "sm" });

/** Casino iş akışı: her adım ilgili ekrana götürür. */
const FLOW_STEPS: { title: string; description: string; href: string; icon: ReactNode }[] = [
  {
    title: "Ayır",
    description: "Etkinlikte Casino'ya ayrılan masaları görün, kullanılmayacak olanı bırakın.",
    href: "/reservations",
    icon: <SECTION_ICONS.cards aria-hidden className="size-4" />,
  },
  {
    title: "Rezerve et",
    description: "Ayrılan masalara misafir rezervasyonu girin ya da Excel'den içe aktarın.",
    href: "/reservations",
    icon: <ENTITY_ICONS.reservation aria-hidden className="size-4" />,
  },
  {
    title: "Karşıla",
    description: "Kapıda misafiri ad, telefon ya da kodla bulun ve masasına ulaştırın.",
    href: "/casino/host",
    icon: <ENTITY_ICONS.checkIn aria-hidden className="size-4" />,
  },
  {
    title: "Raporla",
    description: "Etkinlik sonunda antetli Casino raporunu PDF olarak indirin.",
    href: "/casino/reports",
    icon: <ENTITY_ICONS.report aria-hidden className="size-4" />,
  },
];

const NO_COUNTS: CasinoEventCounts = { casinoTables: 0, activeReservations: 0, releasableTables: 0 };

function Count({ label, value, tone }: { label: string; value: number; tone?: string }) {
  return (
    <div className="flex min-w-0 flex-col-reverse">
      <dt className="truncate text-xs text-slate-400">{label}</dt>
      <dd className={cn("text-lg leading-tight font-semibold text-white tabular-nums", tone)}>{value}</dd>
    </div>
  );
}

/** Casino panosu: iş akışı, etkinlik bazında masa/rezervasyon sayıları, bırakılabilir masalar ve karşılama. */
export default async function CasinoDashboardPage() {
  const actor = await requirePolicyActor();
  // Etkinlik verisi yalnızca `events:view` olanlara yüklenir; diğerlerinde kart ve liste gizlenir.
  const seeEvents = can(actor, "events", "view");
  const [data, upcoming] = await Promise.all([
    getCasinoDashboard(db, actor),
    seeEvents ? listDepartmentEvents(db, actor, { scope: "upcoming" }) : Promise.resolve(null),
  ]);
  const counts = upcoming
    ? await getCasinoEventCounts(
        db,
        actor,
        upcoming.rows.map((event) => event.id),
      )
    : null;
  const upcomingActive = counts ? [...counts.values()].reduce((sum, row) => sum + row.activeReservations, 0) : null;
  const canReservations = can(actor, "reservations", "view");
  const canSeat = can(actor, "reservations", "edit");
  // Tek etkinlikte doğrudan o etkinliğin tahsis sayfası; birden çoksa aşağıdaki etkinlik listesi.
  const [onlyReleasable] = data.releasable.length === 1 ? data.releasable : [];
  const releasableHref = onlyReleasable ? `/reservations/${onlyReleasable.eventId}/allocation` : "#birakilabilir-masalar";

  return (
    <div className="mx-auto w-full max-w-[1600px] space-y-6">
      <AutoRefresh />
      <PageHeader
        className="mb-0"
        title="Casino Panosu"
        description="Yaklaşan etkinlikler, rezervasyonlar ve bırakılabilir masalar tek bakışta."
        icon={<NavIcon name="layout-dashboard" className="text-purple-400" />}
      />

      <nav aria-label="Casino iş akışı">
        <ol className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {FLOW_STEPS.map((step, index) => (
            <li key={step.title} className="min-w-0">
              <Link href={step.href} className={cn(SURFACE_INTERACTIVE, "group flex h-full min-w-0 items-start gap-3 p-4")}>
                <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-purple-500/15 text-purple-300 ring-1 ring-purple-400/25">
                  {step.icon}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="flex items-center gap-2 text-sm font-semibold text-white">
                    <span className="text-xs font-medium text-purple-300 tabular-nums">{index + 1}</span>
                    {step.title}
                  </span>
                  <span className="mt-1 block text-xs leading-relaxed text-slate-400">{step.description}</span>
                </span>
                <ACTION_ICONS.next
                  aria-hidden
                  className="mt-0.5 size-4 shrink-0 text-slate-500 transition-colors duration-200 ease-out-quint group-hover:text-purple-300"
                />
              </Link>
            </li>
          ))}
        </ol>
      </nav>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        {upcoming && (
          <SummaryTile
            label="Yaklaşan Etkinlik"
            value={upcoming.truncated ? `${upcoming.rows.length}+` : upcoming.rows.length}
            tone="purple"
            hint="Bugün ve sonrası"
            icon={<ENTITY_ICONS.event aria-hidden="true" className="size-5" />}
          />
        )}
        {upcomingActive !== null ? (
          <SummaryTile
            label="Aktif Rezervasyon"
            value={upcomingActive}
            tone="emerald"
            hint="Yaklaşan etkinliklerde"
            icon={<ENTITY_ICONS.reservation aria-hidden="true" className="size-5" />}
          />
        ) : (
          <SummaryTile
            label="Toplam Rezervasyon"
            value={data.reservationCount}
            tone="emerald"
            hint="Tüm zamanlar"
            icon={<ENTITY_ICONS.reservation aria-hidden="true" className="size-5" />}
          />
        )}
        {data.customerCount !== null && (
          <SummaryTile
            label="Misafir Kaydı"
            value={data.customerCount}
            tone="amber"
            hint="Kayıtlı casino misafirleri"
            icon={<ENTITY_ICONS.guest aria-hidden="true" className="size-5" />}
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
          <Link href={releasableHref} className={linkClass}>
            <SECTION_ICONS.cards aria-hidden className="size-4" />
            {onlyReleasable ? "Masa tahsisi" : "Etkinlikleri gör"}
          </Link>
        </section>
      )}

      {data.releasable.length > 0 && (
        <section id="birakilabilir-masalar" aria-label="Bırakılabilir masalar" className="scroll-mt-24 space-y-3">
          <SectionHeading title="Bırakılabilir Masalar" icon={<ENTITY_ICONS.table className="text-amber-400" />} />
          {data.releasable.map((item) => (
            <article key={item.eventId} className={cn(SURFACE, "flex min-w-0 flex-wrap items-start justify-between gap-3 px-4 py-3")}>
              <div className="min-w-0 flex-1 space-y-2">
                <div className="min-w-0">
                  <h3 className="truncate text-sm font-semibold text-white" title={item.eventName}>{item.eventName}</h3>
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
                <SECTION_ICONS.cards aria-hidden className="size-4" />
                Masa tahsisi
              </Link>
            </article>
          ))}
        </section>
      )}

      {canReservations && (
        <section aria-label="Karşılama" className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <SectionHeading
              title="Karşılama"
              icon={<ENTITY_ICONS.guest className="text-emerald-400" />}
              className="w-full sm:items-center"
              actions={
                <Link href="/casino/host" className={linkClass}>
                  Tümünü aç
                  <ACTION_ICONS.next aria-hidden className="size-4" />
                </Link>
              }
            />
          </div>
          {data.awaitingSeating.length === 0 ? (
            <EmptyState
              icon={<ENTITY_ICONS.guest aria-hidden />}
              title="Şu an masasına ulaştırılmayı bekleyen misafir yok"
              description="Giriş yapan misafirler burada listelenir."
            />
          ) : (
            data.awaitingSeating.map((item) => (
              <SimpleDataTable
                key={item.eventId}
                label={`${item.eventName} karşılanmayı bekleyen misafirler`}
                toolbar={
                  <DataTableToolbar
                    title={<span title={item.eventName}>{item.eventName}</span>}
                    icon={<ENTITY_ICONS.guest />}
                    count={item.rows.length}
                    description={dateFormat.format(new Date(item.startsAt))}
                  />
                }
                minWidth={420}
                columns={[
                  { key: "guest", header: "Misafir", cell: (row) => row.guestName ?? "Misafir" },
                  { key: "table", header: "Masa", cell: (row) => row.tableLabel },
                  {
                    key: "checkedIn",
                    header: "Giriş",
                    muted: true,
                    hideBelow: "sm",
                    cell: (row) => (row.checkedInAt ? dateFormat.format(new Date(row.checkedInAt)) : "—"),
                  },
                ]}
                rows={item.rows}
                rowKey="reservationId"
                actionsLabel="Masaya ulaştır"
                actions={
                  canSeat
                    ? (row) => (
                        <SeatGuestButton
                          eventId={item.eventId}
                          reservationId={row.reservationId}
                          size="sm"
                          ariaLabel={`${row.guestName ?? "Misafir"} masaya ulaştır`}
                        />
                      )
                    : undefined
                }
              />
            ))
          )}
        </section>
      )}

      {upcoming && (
        <section aria-label="Yaklaşan etkinlikler" className="space-y-3">
          <SectionHeading title="Yaklaşan Etkinlikler" icon={<ENTITY_ICONS.event className="text-purple-400" />} />
          {upcoming.rows.length === 0 ? (
            <EmptyState
              icon={<ENTITY_ICONS.event aria-hidden />}
              title="Yaklaşan etkinlik yok"
              description="Entertainment bir etkinlik tanımladığında burada listelenir; masa ayırma ve rezervasyon o zaman başlar."
            />
          ) : (
            upcoming.rows.map((event) => {
              const row = counts?.get(event.id) ?? NO_COUNTS;
              const hasLayout = event.tableCount > 0;
              return (
                <article key={event.id} className={cn(SURFACE, "flex min-w-0 flex-wrap items-center justify-between gap-4 px-4 py-3")}>
                  <div className="flex min-w-0 flex-1 basis-56 items-center gap-3">
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-purple-500/20">
                      <ENTITY_ICONS.event aria-hidden="true" className="h-5 w-5 text-purple-400" />
                    </div>
                    <div className="min-w-0">
                      <h3 className="truncate text-sm font-semibold text-white" title={event.name}>{event.name}</h3>
                      <p className="truncate text-xs text-slate-400">{dateFormat.format(event.startsAt)}</p>
                      {hasLayout ? null : <p className="mt-0.5 text-xs text-amber-300">Salon yerleşimi bekleniyor</p>}
                    </div>
                  </div>
                  <dl aria-label={`${event.name} Casino sayıları`} className="grid shrink-0 grid-cols-3 gap-x-5 gap-y-1">
                    <Count label="Ayrılan masa" value={row.casinoTables} />
                    <Count label="Aktif rezervasyon" value={row.activeReservations} />
                    <Count
                      label="Rezervasyonsuz"
                      value={row.releasableTables}
                      tone={row.releasableTables > 0 ? "text-amber-300" : undefined}
                    />
                  </dl>
                  {canReservations && (
                    <div className="flex flex-wrap items-center gap-2">
                      <Link href={`/reservations/${event.id}`} aria-label={`${event.name} rezervasyonları`} className={linkClass}>
                        <ENTITY_ICONS.reservation aria-hidden className="size-4" />
                        Rezervasyonlar
                      </Link>
                      {hasLayout ? (
                        <Link
                          href={`/reservations/${event.id}/allocation`}
                          aria-label={`${event.name} masa tahsisi`}
                          className={linkClass}
                        >
                          <SECTION_ICONS.cards aria-hidden className="size-4" />
                          Masa Tahsisi
                        </Link>
                      ) : null}
                      <ActionButton action="download" size="sm" label="Rapor indir" asChild>
                        <a
                          href={`/api/reports/organization/${event.id}/pdf?departman=casino`}
                          aria-label={`${event.name} Casino raporu (PDF)`}
                        >
                          Rapor indir
                        </a>
                      </ActionButton>
                    </div>
                  )}
                </article>
              );
            })
          )}
          {upcoming.truncated ? (
            <p className="text-xs text-slate-500">İlk {upcoming.rows.length} etkinlik gösteriliyor.</p>
          ) : null}
        </section>
      )}
    </div>
  );
}
