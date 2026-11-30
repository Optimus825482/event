import { notFound, redirect } from "next/navigation";
import { requirePolicyActor } from "@/features/auth/permissions";
import { firstTemplateTabHref } from "@/features/venue/template-sections";

/** "Şablonlar" menü girişi: aktörün erişebildiği ilk sekmeye yönlenir (yerleşim, yoksa ekip şablonları). */
export default async function FnbTemplatesPage() {
  const actor = await requirePolicyActor();
  const href = firstTemplateTabHref(actor);
  if (!href) notFound();
  redirect(href);
}
