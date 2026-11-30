import { notFound, redirect } from "next/navigation";
import { requirePolicyActor } from "@/features/auth/permissions";
import { firstSaleTabHref } from "@/features/ticketing/sale-sections";

/** "Bilet Satış" menü girişi: aktörün erişebildiği ilk sekmeye yönlenir (müşteriler, satış sitesi, stüdyo). */
export default async function TicketSalesPage() {
  const actor = await requirePolicyActor();
  const href = firstSaleTabHref(actor);
  if (!href) notFound();
  redirect(href);
}
