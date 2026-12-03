import type { Metadata } from "next";
import Link from "next/link";
import { ClipboardCheck } from "lucide-react";
import { EmptyState } from "@/components/layout/empty-state";
import { PageHeader } from "@/components/layout/page-header";
import { Badge } from "@/components/ui/badge";
import { actionLinkClass } from "@/components/ui/actions";
import { DataTableToolbar, SimpleDataTable } from "@/components/ui/data-table";
import { ENTITY_ICONS, SECTION_ICONS, STATUS_ICONS } from "@/components/ui/icons";
import { db } from "@/db/client";
import { requirePolicyActor } from "@/features/auth/permissions";
import { can } from "@/features/auth/policy";
import { formatDateTime, LeaderStat, LIST_LINK } from "@/features/reviews/components/leader-ui";
import { countPendingReviewEvents } from "@/features/reviews/pending";
import { listReviewableEvents } from "@/features/reviews/queries";
import { REVIEW_ROUTES } from "@/features/reviews/routes";

export const metadata: Metadata = { title: "Değerlendirmeler | EventFlow" };

export default async function ReviewsPage() {
  const actor = await requirePolicyActor();
  const events = await listReviewableEvents(db, actor);

  const memberTotal = events.reduce((sum, e) => sum + e.memberCount, 0);
  const reviewed = events.reduce((sum, e) => sum + e.completedCount, 0);
  const done = events.filter((e) => e.memberCount > 0 && e.completedCount >= e.memberCount).length;
  const pending = countPendingReviewEvents(events);
  // Personel puan özeti `/staff` sayfasındadır (`staff:view` + `reviews:view`).
  const canStaffSummary = can(actor, "staff", "view") && can(actor, "reviews", "view");
  const percent = memberTotal === 0 ? 0 : Math.round((reviewed / memberTotal) * 100);

  return (
    <div className="mx-auto max-w-6xl">
      <PageHeader
        title="Değerlendirmeler"
        icon={<SECTION_ICONS.reviews className="text-cyan-400" />}
        description="Ekibinizin görev aldığı etkinlikler. Bir etkinliği seçip ekip üyelerini değerlendirin."
        actions={
          canStaffSummary ? (
            <Link href="/staff?tab=reviews" className={actionLinkClass("view", { size: "sm" })}>
              <ENTITY_ICONS.report aria-hidden />
              Personel puan özeti
            </Link>
          ) : null
        }
      />

      <div className="mb-6 grid grid-cols-2 gap-4 lg:grid-cols-4">
        <LeaderStat label="Bekleyen Etkinlik" value={pending} icon={<ENTITY_ICONS.time className="size-5" />} />
        <LeaderStat label="Tamamlanan" value={done} icon={<STATUS_ICONS.success className="size-5" />} />
        <LeaderStat label="Değerlendirilen" value={reviewed} icon={<ClipboardCheck className="size-5" />} />
        <LeaderStat label="Tamamlanma" value={`%${percent}`} icon={<ENTITY_ICONS.percent className="size-5" />} />
      </div>

      {events.length === 0 ? (
        <EmptyState
          title="Değerlendirilecek etkinlik yok"
          description="Değerlendirilecek ekip üyesi olan bir etkinlik yok. Bir etkinlikte ekip kaptanı, şef ya da kısım sorumlusu olarak atandığınızda burada görünür."
        />
      ) : (
        <SimpleDataTable
          label="Değerlendirilecek etkinlikler"
          toolbar={<DataTableToolbar title="Etkinlikler" icon={<ENTITY_ICONS.event />} count={events.length} />}
          minWidth={720}
          stickyFirst
          rows={events}
          rowKey="id"
          columns={[
            {
              key: "name",
              header: "Etkinlik",
              cell: (event) => (
                <Link href={REVIEW_ROUTES.reviewBoard(event.id)} className={LIST_LINK}>
                  {event.name}
                </Link>
              ),
            },
            { key: "date", header: "Tarih", muted: true, cell: (event) => formatDateTime(event.startsAt) },
            { key: "teams", header: "Ekip", numeric: true, hideBelow: "sm", cell: (event) => event.teamCount },
            { key: "members", header: "Üye", numeric: true, hideBelow: "sm", cell: (event) => event.memberCount },
            {
              key: "progress",
              header: "Tamamlanan",
              cell: (event) => (
                <Badge variant="outline">
                  {event.completedCount}/{event.memberCount} tamamlandı
                </Badge>
              ),
            },
            {
              key: "state",
              header: "Durum",
              cell: (event) => (
                <Badge variant={event.reviewEnabled ? "success" : "secondary"}>
                  {event.reviewEnabled ? "Değerlendirme açık" : "Değerlendirme kapalı"}
                </Badge>
              ),
            },
          ]}
        />
      )}
    </div>
  );
}
