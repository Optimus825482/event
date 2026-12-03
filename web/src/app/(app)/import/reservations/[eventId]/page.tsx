import type { Metadata } from "next";
import { importReservationsAction, previewReservationImportAction } from "@/features/import/actions";
import { ImportPanel } from "@/features/import/components/import-panel";
import { loadImportPage } from "@/features/import/queries";
import { PageHeader } from "@/components/layout/page-header";
import { ENTITY_ICONS } from "@/components/ui/icons";

export const metadata: Metadata = { title: "Rezervasyonları Excel'den içe aktar | EventFlow" };

type Params = Promise<{ eventId: string }>;

export default async function ReservationImportPage({ params }: { params: Params }) {
  const { eventId } = await params;
  const { event, tableCount } = await loadImportPage("reservations", "create", eventId);

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <PageHeader
        className="mb-0"
        icon={<ENTITY_ICONS.reservation className="text-emerald-400" />}
        back={{ href: `/reservations/${eventId}`, label: event.name }}
        title="Rezervasyonları Excel'den içe aktar"
        description={`Sütunlar: Masa etiketi, Misafir adı, Telefon, E-posta, Kişi sayısı, Not. Her satır elle girişle aynı kurallardan (müsaitlik, kapasite, kara liste) geçer; etkinlikte ${tableCount} masa var.`}
      />
      <ImportPanel
        eventId={eventId}
        templateHref="/import/template/reservations"
        allOrNothing={false}
        previewAction={previewReservationImportAction}
        importAction={importReservationsAction}
      />
    </div>
  );
}
