import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PageHeader } from "@/components/layout/page-header";
import { ENTITY_ICONS } from "@/components/ui/icons";
import { db } from "@/db/client";
import { requirePolicyActor } from "@/features/auth/permissions";
import { can } from "@/features/auth/policy";
import { OrganizationView } from "@/features/staff/components/organization-view";
import { getOrganizationCatalogs } from "@/features/staff/queries";

export const metadata: Metadata = { title: "Kuruluş ayarları | EventFlow" };

// Katalog yönetimi `staff` modülünün yetkisine bağlıdır (F&B departmanı da düzenler);
// `settings` modülü yalnızca yöneticiye açıktır.
export default async function OrganizationSettingsPage() {
  const actor = await requirePolicyActor();
  if (!can(actor, "staff", "view")) notFound();

  const catalogs = await getOrganizationCatalogs(db, actor);
  // Tanımlamalar sayfası yalnızca sistem yöneticisine açıktır; geri bağlantı ona gösterilir.
  const canDefinitions = can(actor, "settings", "view");

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <PageHeader
        title="Kuruluş ayarları"
        description="Bölüm, unvan, görev yeri, vardiya şablonları ve personel rolleri."
        icon={<ENTITY_ICONS.venue className="text-amber-400" />}
        back={canDefinitions ? { href: "/admin/definitions", label: "Tanımlamalar" } : undefined}
        className="mb-4"
      />
      <OrganizationView
        catalogs={catalogs}
        access={{
          canCreate: can(actor, "staff", "create"),
          canEdit: can(actor, "staff", "edit"),
          canDelete: can(actor, "staff", "delete"),
        }}
      />
    </div>
  );
}
