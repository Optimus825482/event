import { notFound } from "next/navigation";
import type { ReactNode } from "react";
import { requirePolicyActor } from "@/features/auth/permissions";
import { inDepartment, isAdmin } from "@/features/auth/scope";

/** F&B bölümü yalnızca F&B üyelerine ve admine açıktır. */
export default async function FnbLayout({ children }: { children: ReactNode }) {
  const actor = await requirePolicyActor();
  if (!isAdmin(actor) && !inDepartment(actor, "fnb")) notFound();
  return children;
}
