import type { ReactNode } from "react";
import { requirePolicyActor } from "@/features/auth/permissions";
import { SaleTabs } from "@/features/ticketing/components/sale-tabs";

/** Stüdyo, "Bilet Satış" başlığının bir sekmesidir; yetki denetimi sayfanın kendisindedir. */
export default async function StudioLayout({ children }: { children: ReactNode }) {
  const actor = await requirePolicyActor();
  return (
    <>
      <SaleTabs actor={actor} active="studio" />
      {children}
    </>
  );
}
