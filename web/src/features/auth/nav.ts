import { ARCHIVE_READY } from "@/features/archive/ready";
import { PANEL_NAME } from "@/features/monitor/constants";
import type { Department } from "./departments";
import { can, type Module, type PolicyActor, type Verb } from "./policy";
import { inDepartment, isAdmin, ownTeamOnly } from "./scope";

/** Menü grupları: üç departman + yetkiyle açılan ortak gruplar. `general` yalnızca zil/profil menüsünden erişilir. */
export type NavGroupKey = "entertainment" | "fnb" | "casino" | "check_in" | "admin" | "general";
export type NavAccent = "blue" | "purple" | "emerald" | "amber" | "cyan" | "slate";
/** Lucide simge anahtarı; sunucudan istemciye bileşen geçirilemediğinden ad olarak taşınır. */
export type NavIconName =
  | "calendar"
  | "users"
  | "layout-template"
  | "mail"
  | "star"
  | "ticket"
  | "user-round"
  | "contact"
  | "scan-line"
  | "shield"
  | "settings"
  | "table"
  | "bell"
  | "layout-dashboard"
  | "bar-chart"
  | "archive"
  | "music"
  | "image"
  | "wallet"
  | "activity"
  | "palette";

export type NavItem = {
  href: string;
  label: string;
  /** Yetki modülü (`policy.ts`). */
  module: Module;
  /** Öğenin gerektirdiği fiil; varsayılan `view` (örn. masa tipleri yönetimi `edit` ister). */
  verb?: Verb;
  /** Sayfa ayrıca bu modülün görüntüleme iznini de ister (örn. `/fnb` etkinlik listeler). */
  alsoRequires?: Module;
  /** Bu modüllerden en az birinin görüntüleme izni yeterlidir (örn. Stüdyo: etkinlik veya davetiye). */
  anyOf?: readonly Module[];
  group: NavGroupKey;
  icon: NavIconName;
  /** Menüde ayrı öğesi olmayan ama bu öğenin sekmesi sayılan yollar; öğe bu yollarda da etkin görünür. */
  activePrefixes?: readonly string[];
  /** `false` ise sayfa henüz yayında değildir; öğe kimseye (admin dâhil) gösterilmez. */
  ready?: boolean;
};

export type NavGroup = {
  key: NavGroupKey;
  label: string;
  accent: NavAccent;
  icon: NavIconName;
  /**
   * Doluysa grup yalnızca admine ve bu departmanların üyelerine görünür; `null` ise yalnızca
   * öğelerin modül izni belirler.
   */
  departments: readonly Department[] | null;
  /**
   * Menüde öğesi olmayan ama bu modüle ait sayfa yolları (etkin modülü bulmak için). `*` tek bir yol
   * parçasına uyar: etkinliğin yerleşim sayfası deseni, Entertainment'ın `/events` önekinden uzun olduğu için kazanır.
   */
  extraPrefixes: readonly string[];
};

export const NAV_GROUPS: readonly NavGroup[] = [
  { key: "entertainment", label: "Entertainment", accent: "blue", icon: "calendar", departments: ["entertainment"], extraPrefixes: [] },
  { key: "fnb", label: "Food & Beverage", accent: "cyan", icon: "star", departments: ["fnb"], extraPrefixes: ["/import/assignments", "/import/template", "/events/*/venue", "/events/*/team-organization"] },
  { key: "casino", label: "Casino", accent: "purple", icon: "ticket", departments: ["casino"], extraPrefixes: ["/import/reservations"] },
  { key: "check_in", label: "Check-in", accent: "emerald", icon: "scan-line", departments: ["checkin"], extraPrefixes: [] },
  { key: "admin", label: "Sistem Yönetimi", accent: "amber", icon: "shield", departments: null, extraPrefixes: [] },
  { key: "general", label: "Genel", accent: "slate", icon: "bell", departments: null, extraPrefixes: [] },
];

/**
 * Uygulama menüsünün TEK kaynağı. Yeni sayfalar bu listeye eklenmez; `(app)` altındaki
 * rotalar zaten buradaki yollara karşılık gelir.
 */
