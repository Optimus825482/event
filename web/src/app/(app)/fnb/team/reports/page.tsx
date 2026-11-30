import { redirect } from "next/navigation";
import { REVIEW_ROUTES } from "@/features/reviews/routes";

/** Eski adres: takım özeti "Raporlar" başlığına (`/fnb/reports`) taşındı. */
export default function LegacyLeaderReportsPage() {
  redirect(REVIEW_ROUTES.reports);
}
