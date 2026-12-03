import type { Metadata } from "next";
import { PageHeader } from "@/components/layout/page-header";
import { ENTITY_ICONS } from "@/components/ui/icons";
import { requirePolicyActor } from "@/features/auth/permissions";
import { can } from "@/features/auth/policy";
import { TableTypeManager } from "@/features/venue/components/table-type-manager";
import { loadTableTypes } from "@/features/venue/queries";

export const metadata: Metadata = { title: "Masa tipleri | EventFlow" };

export default async function TableTypesPage() {
  const [actor, { tableTypes, canCreate, canEdit, canDelete }] = await Promise.all([
    requirePolicyActor(),
    loadTableTypes(),
  ]);
  // Tanımlamalar sayfası yalnızca sistem yöneticisine açıktır; geri bağlantı ona gösterilir.
  const canDefinitions = can(actor, "settings", "view");
  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <PageHeader
        title="Masa tipleri"
        description="Yerleşim düzenleyicisinde masalara atanan tipler; renk ve şekil tuvalde kullanılır."
        icon={<ENTITY_ICONS.table className="text-amber-400" />}
        back={canDefinitions ? { href: "/admin/definitions", label: "Tanımlamalar" } : undefined}
        className="mb-0"
      />
      <TableTypeManager
        tableTypes={tableTypes.map((t) => ({
          id: t.id,
          name: t.name,
          color: t.color,
          shape: t.shape,
          capacity: t.capacity,
          basePrice: t.basePrice,
          currency: t.currency,
          minSpacing: t.minSpacing,
          isActive: t.isActive,
          usageCount: t.usageCount,
        }))}
        canCreate={canCreate}
        canEdit={canEdit}
        canDelete={canDelete}
      />
    </div>
  );
}
