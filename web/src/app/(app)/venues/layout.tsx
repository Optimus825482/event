import { notFound } from "next/navigation";
import type { ReactNode } from "react";
import { requirePolicyActor } from "@/features/auth/permissions";
import { inDepartment, isAdmin } from "@/features/auth/scope";

/**
 * Yerleşim şablonları listesi yalnızca F&B'ye açıktır. Etkinliğe özel yerleşim sayfası
 * (`/events/[id]/venue`) bu düzenin dışındadır; Entertainment yerleşimi görebilmelidir.
 */
export default async function VenuesLayout({ children }: { children: ReactNode }) {
  const actor = await requirePolicyActor();
  if (!isAdmin(actor) && !inDepartment(actor, "fnb")) notFound();
  return children;
}
