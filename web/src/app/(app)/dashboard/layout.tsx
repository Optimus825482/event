import { notFound } from "next/navigation";
import type { ReactNode } from "react";
import { requirePolicyActor } from "@/features/auth/permissions";
import { inDepartment, isAdmin } from "@/features/auth/scope";

/** Entertainment panosu yalnızca Entertainment üyelerine ve admine açıktır. */
export default async function EntertainmentDashboardLayout({ children }: { children: ReactNode }) {
  const actor = await requirePolicyActor();
  if (!isAdmin(actor) && !inDepartment(actor, "entertainment")) notFound();
  return children;
}
