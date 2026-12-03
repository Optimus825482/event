import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PageHeader } from "@/components/layout/page-header";
import { SectionHeading } from "@/components/layout/section-heading";
import { ActionButton } from "@/components/ui/actions";
import { SimpleDataTable } from "@/components/ui/data-table";
import { ENTITY_ICONS } from "@/components/ui/icons";
import { SURFACE, SURFACE_PADDING } from "@/components/ui/surface";
import { db } from "@/db/client";
import { ArchiveTable } from "@/features/archive/components/archive-table";
import { NetAmount } from "@/features/archive/components/net-amount";
import { formatMoney, formatRate } from "@/features/archive/format";
import { ArtistDeleteButton } from "@/features/artists/components/artist-delete-button";
import { ArtistForm } from "@/features/artists/components/artist-form";
import { getArtistHistory } from "@/features/artists/comparison";
import { requirePolicyActor } from "@/features/auth/permissions";
import { can } from "@/features/auth/policy";
import { DomainError } from "@/lib/action";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Sanatçı | EventFlow" };

export default async function ArtistPage({ params }: { params: Promise<{ id: string }> }) {
  const actor = await requirePolicyActor();
  const { id } = await params;
  const { artist, events, totals } = await getArtistHistory(db, actor, id).catch((error: unknown) => {
    if (error instanceof DomainError && error.code === "not_found") notFound();
    throw error;
  });

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <PageHeader
        title={artist.name}
        description={artist.genre ?? undefined}
        icon={<ENTITY_ICONS.artist className="size-8 text-blue-400" aria-hidden />}
        actions={
          <>
            <ActionButton action="back" href="/artists">
              Sanatçılara dön
            </ActionButton>
            {can(actor, "archive", "delete") ? <ArtistDeleteButton id={artist.id} name={artist.name} /> : null}
          </>
        }
      />
      {can(actor, "archive", "edit") ? (
        <section aria-labelledby="edit-artist" className={cn(SURFACE, SURFACE_PADDING.md, "space-y-3")}>
          <SectionHeading id="edit-artist" title="Sanatçı bilgileri" icon={<ENTITY_ICONS.artist />} />
          <ArtistForm
            artist={{ id: artist.id, name: artist.name, genre: artist.genre, notes: artist.notes, isActive: artist.isActive }}
          />
        </section>
      ) : null}
      <section aria-labelledby="history" className="space-y-3">
        <SectionHeading id="history" title="Geçmiş etkinlikler" icon={<ENTITY_ICONS.archive />} />
        {events.length === 0 ? (
          <p className="text-sm text-muted-foreground">Bu sanatçının arşivlenmiş etkinliği yok.</p>
        ) : (
          <>
            <ArchiveTable items={events} caption="Sanatçının geçmiş etkinlikleri" showArtist={false} />
            <SimpleDataTable
              label="Para birimi başına toplamlar"
              minWidth={640}
              rows={totals}
              rowKey="currency"
              columns={[
                { key: "currency", header: "Para birimi", cell: (t) => `Toplam (${t.currency})` },
                { key: "eventCount", header: "Etkinlik", numeric: true, cell: (t) => t.eventCount },
                { key: "ticketsSold", header: "Satılan bilet", numeric: true, cell: (t) => t.ticketsSold },
                {
                  key: "ticketRevenue",
                  header: "Bilet geliri",
                  numeric: true,
                  cellClassName: "whitespace-nowrap",
                  cell: (t) => formatMoney(t.ticketRevenue, t.currency),
                },
                {
                  key: "netActual",
                  header: "Net (gerçekleşen)",
                  numeric: true,
                  cell: (t) => <NetAmount amount={t.netActual} currency={t.currency} />,
                },
                { key: "attendance", header: "Katılım", numeric: true, cell: (t) => formatRate(t.rates.attendance) },
              ]}
            />
          </>
        )}
      </section>
    </div>
  );
}
