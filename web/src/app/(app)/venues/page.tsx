import type { Metadata } from "next";
import { requirePolicyActor } from "@/features/auth/permissions";
import { buildTemplatePreview } from "@/features/venue/components/template-preview-model";
import { TemplateList } from "@/features/venue/components/template-list";
import { TemplateTabs } from "@/features/venue/components/template-tabs";
import { loadVenueTemplates } from "@/features/venue/queries";
import { PageHeader } from "@/components/layout/page-header";
import { ENTITY_ICONS } from "@/components/ui/icons";

export const metadata: Metadata = { title: "Yerleşim Şablonları | EventFlow" };

export default async function VenuesPage() {
  const [actor, { templates, canEdit, canDelete, canCreate }] = await Promise.all([
    requirePolicyActor(),
    loadVenueTemplates(),
  ]);
  return (
    <div className="mx-auto max-w-6xl">
      <TemplateTabs actor={actor} active="layout" />
      <PageHeader
        title="Yerleşim Şablonları"
        icon={<ENTITY_ICONS.template className="text-amber-400" />}
        description="Kayıtlı masa yerleşimleri. Bir etkinliğin masa yerleşimi sayfasından uygulanabilir."
      />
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
