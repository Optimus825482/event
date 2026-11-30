import { redirect } from "next/navigation";

/** Eski adres: ekip atama şablonları "Şablonlar" başlığının altına taşındı. */
export default function LegacyOrganizationTemplatesPage() {
  redirect("/fnb/templates/team");
}
