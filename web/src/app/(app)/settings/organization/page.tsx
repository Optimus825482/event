import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, Building2 } from "lucide-react";
import { PageHeader } from "@/components/layout/page-header";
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
        title="Kuruluş ayarları"
        description="Bölüm, unvan, görev yeri, vardiya şablonları ve personel rolleri."
        icon={<div className="flex h-10 w-10 items-center justify-center rounded-lg bg-amber-500/20 text-amber-400"><Building2 className="h-5 w-5" aria-hidden="true" /></div>}
        className="mb-0"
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
