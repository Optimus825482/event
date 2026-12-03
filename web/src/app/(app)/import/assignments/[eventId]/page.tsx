import type { Metadata } from "next";
import { importAssignmentsAction, previewAssignmentImportAction } from "@/features/import/actions";
import { ImportPanel } from "@/features/import/components/import-panel";
import { loadImportPage } from "@/features/import/queries";
import { PageHeader } from "@/components/layout/page-header";
import { ENTITY_ICONS } from "@/components/ui/icons";

export const metadata: Metadata = { title: "Personel atamalarını Excel'den içe aktar | EventFlow" };

type Params = Promise<{ eventId: string }>;

export default async function AssignmentImportPage({ params }: { params: Params }) {
  const { eventId } = await params;
  const { event, tableCount } = await loadImportPage("staff", "edit", eventId);

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <PageHeader
        className="mb-0"
        icon={<ENTITY_ICONS.staff className="text-emerald-400" />}
        back={{ href: `/events/${eventId}/team-organization`, label: event.name }}
        title="Personel atamalarını Excel'den içe aktar"
        description={`Sütunlar: Sicil no veya Personel adı; Masa etiketleri veya Grup; Vardiya; Görev. Dosyadaki personelin masa atamaları dosyadakiyle değiştirilir, dosyada olmayan personele dokunulmaz. Etkinlikte ${tableCount} masa var.`}
      />
      <ImportPanel
        eventId={eventId}
        templateHref="/import/template/assignments"
        allOrNothing
        previewAction={previewAssignmentImportAction}
        importAction={importAssignmentsAction}
      />
    </div>
  );
}
