import { ArrowLeft, LayoutGrid } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { EmptyState } from "@/components/layout/empty-state";
import { PageHeader } from "@/components/layout/page-header";
import { db } from "@/db/client";
import { requirePolicyActor } from "@/features/auth/permissions";
import { authorize, can } from "@/features/auth/policy";
import { OrganizationTemplateTable } from "@/features/staffing/components/template-table";
import { listOrganizationTemplates } from "@/features/staffing/templates-service";

export const metadata: Metadata = { title: "Ekip Atama Şablonları | EventFlow" };

export default async function OrganizationTemplatesPage() {
  const actor = await requirePolicyActor();
  authorize(actor, "staff", "view");
  const templates = await listOrganizationTemplates(db, actor);
  const canDelete = can(actor, "staff", "delete");

  return (
    <div className="mx-auto max-w-4xl">
      <Link href="/fnb" className="mb-4 inline-flex items-center gap-1 text-sm text-slate-400 hover:text-white">
        <ArrowLeft aria-hidden className="size-4" />
        F&B Panosu
      </Link>
      <PageHeader
        title="Ekip Atama Şablonları"
        description="Kayıtlı ekip, masa grubu ve atama şablonları."
        icon={
          <div className="flex size-10 items-center justify-center rounded-lg bg-amber-500/20 text-amber-400">
            <LayoutGrid aria-hidden className="size-5" />
          </div>
        }
      />

      {templates.length === 0 ? (
        <EmptyState
          icon={<LayoutGrid aria-hidden />}
          title="Kayıtlı şablon yok"
          description="Şablonlar etkinlik ekip organizasyonu ekranında oluşturulur."
        />
      ) : (
        <>
          <OrganizationTemplateTable templates={templates} canDelete={canDelete} />
          <p className="mt-3 text-sm text-slate-500">Şablonlar etkinlik ekip organizasyonu ekranında oluşturulur ve uygulanır.</p>
        </>
      )}
    </div>
  );
}
