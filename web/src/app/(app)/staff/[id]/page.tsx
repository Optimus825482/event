import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { z } from "zod";
import { PageHeader } from "@/components/layout/page-header";
import { SectionHeading } from "@/components/layout/section-heading";
import { Badge } from "@/components/ui/badge";
import { SimpleDataTable } from "@/components/ui/data-table";
import { ENTITY_ICONS, SECTION_ICONS } from "@/components/ui/icons";
import { db } from "@/db/client";
import { requirePolicyActor } from "@/features/auth/permissions";
import { can } from "@/features/auth/policy";
import { StaffForm } from "@/features/staff/components/staff-form";
import { StaffStatusControls } from "@/features/staff/components/staff-status-controls";
import { BAND_LABELS } from "@/features/reviews/labels";
import { listStaffReviewHistory } from "@/features/reviews/staff-summary";
import { getStaffDetail, getStaffFormOptions } from "@/features/staff/queries";

export const metadata: Metadata = { title: "Personel kaydı | EventFlow" };

const STATUS_LABELS = { active: "Çalışıyor", inactive: "Pasif", terminated: "Ayrıldı" } as const;

export default async function StaffDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();

  const actor = await requirePolicyActor();
  if (!can(actor, "staff", "view")) {
    return <p className="text-sm text-muted-foreground">Bu sayfayı görüntüleme yetkiniz yok.</p>;
  }

  const [detail, options] = await Promise.all([getStaffDetail(db, actor, id), getStaffFormOptions(db, actor)]);
  if (!detail) notFound();

  const history = can(actor, "reviews", "view") ? await listStaffReviewHistory(db, actor, id) : [];
  const canEdit = can(actor, "staff", "edit");
  const canDelete = can(actor, "staff", "delete");

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div>
        <PageHeader
          back={{ href: "/staff", label: "Personel listesi" }}
          icon={<ENTITY_ICONS.staff className="text-cyan-400" />}
          title={detail.fullName}
          description={`Sicil ${detail.sicilNo} · ${STATUS_LABELS[detail.status]}${
            detail.status === "terminated" && detail.terminationReason ? ` (${detail.terminationReason})` : ""
          }`}
        />
      </div>

      {canEdit ? (
        <section aria-labelledby="edit-heading" className="space-y-3">
          <SectionHeading id="edit-heading" title="Bilgiler" icon={<ENTITY_ICONS.staff />} />
          <StaffForm options={options} initial={detail} />
        </section>
      ) : null}

      <section aria-labelledby="status-heading" className="space-y-3">
        <SectionHeading id="status-heading" title="Durum" icon={<ENTITY_ICONS.settings />} />
        <StaffStatusControls
          id={detail.id}
          status={detail.status}
          assignmentCount={detail.assignmentCount}
          canEdit={canEdit}
          canDelete={canDelete}
        />
      </section>

      {history.length > 0 ? (
        <section aria-labelledby="reviews-heading" className="space-y-3">
          <SectionHeading id="reviews-heading" title="Değerlendirme geçmişi" icon={<SECTION_ICONS.reviews />} />
          <SimpleDataTable
            label="Değerlendirme geçmişi"
            minWidth={360}
            rows={history}
            rowKey={(h) => `${h.eventId}-${h.completedAt}`}
            columns={[
              { key: "event", header: "Etkinlik", cell: (h) => h.eventName },
              {
                key: "score",
                header: "Puan",
                align: "right",
                cell: (h) => (
                  <Badge variant="outline">
                    {h.score} · {BAND_LABELS[h.band]}
                  </Badge>
                ),
              },
            ]}
          />
        </section>
      ) : null}
    </div>
  );
}
