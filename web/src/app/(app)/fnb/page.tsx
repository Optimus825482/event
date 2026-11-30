import { ArrowRight, CalendarDays, FileDown, Layout, LayoutGrid, MapPin, Star, Users, UsersRound } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import { EmptyState } from "@/components/layout/empty-state";
import { ModuleHero } from "@/components/layout/module-hero";
import { buttonVariants } from "@/components/ui/button";
import { db } from "@/db/client";
import { requirePolicyActor } from "@/features/auth/permissions";
import { can } from "@/features/auth/policy";
import { loadEventsDashboard } from "@/features/dashboard/queries";
import { FNB_LIST_LIMIT, listEventsForFnb } from "@/features/events/fnb-list";
import { StageBadge } from "@/features/planning/components/stage-badge";
import { AutoRefresh } from "@/features/realtime/components/auto-refresh";
import { canOpenTeamOrganization } from "@/features/staffing/team-organization-access";
import { APP_TIME_ZONE } from "@/lib/time-zone";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "MERIT FOOD & BEVERAGE | EventFlow" };

const dateFormat = new Intl.DateTimeFormat("tr-TR", {
  dateStyle: "medium",
  timeStyle: "short",
  timeZone: APP_TIME_ZONE,
});

const linkClass = cn(buttonVariants({ variant: "outline", size: "sm" }), "border-slate-600 bg-transparent");

/** F&B panosu kartı: ekip yönetimi, yerleşim ve atama şablonlarına hızlı erişim. */
function LinkCard({
  href,
  icon,
  title,
  hover,
  children,
}: {
  href?: string;
  icon: ReactNode;
  title: string;
  hover: string;
  children: ReactNode;
}) {
  const body = (
    <>
      <div className="mb-4 flex items-center justify-between">
        {icon}
        {href && <ArrowRight aria-hidden="true" className="h-5 w-5 text-slate-500 transition-colors duration-200 ease-out-quint group-hover:text-slate-300" />}
      </div>
      <h2 className="mb-1 break-words text-lg font-semibold text-white">{title}</h2>
      <div className="break-words text-sm text-slate-400">{children}</div>
    </>
  );
  const base = `group min-w-0 rounded-xl border border-slate-700/70 bg-slate-900/60 p-5 transition-colors duration-200 ease-out-quint ${hover}`;
  return href ? (
    <Link href={href} className={`block active:scale-[0.99] ${base}`}>
      {body}
    </Link>
  ) : (
    <div className={base}>{body}</div>
  );
}

/** F&B etkinlik listesi: her etkinlik için salon yerleşimi ve ekip organizasyonu bağlantıları. */
export default async function FnbEventsPage() {
  const [actor, dashboard] = await Promise.all([requirePolicyActor(), loadEventsDashboard()]);
  const { rows: events, truncated } = await listEventsForFnb(db, actor);
  // Hedef sayfalar `events:view` ister (ekip organizasyonu ayrıca `staff:view`); izni olmayana bağlantı verilmez.
  const canLayout = can(actor, "events", "view");
  const canTeams = canOpenTeamOrganization(actor);
  const canStaff = can(actor, "staff", "view");
  const canVenues = can(actor, "venues", "view");

  return (
    <div className="mx-auto w-full max-w-6xl space-y-6">
      <AutoRefresh />
      <ModuleHero title="FOOD & BEVERAGE" accent="cyan" icon={<Star aria-hidden="true" className="size-6" />} />
      {(canStaff || canVenues) && (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          {canStaff && (
            <LinkCard
              href="/staff"
              title="Ekip Yönetimi"
              hover="hover:border-purple-500/50"
              icon={
                <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-purple-500/20">
                  <UsersRound aria-hidden="true" className="h-6 w-6 text-purple-400" />
                </div>
              }
            >
              <span className="mr-4">
                <span className="font-bold text-purple-400">{dashboard.totalStaff}</span> Personel
              </span>
              <span>
                <span className="font-bold text-purple-400">{dashboard.totalTeams}</span> Ekip
              </span>
            </LinkCard>
          )}
          {canVenues && (
            <LinkCard
              href="/venues"
              title="Yerleşim Şablonları"
              hover="hover:border-green-500/50"
              icon={
                <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-green-500/20">
                  <MapPin aria-hidden="true" className="h-6 w-6 text-green-400" />
                </div>
              }
            >
              <span className="font-bold text-green-400">{dashboard.venueTemplates}</span> şablon kayıtlı
            </LinkCard>
          )}
          {canStaff && (
            <LinkCard
              href="/fnb/team/templates"
              title="Ekip Atama Şablonları"
              hover="hover:border-amber-500/50"
              icon={
                <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-amber-500/20">
                  <LayoutGrid aria-hidden="true" className="h-6 w-6 text-amber-400" />
                </div>
              }
            >
              <span className="font-bold text-amber-400">{dashboard.organizationTemplates}</span> şablon kayıtlı
            </LinkCard>
          )}
        </div>
      )}
      {events.length === 0 ? (
        <EmptyState
          icon={<CalendarDays aria-hidden />}
          title="Yaklaşan etkinlik yok"
          description="Yeni bir etkinlik planlandığında burada listelenir."
        />
      ) : (
        <ul className="space-y-3">
          {events.map((event) => (
            <li
              key={event.id}
              className="flex flex-col gap-3 rounded-xl border border-slate-700 bg-slate-800/50 p-4 sm:flex-row sm:items-center sm:justify-between"
            >
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="min-w-0 truncate font-medium text-white">{event.name}</h2>
                  <StageBadge stage={event.planningStage} status={event.status} />
                </div>
                <p className="text-sm text-slate-400">{dateFormat.format(event.startsAt)}</p>
                <p className="mt-1 text-xs text-slate-400">
                  {event.hasLayout ? `${event.tableCount} masa` : "Masa yok"} · {event.teamCount} ekip
                </p>
              </div>
              <div className="flex min-w-0 flex-col gap-1.5 sm:items-end">
                <div className="flex flex-wrap gap-2">
                  {canLayout ? (
                    <Link href={`/events/${event.id}/venue`} className={linkClass}>
                      <Layout aria-hidden className="size-4" />
                      Salon yerleşimi
                    </Link>
                  ) : null}
                  {canTeams ? (
                    <Link href={`/events/${event.id}/team-organization`} className={linkClass}>
                      <Users aria-hidden className="size-4" />
                      Ekip organizasyonu
                    </Link>
                  ) : null}
                  {canStaff ? (
                    <a
                      href={`/api/reports/organization/${event.id}/pdf?departman=fnb`}
                      className={linkClass}
                    >
                      <FileDown aria-hidden className="size-4" />
                      Rapor indir
                    </a>
                  ) : null}
                </div>
                {canStaff ? (
                  <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-400">
                    <Link
                      href={`/events/${event.id}/team-organization?adim=ekipler`}
                      className="whitespace-nowrap hover:text-white"
                    >
                      Hizmet hiyerarşisi
                    </Link>
                    <Link
                      href={`/events/${event.id}/team-organization?adim=atamalar`}
                      className="whitespace-nowrap hover:text-white"
                    >
                      Servis noktaları
                    </Link>
                    <Link
                      href={`/events/${event.id}/team-organization?adim=localar`}
                      className="whitespace-nowrap hover:text-white"
                    >
                      Localar
                    </Link>
                  </div>
                ) : null}
              </div>
            </li>
          ))}
        </ul>
      )}
      {truncated ? <p className="mt-3 text-sm text-slate-400">İlk {FNB_LIST_LIMIT} etkinlik gösteriliyor.</p> : null}
    </div>
  );
}