export const NAV_ITEMS: readonly NavItem[] = [
  // Entertainment: tanımla → fiyatla → sat → arşivle/raporla sırasıyla.
  { href: "/dashboard", label: "Pano", module: "events", group: "entertainment", icon: "layout-template" },
  { href: "/events", label: "Etkinlikler", module: "events", group: "entertainment", icon: "calendar" },
  { href: "/artists", label: "Sanatçılar", module: "archive", group: "entertainment", icon: "music", ready: ARCHIVE_READY },
  { href: "/finance", label: "Finans", module: "finance", group: "entertainment", icon: "wallet" },
  // Bilet Satış: müşteriler (siteden bilet alanlar; Casino'nun "misafir" kayıtlarından ayrıdır), satış sitesi
  // ve görsel tasarım stüdyosu sekmeleri. Giriş, aktörün erişebildiği ilk sekmeye yönlenir.
  {
    href: "/ticket-sales",
    label: "Bilet Satış",
    module: "ticketing",
    anyOf: ["ticketing", "events", "invitations"],
    group: "entertainment",
    icon: "ticket",
    activePrefixes: ["/buyers", "/open-tickets", "/sales-site", "/studio", "/templates"],
  },
  // Site Trafik: satış sitesinin ziyaretçi ilgisi raporu (Bilet Satış › Satış Sitesi altındaki sayfanın kısayolu).
  { href: "/sales-site/insights", label: "Site Trafik", module: "events", group: "entertainment", icon: "activity" },
  { href: "/archive", label: "Arşiv", module: "archive", group: "entertainment", icon: "archive", ready: ARCHIVE_READY },
  { href: "/reports", label: "Raporlar", module: "archive", group: "entertainment", icon: "bar-chart", ready: ARCHIVE_READY },
  // Food & Beverage: yerleşim → ekip/hiyerarşi → değerlendirme → rapor sırasıyla.
  { href: "/fnb", label: "Pano", module: "venues", alsoRequires: "events", group: "fnb", icon: "layout-dashboard" },
  { href: "/fnb/events", label: "Etkinlikler", module: "venues", alsoRequires: "events", group: "fnb", icon: "calendar" },
  // Şablonlar: yerleşim şablonları (`/venues`) ve ekip atama şablonları (`/fnb/templates/team`) sekmeleri.
  { href: "/fnb/templates", label: "Şablonlar", module: "venues", anyOf: ["venues", "staff"], group: "fnb", icon: "layout-template", activePrefixes: ["/venues"] },
  // Ekip: personel ve ekipler (`/staff`), kaptanın kendi ekibi ve değerlendirmeler (`/fnb/team/*`) sekmeleri.
  { href: "/fnb/team", label: "Ekip", module: "reviews", anyOf: ["reviews", "staff"], group: "fnb", icon: "users", activePrefixes: ["/staff"] },
  { href: "/fnb/reports", label: "Raporlar", module: "reviews", anyOf: ["reviews", "staff"], group: "fnb", icon: "bar-chart" },
  // Casino: ayır → rezerve et → karşıla → raporla sırasıyla.
  { href: "/casino", label: "Pano", module: "reservations", group: "casino", icon: "layout-dashboard" },
  { href: "/reservations", label: "Rezervasyonlar", module: "reservations", group: "casino", icon: "ticket" },
  { href: "/casino/host", label: "Karşılama", module: "reservations", group: "casino", icon: "scan-line" },
  // Misafir: Casino'nun kendi kaydı. Eski `/customers` adresi buraya yönlenir; detay `/customers/[id]` kalır.
  { href: "/guests", label: "Misafirler", module: "customers", group: "casino", icon: "contact", activePrefixes: ["/customers"] },
  { href: "/casino/reports", label: "Raporlar", module: "reservations", group: "casino", icon: "bar-chart" },
  { href: "/check-in", label: "Check-in", module: "check_in", group: "check_in", icon: "scan-line" },
  // Eventflow OMS: salt-okunur izleme paneli (owner yalnızca burayı görür; admin buradan geçer).
  { href: "/oms", label: PANEL_NAME, module: "users", group: "admin", icon: "activity" },
  { href: "/admin", label: "Yönetim Paneli", module: "users", group: "admin", icon: "shield" },
  { href: "/admin/users", label: "Kullanıcılar", module: "users", group: "admin", icon: "users" },
  // Tanımlamalar: masa tipleri ve kuruluş katalogları. Tanımları sistem yöneticisi yapar; sınıflandırmayı
  // etkinlik planlanırken Entertainment seçer.
  { href: "/admin/definitions", label: "Tanımlamalar", module: "settings", group: "admin", icon: "table", activePrefixes: ["/settings/table-types", "/settings/organization"] },
  { href: "/admin/settings", label: "Sistem Ayarları", module: "settings", group: "admin", icon: "settings" },
  // Arayüz arşivi: simge ve bileşen vitrini (sayfa yalnızca admine açılır).
  { href: "/admin/ui-kit", label: "Arayüz Arşivi", module: "settings", group: "admin", icon: "palette" },
  { href: "/notifications", label: "Bildirimler", module: "notifications", group: "general", icon: "bell" },
];

export type NavGroupView = NavGroup & { items: NavItem[] };

const GROUPS_BY_KEY = new Map(NAV_GROUPS.map((group) => [group.key, group]));

/** Departman kapsamlı grup yalnızca üyesine görünür (admin kapsama bağlı değildir). */
function groupAllows(actor: PolicyActor, group: NavGroup): boolean {
  if (group.departments === null || isAdmin(actor)) return true;
  return group.departments.some((department) => inDepartment(actor, department));
}

/** Aktörün grubunu görebildiği ve `view` yetkisi olan menü öğeleri (liste sırası korunur). */
export function visibleNavItems(actor: PolicyActor): NavItem[] {
  return NAV_ITEMS.filter((item) => {
    if (item.ready === false) return false;
    const group = GROUPS_BY_KEY.get(item.group);
    if (!group || !groupAllows(actor, group)) return false;
    if (item.alsoRequires && !can(actor, item.alsoRequires, "view")) return false;
    if (item.anyOf) {
      return item.anyOf.some((module) => can(actor, module, item.verb ?? "view", navResource(actor, module)));
    }
    return can(actor, item.module, item.verb ?? "view", navResource(actor, item.module));
  });
}

/** Görünür öğeleri modüllere böler; öğesi olmayan modül atılır. */
export function visibleNavGroups(actor: PolicyActor): NavGroupView[] {
  const items = visibleNavItems(actor);
  return NAV_GROUPS.map((group) => ({ ...group, items: items.filter((item) => item.group === group.key) })).filter(
    (group) => group.items.length > 0,
  );
}

// `reviews` modülünde kendi ekibiyle sınırlı aktör yalnızca değerlendirebildiklerini görür; menüde modülün
// görünmesi için aktörün bir değerlendirici olduğu varsayılır. Gerçek denetim sayfa/action içinde yapılır.
function navResource(actor: PolicyActor, module: Module) {
  if (module === "reviews" && ownTeamOnly(actor) && actor.staffId !== null) {
    return { reviewerStaffIds: [actor.staffId] };
  }
  return undefined;
}
