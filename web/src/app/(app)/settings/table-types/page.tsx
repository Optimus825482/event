import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft, LayoutGrid } from "lucide-react";
import { PageHeader } from "@/components/layout/page-header";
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
      {canDefinitions ? (
        <Link
          href="/admin/definitions"
          className="inline-flex items-center gap-1 rounded-sm text-sm text-slate-400 transition-colors duration-200 ease-out-quint hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-400"
        >
          <ArrowLeft aria-hidden className="size-4" />
          Tanımlamalar
        </Link>
      ) : null}
      <PageHeader
        title="Masa tipleri"
        description="Yerleşim düzenleyicisinde masalara atanan tipler; renk ve şekil tuvalde kullanılır."
        icon={
          <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-amber-500/20 text-amber-400">
            <LayoutGrid className="h-5 w-5" aria-hidden="true" />
          </div>
        }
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
