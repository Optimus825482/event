import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ClipboardCheck, UsersRound } from "lucide-react";
import { EmptyState } from "@/components/layout/empty-state";
import { PageHeader } from "@/components/layout/page-header";
import { SectionHeading } from "@/components/layout/section-heading";
import { SimpleDataTable } from "@/components/ui/data-table";
import { ENTITY_ICONS, SECTION_ICONS } from "@/components/ui/icons";
import { SURFACE_INSET } from "@/components/ui/surface";
import { cn } from "@/lib/utils";
import { db } from "@/db/client";
import { requirePolicyActor } from "@/features/auth/permissions";
import { can } from "@/features/auth/policy";
import {
  EventStatusBadge,
  formatDateTime,
  LeaderNoAccess,
  LeaderStat,
  LIST_LINK,
  Panel,
  SectionTitle,
} from "@/features/reviews/components/leader-ui";
import { getLeaderDashboard } from "@/features/reviews/leader-queries";
import { canUseLeaderPanel } from "@/features/reviews/leader-scope";
import { REVIEW_ROUTES } from "@/features/reviews/routes";

export const metadata: Metadata = { title: "Kaptan Paneli | EventFlow" };

export default async function LeaderDashboardPage() {
  const actor = await requirePolicyActor();
  if (!canUseLeaderPanel(actor)) {
    // Kaptan paneli yok ama personel izni var: "Ekip" başlığının Personel sekmesine iner.
    if (can(actor, "staff", "view")) redirect("/staff");
    return <LeaderNoAccess />;
  }
  const data = await getLeaderDashboard(db, actor);

  return (
    <div className="mx-auto max-w-6xl">
      <PageHeader
        title={`Hoş geldin, ${actor.username}`}
        description="Kaptan Paneli"
        icon={<SECTION_ICONS.team className="text-cyan-400" />}
      />

      <div className="mb-6 grid grid-cols-2 gap-4 lg:grid-cols-4">
        <LeaderStat label="Takım" value={data.teamCount} icon={<UsersRound className="size-5" />} />
        <LeaderStat label="Ekip Üyesi" value={data.memberCount} icon={<ENTITY_ICONS.team className="size-5" />} />
        <LeaderStat label="Atanan Etkinlik" value={data.eventCount} icon={<ENTITY_ICONS.event className="size-5" />} />
        <LeaderStat
          label="Bekleyen Değerlendirme"
          value={data.pendingReviewEvents}
          icon={<ClipboardCheck className="size-5" />}
          hint="Değerlendirmesi açık etkinlik sayısı"
        />
      </div>

      {data.teamCount === 0 && data.eventCount === 0 ? (
        <EmptyState
          icon={<UsersRound />}
          title="Henüz bir takımınız yok"
          description="Bir etkinlikte ekip kaptanı, şef ya da kısım sorumlusu olarak atandığınızda takımınız ve etkinlikleriniz burada görünür."
        />
      ) : (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
          <Panel className="lg:col-span-1">
            <SectionTitle>Sıradaki etkinlik</SectionTitle>
            {data.next && data.countdown ? (
              <div className="space-y-3">
                <p className="font-medium text-white">{data.next.name}</p>
                <p className="text-sm text-slate-400">{formatDateTime(data.next.startsAt)}</p>
                <div className="flex gap-3">
                  <div className={cn(SURFACE_INSET, "px-4 py-2 text-center")}>
                    <p className="text-2xl font-bold text-cyan-300">{data.countdown.days}</p>
                    <p className="text-xs text-slate-400">GÜN</p>
                  </div>
                  <div className={cn(SURFACE_INSET, "px-4 py-2 text-center")}>
                    <p className="text-2xl font-bold text-cyan-300">{data.countdown.hours}</p>
                    <p className="text-xs text-slate-400">SAAT</p>
                  </div>
                </div>
              </div>
            ) : (
              <p className="text-sm text-slate-500">Yaklaşan etkinlik yok.</p>
            )}
          </Panel>
          <section aria-labelledby="yaklasan" className="space-y-3 lg:col-span-2">
            <SectionHeading id="yaklasan" title="Yaklaşan etkinlikler" icon={<ENTITY_ICONS.event />} />
            <SimpleDataTable
              label="Yaklaşan etkinlikler"
              minWidth={480}
              stickyFirst
              rows={data.upcoming}
              rowKey="id"
              empty={{ title: "Atanmış yaklaşan etkinlik yok." }}
              columns={[
                {
                  key: "name",
                  header: "Etkinlik",
                  cell: (event) => (
                    <Link href={REVIEW_ROUTES.event(event.id)} className={LIST_LINK}>
                      {event.name}
                    </Link>
                  ),
                },
                { key: "date", header: "Tarih", muted: true, cell: (event) => formatDateTime(event.startsAt) },
                { key: "status", header: "Durum", cell: (event) => <EventStatusBadge status={event.status} /> },
              ]}
            />
          </section>
        </div>
      )}
    </div>
  );
}
