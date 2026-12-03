import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import { PageHeader } from "@/components/layout/page-header";
import { ACTION_ICONS, ENTITY_ICONS } from "@/components/ui/icons";
import { SURFACE_INSET, SURFACE_INTERACTIVE, SURFACE_PADDING } from "@/components/ui/surface";
import { cn } from "@/lib/utils";
import { requirePolicyActor } from "@/features/auth/permissions";
import { authorize } from "@/features/auth/policy";

export const metadata: Metadata = { title: "Tanımlamalar | EventFlow" };

function DefinitionCard({
  href,
  title,
  description,
  icon,
  hover,
}: {
  href: string;
  title: string;
  description: string;
  icon: ReactNode;
  hover: string;
}) {
  return (
    <Link
      href={href}
      className={cn(SURFACE_INTERACTIVE, SURFACE_PADDING.md, "group flex min-w-0 flex-col", hover)}
    >
      <div className="mb-4 flex items-center justify-between">
        {icon}
        <ACTION_ICONS.next
          aria-hidden
          className="size-5 text-slate-500 transition-colors duration-200 ease-out-quint group-hover:text-slate-300"
        />
      </div>
      <h2 className="mb-1 text-lg font-semibold break-words text-white">{title}</h2>
      <p className="text-sm text-slate-400">{description}</p>
    </Link>
  );
}

/** Sistem Yönetimi → Tanımlamalar: masa tipleri ve kuruluş katalogları. Yalnızca sistem yöneticisi. */
export default async function DefinitionsPage() {
  const actor = await requirePolicyActor();
  authorize(actor, "settings", "view");

  return (
    <div className="mx-auto max-w-5xl">
      <PageHeader
        title="Tanımlamalar"
        description="Departmanların ortak kullandığı tanımlar"
        icon={<ENTITY_ICONS.definition className="text-amber-400" />}
      />
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <DefinitionCard
          href="/settings/table-types"
          title="Masa Tipleri"
          description="Masa tipi adı, rengi, şekli, kapasitesi ve taban fiyatı."
          hover="hover:border-amber-500/50"
          icon={
            <div className="flex size-12 items-center justify-center rounded-xl bg-amber-500/20">
              <ENTITY_ICONS.table aria-hidden className="size-6 text-amber-400" />
            </div>
          }
        />
        <DefinitionCard
          href="/settings/organization"
          title="Kuruluş Katalogları"
          description="Bölüm, unvan, görev yeri, vardiya şablonları ve personel rolleri."
          hover="hover:border-emerald-500/50"
          icon={
            <div className="flex size-12 items-center justify-center rounded-xl bg-emerald-500/20">
              <ENTITY_ICONS.venue aria-hidden className="size-6 text-emerald-400" />
            </div>
          }
        />
      </div>
      <p className={cn(SURFACE_INSET, SURFACE_PADDING.sm, "mt-6 text-sm text-slate-400")}>
        Masa tipi tanımlarını sistem yöneticisi yapar. Bir etkinlikte hangi masanın hangi tipte olacağını
        (sınıflandırmayı) etkinlik planlanırken Entertainment seçer; F&amp;B salon yerleşiminde bu tipleri kullanır.
      </p>
    </div>
  );
}
