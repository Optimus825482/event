import { notFound } from "next/navigation";
import type { ReactNode } from "react";
import { requirePolicyActor } from "@/features/auth/permissions";
import { inDepartment, isAdmin } from "@/features/auth/scope";

/** Check-in bölümü yalnızca Kapı · Check-in üyelerine ve admine açıktır. */
export default async function CheckInLayout({ children }: { children: ReactNode }) {
  const actor = await requirePolicyActor();
  if (!isAdmin(actor) && !inDepartment(actor, "checkin")) notFound();
  return children;
}
