import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PageHeader } from "@/components/layout/page-header";
import { ENTITY_ICONS } from "@/components/ui/icons";
import { db } from "@/db/client";
import { requirePolicyActor } from "@/features/auth/permissions";
import { can } from "@/features/auth/policy";
import { SettingsForm } from "@/features/settings/components/settings-form";
import { getSecurityOverview } from "@/features/settings/security-queries";
import { getSettings } from "@/features/settings/service";
import { currentSessionId } from "@/features/users/current-session";
import { isAdmin } from "@/features/auth/scope";
import { getDemoStatus } from "@/features/demo/service";

export const metadata: Metadata = { title: "Ayarlar | EventFlow" };

export default async function SettingsPage() {
  const actor = await requirePolicyActor();
  if (!can(actor, "settings", "view")) notFound();
  const settings = await getSettings(db, actor);
  const security = isAdmin(actor) ? await getSecurityOverview(db, actor, await currentSessionId()) : null;
  const demo = isAdmin(actor) ? await getDemoStatus(db, actor) : null;

  return (
    <div className="mx-auto max-w-4xl">
      <PageHeader
        title="Sistem ayarları"
        description="Firma, e-posta ve bildirim ayarlarını yönetin"
        icon={<ENTITY_ICONS.settings className="text-amber-400" />}
      />
      {can(actor, "settings", "edit") ? (
        <SettingsForm settings={settings} security={security} demo={demo} />
      ) : (
        <p className="text-sm text-slate-400">Ayarları düzenleme yetkiniz yok.</p>
      )}
    </div>
  );
}
