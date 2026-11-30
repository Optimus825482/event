import { redirect } from "next/navigation";

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

/** Eski liste adresi: Misafirler sayfasına yönlenir; arama ve sayfa parametreleri korunur. */
export default async function CustomersPage({ searchParams }: { searchParams: SearchParams }) {
  const params = await searchParams;
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    for (const item of Array.isArray(value) ? value : [value]) {
      if (item !== undefined) query.append(key, item);
    }
  }
  const qs = query.toString();
  redirect(qs ? `/guests?${qs}` : "/guests");
}
