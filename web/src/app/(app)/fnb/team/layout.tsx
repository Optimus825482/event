import type { ReactNode } from "react";
import { requirePolicyActor } from "@/features/auth/permissions";
import { TeamSectionTabs } from "@/features/staffing/components/team-section-tabs";
import { teamSectionTabs } from "@/features/staffing/team-sections";

/** F&B "Ekip" başlığı: `/fnb/team/*` sayfalarının üstünde `/staff` ile ortak sekme çubuğu. */
export default async function FnbTeamLayout({ children }: { children: ReactNode }) {
  const actor = await requirePolicyActor();
  return (
    <>
      <TeamSectionTabs tabs={teamSectionTabs(actor)} className="mx-auto max-w-6xl" />
      {children}
    </>
  );
}
