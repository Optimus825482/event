import type { Metadata } from "next";
import Link from "next/link";
import { EmptyState } from "@/components/layout/empty-state";
import { PageHeader } from "@/components/layout/page-header";
import { StatCard } from "@/components/layout/stat-card";
import { SectionHeading } from "@/components/layout/section-heading";
import { ActionButton } from "@/components/ui/actions";
import { Badge } from "@/components/ui/badge";
import {
  DataTable,
  DataTableBody,
  DataTableCell,
  DataTableHead,
  DataTableHeader,
  DataTableRow,
  DataTableToolbar,
  DATA_TABLE_CELL_LINK,
} from "@/components/ui/data-table";
import { ACTION_ICONS, ENTITY_ICONS, SECTION_ICONS } from "@/components/ui/icons";
import { can } from "@/features/auth/policy";
import { EVENT_STATUS_LABELS } from "@/features/events/labels";
import { ReservationsHero } from "@/features/reservations/components/reservations-hero";
import { loadReservationDashboard } from "@/features/reservations/queries";
import { SectionTabs } from "@/features/staffing/components/section-tabs";
import { APP_TIME_ZONE } from "@/lib/time-zone";

export const metadata: Metadata = { title: "Rezervasyonlar | EventFlow" };

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

const first = (value: string | string[] | undefined) =>
  Array.isArray(value) ? value[0] : value;

const TABS = [
  { scope: "upcoming", label: "Yaklaşan", href: "/reservations", icon: <SECTION_ICONS.events /> },
  { scope: "past", label: "Geçmiş", href: "/reservations?tab=past", icon: <ENTITY_ICONS.history /> },
] as const;

const dateFormat = new Intl.DateTimeFormat("tr-TR", {
  dateStyle: "medium",
  timeStyle: "short",
  timeZone: APP_TIME_ZONE,
});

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
        icon={<ENTITY_ICONS.reservation className="text-purple-400" />}
      />

      <SectionTabs
        label="Etkinlik dönemi"
        tone="blue"
        className="mb-0"
        tabs={TABS.map((tab) => ({
          href: tab.href,
          label: tab.label,
          active: tab.scope === scope,
          icon: tab.icon,
        }))}
      />

      {past ? null : next ? (
        <ReservationsHero
          event={next}
          canCheckIn={can(actor, "check_in", "view")}
        />
      ) : search ? null : (
        <EmptyState
          icon={<ENTITY_ICONS.calendar />}
          title="Yaklaşan etkinlik bulunmuyor"
          description="Entertainment bir etkinlik tanımladığında burada görünür. Önceki etkinlikler Geçmiş sekmesindedir."
        />
      )}

      {past ? null : (
        <div className="grid grid-cols-2 gap-4 md:grid-cols-3">
          <StatCard
            tone="purple"
            icon={<ENTITY_ICONS.calendar className="size-5" />}
            value={items.length}
            label="Yaklaşan Etkinlik"
          />
          <StatCard
            tone="amber"
            icon={<ENTITY_ICONS.time className="size-5" />}
            value={todayCount}
            label="Bugün"
          />
          <StatCard
            tone="emerald"
            icon={<ENTITY_ICONS.checkIn className="size-5" />}
            value={items[0]?.checkedInCount ?? 0}
            label="Check-in"
            className="col-span-2 md:col-span-1"
          />
        </div>
      )}

      {showList ? (
        <section className="space-y-4" aria-labelledby="all-events">
          <SectionHeading
            id="all-events"
            title={past ? "Geçmiş Etkinlikler" : "Tüm Yaklaşan Etkinlikler"}
            icon={<ENTITY_ICONS.event />}
          />

          <form className="flex flex-wrap gap-2" role="search">
            {past ? <input type="hidden" name="tab" value="past" /> : null}
            <div className="relative min-w-0 flex-1 basis-56">
              <ACTION_ICONS.search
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
            <ActionButton action="search" type="submit" className="h-12" />
            {search ? <ActionButton action="clear" href={basePath} className="h-12" /> : null}
          </form>

          {listed.length === 0 ? (
            <EmptyState
              icon={past ? <ENTITY_ICONS.history /> : <ENTITY_ICONS.calendar />}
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
            <DataTable
              label={past ? "Geçmiş etkinlikler" : "Yaklaşan etkinlikler"}
              toolbar={<DataTableToolbar title="Etkinlikler" icon={<ENTITY_ICONS.event />} count={items.length} />}
              minWidth="40rem"
              stickyFirst
            >
              <DataTableHeader>
                <DataTableRow>
                  <DataTableHead>Etkinlik</DataTableHead>
                  <DataTableHead>Tarih</DataTableHead>
                  <DataTableHead>Durum</DataTableHead>
                  <DataTableHead numeric>Rezervasyon</DataTableHead>
                </DataTableRow>
              </DataTableHeader>
              <DataTableBody>
                {listed.map((event) => (
                  <DataTableRow key={event.id}>
                    <DataTableCell primary>
                      <Link href={`/reservations/${event.id}`} className={DATA_TABLE_CELL_LINK}>
                        {event.name}
                      </Link>
                    </DataTableCell>
                    <DataTableCell className="whitespace-nowrap">{dateFormat.format(event.startsAt)}</DataTableCell>
                    <DataTableCell>
                      <Badge variant="outline">{EVENT_STATUS_LABELS[event.status]}</Badge>
                    </DataTableCell>
                    <DataTableCell numeric>{event.reservationCount}</DataTableCell>
                  </DataTableRow>
                ))}
              </DataTableBody>
            </DataTable>
          )}
        </section>
      ) : null}
    </div>
  );
}
