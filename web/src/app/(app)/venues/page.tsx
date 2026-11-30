import type { Metadata } from "next";
import { requirePolicyActor } from "@/features/auth/permissions";
import { buildTemplatePreview } from "@/features/venue/components/template-preview-model";
import { TemplateList } from "@/features/venue/components/template-list";
import { TemplateTabs } from "@/features/venue/components/template-tabs";
import { loadVenueTemplates } from "@/features/venue/queries";

export const metadata: Metadata = { title: "Yerleşim Şablonları | EventFlow" };

export default async function VenuesPage() {
  const [actor, { templates, canEdit, canDelete, canCreate }] = await Promise.all([
    requirePolicyActor(),
    loadVenueTemplates(),
  ]);
  return (
    <div className="mx-auto max-w-6xl">
      <TemplateTabs actor={actor} active="layout" />
      <div className="mb-6 space-y-1">
        <h1 className="text-2xl font-semibold">Yerleşim Şablonları</h1>
        <p className="text-sm text-muted-foreground">
          Kayıtlı masa yerleşimleri. Bir etkinliğin masa yerleşimi sayfasından uygulanabilir.
        </p>
      </div>
      <TemplateList
        templates={templates.map((t) => ({
          id: t.id,
          name: t.name,
          description: t.description,
          isPublic: t.isPublic,
          usageCount: t.usageCount,
          tableCount: t.tableCount,
          capacity: t.capacity,
          createdByName: t.createdByName,
          canManage: t.canManage,
          createdAt: t.createdAt.toISOString(),
          preview: buildTemplatePreview(t.layout),
        }))}
        canEdit={canEdit}
        canDelete={canDelete}
        canCreate={canCreate}
      />
    </div>
  );
}
