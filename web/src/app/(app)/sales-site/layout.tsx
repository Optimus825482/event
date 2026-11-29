import { notFound } from "next/navigation";
import type { ReactNode } from "react";
import { requirePolicyActor } from "@/features/auth/permissions";
import { inDepartment, isAdmin } from "@/features/auth/scope";

/** Satış sitesi yönetimi Entertainment'ın alanıdır; diğer departmanlar ve üyeliksiz kullanıcılar göremez. */
export default async function SalesSiteLayout({ children }: { children: ReactNode }) {
  const actor = await requirePolicyActor();
  if (!isAdmin(actor) && !inDepartment(actor, "entertainment")) notFound();
  return children;
}
