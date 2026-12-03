import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { z } from "zod";
import { SectionHeading } from "@/components/layout/section-heading";
import { ActionButton } from "@/components/ui/actions";
import { Badge } from "@/components/ui/badge";
import { SimpleDataTable } from "@/components/ui/data-table";
import { ENTITY_ICONS } from "@/components/ui/icons";
import { SURFACE, SURFACE_PADDING } from "@/components/ui/surface";
import { cn } from "@/lib/utils";
import { db } from "@/db/client";
import { can } from "@/features/auth/policy";
import { requirePolicyActor } from "@/features/auth/permissions";
import { CustomerSummary } from "@/features/customers/components/customer-summary";
import { CustomerControls } from "@/features/customers/components/customer-controls";
import { CustomerForm } from "@/features/customers/components/customer-form";
import { NotesPanel } from "@/features/customers/components/notes-panel";
import { TagsEditor } from "@/features/customers/components/tags-editor";
import { getCustomerDetail } from "@/features/customers/queries";
import { APP_TIME_ZONE } from "@/lib/time-zone";

export const metadata: Metadata = { title: "Misafir | EventFlow" };

const STATUS_LABELS: Record<string, string> = {
  pending: "Beklemede",
  confirmed: "Onaylı",
  checked_in: "Giriş yaptı",
  cancelled: "İptal",
  no_show: "Gelmedi",
};

// Sunucu bileşeni kapsayıcının saat dilimini (UTC) kullanırdı; gece yarısına yakın etkinlikler önceki günü gösterirdi.
const CARD = cn(SURFACE, SURFACE_PADDING.md, "space-y-3");

const dateFormat = new Intl.DateTimeFormat("tr-TR", { dateStyle: "medium", timeZone: APP_TIME_ZONE });

export default async function CustomerDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const actor = await requirePolicyActor();
  if (!can(actor, "customers", "view")) {
    return <p className="text-sm text-muted-foreground">Bu sayfaya erişim yetkiniz yok.</p>;
  }

  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();
  const detail = await getCustomerDetail(db, actor, id);
  if (!detail) notFound();

  const { customer } = detail;
  const canEdit = can(actor, "customers", "edit");

  return (
    <div className="mx-auto max-w-4xl space-y-8">
      <div className="space-y-3">
        <ActionButton action="back" href="/guests">
          Misafirler
        </ActionButton>
        <CustomerSummary
          fullName={customer.fullName}
          vipScore={customer.vipScore}
          isBlacklisted={customer.isBlacklisted}
          totalReservations={customer.totalReservations}
          totalAttendedEvents={customer.totalAttendedEvents}
          noShowCount={customer.noShowCount}
          lastEventAt={customer.lastEventAt}
          tags={detail.tags}
        />
      </div>

      <section aria-labelledby="info" className={CARD}>
        <SectionHeading id="info" title="Bilgiler" icon={<ENTITY_ICONS.guest />} />
        {canEdit ? (
          <CustomerForm
            customer={{
              id: customer.id,
              fullName: customer.fullName,
              phone: customer.phone,
              email: customer.email,
              vipScore: customer.vipScore,
              notes: customer.notes,
            }}
          />
        ) : (
          <dl className="grid gap-2 text-sm sm:grid-cols-2">
            <div><dt className="text-muted-foreground">Telefon</dt><dd>{customer.phone ?? "-"}</dd></div>
            <div><dt className="text-muted-foreground">E-posta</dt><dd>{customer.email ?? "-"}</dd></div>
            <div><dt className="text-muted-foreground">VIP puanı</dt><dd>{customer.vipScore}</dd></div>
            <div><dt className="text-muted-foreground">Notlar</dt><dd>{customer.notes ?? "-"}</dd></div>
          </dl>
        )}
        <CustomerControls
          customerId={customer.id}
          isBlacklisted={customer.isBlacklisted}
          canEdit={canEdit}
          canDelete={can(actor, "customers", "delete")}
        />
      </section>

      <section aria-labelledby="tags" className={CARD}>
        <SectionHeading id="tags" title="Etiketler" icon={<ENTITY_ICONS.template />} />
        <TagsEditor customerId={customer.id} tags={detail.tags} canEdit={canEdit} />
      </section>

      <section id="notes" aria-labelledby="notes-title" className={CARD}>
        <SectionHeading id="notes-title" title="Misafir notları" icon={<ENTITY_ICONS.message />} />
        <NotesPanel
          customerId={customer.id}
          canEdit={canEdit}
          notes={detail.notes.map((n) => ({ ...n, createdAt: n.createdAt.toISOString() }))}
        />
      </section>

      <section aria-labelledby="history" className="space-y-3">
        <SectionHeading id="history" title="Rezervasyon geçmişi" icon={<ENTITY_ICONS.reservation />} />
        {detail.reservations.length === 0 ? (
          <p className="text-sm text-muted-foreground">Rezervasyon yok.</p>
        ) : (
          <SimpleDataTable
            label="Rezervasyon geçmişi"
            minWidth={520}
            rows={detail.reservations}
            rowKey="id"
            columns={[
              { key: "event", header: "Etkinlik", cell: (r) => r.eventName },
              { key: "date", header: "Tarih", cell: (r) => <span className="whitespace-nowrap">{dateFormat.format(r.eventStartsAt)}</span> },
              { key: "guests", header: "Kişi", numeric: true, cell: (r) => `${r.guestCount} kişi` },
              { key: "status", header: "Durum", cell: (r) => <Badge variant="outline">{STATUS_LABELS[r.status] ?? r.status}</Badge> },
            ]}
          />
        )}
      </section>
    </div>
  );
}
