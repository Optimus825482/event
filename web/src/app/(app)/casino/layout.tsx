import { notFound } from "next/navigation";
import type { ReactNode } from "react";
import { requirePolicyActor } from "@/features/auth/permissions";
import { inDepartment, isAdmin } from "@/features/auth/scope";

/** Casino panosu yalnızca Casino üyelerine ve admine açıktır. */
export default async function CasinoLayout({ children }: { children: ReactNode }) {
  const actor = await requirePolicyActor();
  if (!isAdmin(actor) && !inDepartment(actor, "casino")) notFound();
  return children;
}
