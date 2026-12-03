import type { ShellGroup, ShellItem } from "./shell-nav";

/** `prefix` yolun kendisi ya da öncülüdür; önekteki `*` tek bir yol parçasına (ör. etkinlik kimliği) uyar. */
export function pathMatches(pathname: string, prefix: string): boolean {
  if (!prefix.includes("*")) return pathname === prefix || pathname.startsWith(`${prefix}/`);
  const want = prefix.split("/");
  const have = pathname.split("/");
  return have.length >= want.length && want.every((part, index) => part === "*" || part === have[index]);
}

/** Yola en uzun önekle uyan modül; hiçbiri uymazsa ilk modül (ör. ana sayfa, bildirimler). */
export function findActiveGroup(groups: readonly ShellGroup[], pathname: string): ShellGroup | undefined {
  let best: { group: ShellGroup; length: number } | undefined;
  for (const group of groups) {
    const prefixes = [...group.items.flatMap((i) => [i.href, ...(i.activePrefixes ?? [])]), ...group.extraPrefixes];
    for (const prefix of prefixes) {
      if (pathMatches(pathname, prefix) && (!best || prefix.length > best.length)) {
        best = { group, length: prefix.length };
      }
    }
  }
  return best?.group ?? groups[0];
}

/**
 * Bir öğe, yola tam uyduğunda ya da yolun öncülü olduğu hâlde daha uzun bir kardeş öğe
 * (ör. /fnb/team ve /fnb/team/events) yola uymuyorsa etkindir.
 */
export function isItemActive(pathname: string, item: ShellItem, siblings: readonly ShellItem[] = []): boolean {
  if (pathname === item.href) return true;
  const matched = [item.href, ...(item.activePrefixes ?? [])].filter((prefix) => pathMatches(pathname, prefix));
  if (matched.length === 0) return false;
  // Kendi sekme öneki de daha uzun bir kardeş öğeye yol verir (ör. /sales-site öneki ve /sales-site/insights öğesi).
  const longest = Math.max(...matched.map((prefix) => prefix.length));
  return !siblings.some((other) => other !== item && other.href.length > longest && pathMatches(pathname, other.href));
}

const ID_SEGMENT = /^(?:[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}|\d+)$/i;

const ROUTE_LABELS: Record<string, string> = {
  events: "Etkinlikler",
  fnb: "Pano",
  casino: "Pano",
  dashboard: "Pano",
  new: "Yeni",
  venue: "Yerleşim Planı",
  costs: "Giderler",
  "team-organization": "Ekip Organizasyonu",
  invitation: "Davetiye",
  reservations: "Rezervasyonlar",
  guests: "Misafirler",
  customers: "Misafirler",
  buyers: "Müşteriler",
  "open-tickets": "Açık Biletler",
  transfer: "Aktarım",
  definitions: "Tanımlamalar",
  host: "Karşılama",
  artists: "Sanatçılar",
  archive: "Arşiv",
  studio: "Stüdyo",
  "sales-site": "Satış Sitesi",
  "ticket-sales": "Bilet Satış",
  insights: "Site Trafik",
  "check-in": "Check-in",
  staff: "Ekip",
  venues: "Yerleşim Şablonları",
  templates: "Şablonlar",
  team: "Ekip",
  reports: "Raporlar",
  members: "Üyeler",
  reviews: "Değerlendirmeler",
  notifications: "Bildirimler",
  admin: "Yönetim",
  users: "Kullanıcılar",
  settings: "Ayarlar",
  "table-types": "Masa Tipleri",
  organization: "Organizasyon",
  import: "İçe Aktarma",
  assignments: "Atamalar",
  template: "Şablon",
  allocation: "Masa tahsisi",
  tables: "Masalar ve Satış",
  finance: "Finans",
  orders: "Siparişler",
};

export type Crumb = { label: string; href: string | null };

function humanize(segment: string): string {
  const text = decodeURIComponent(segment).replace(/-/g, " ");
  return text.charAt(0).toLocaleUpperCase("tr-TR") + text.slice(1);
}

/**
 * Yoldan kırıntı üretir. Kimlik segmenti "Detay" olur; yalnızca gerçek bir sayfaya çıkan
 * (menü yolu ya da kimlikli detay) ara kırıntılar bağlantı olur, sonuncusu bağlantısızdır.
 */
export function buildCrumbs(pathname: string, linkable: ReadonlySet<string>): Crumb[] {
  const segments = pathname.split("/").filter(Boolean);
  const crumbs: Crumb[] = [];
  segments.forEach((segment, index) => {
    const href = `/${segments.slice(0, index + 1).join("/")}`;
    const isId = ID_SEGMENT.test(segment);
    const isLast = index === segments.length - 1;
    // Modül kökü (/fnb) başka bir sayfanın üstündeyse kırıntı olmaz: rozet modülü zaten söyler ve
    // "Etkinlikler" bağlantısı ekip sayfalarının üst sayfası değildir.
    if (segment === "fnb" && index === 0 && !isLast) return;
    // Açık bilet siparişinin kendi detay sayfası yoktur; kimlik kırıntısı ölü bağlantı olurdu.
    if (isId && segments[index - 1] === "open-tickets") return;
    const label = isId ? "Detay" : (ROUTE_LABELS[segment] ?? humanize(segment));
    crumbs.push({ label, href: !isLast && (isId || linkable.has(href)) ? href : null });
  });
  return crumbs;
}
