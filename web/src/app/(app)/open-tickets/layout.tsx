import { notFound } from "next/navigation";
import type { ReactNode } from "react";
import { requirePolicyActor } from "@/features/auth/permissions";
import { inDepartment, isAdmin } from "@/features/auth/scope";
import { SaleTabs } from "@/features/ticketing/components/sale-tabs";

/** Açık biletler yalnızca Entertainment üyelerine ve admine açıktır. */
export default async function OpenTicketsLayout({ children }: { children: ReactNode }) {
  const actor = await requirePolicyActor();
  if (!isAdmin(actor) && !inDepartment(actor, "entertainment")) notFound();
  return (
    <>
      <SaleTabs actor={actor} active="open" />
      {children}
    </>
  );
}
