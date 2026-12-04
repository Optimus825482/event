import { ADMIN_LABEL, OWNER_LABEL } from "@/components/layout/role-labels";
import {
  ceilingOf,
  DEPARTMENT_LABELS,
  grantableCeiling,
  LEVEL_LABELS,
  type Membership,
} from "@/features/auth/departments";
import type { Module, PermissionRow, Verb } from "@/features/auth/policy";
import type { Role } from "@/features/auth/roles";
import { PERMISSION_MODULES } from "./schemas";

export type PermissionModule = (typeof PERMISSION_MODULES)[number];

export const MODULE_LABELS: Record<PermissionModule, string> = {
  events: "Etkinlikler",
  reservations: "Rezervasyonlar",
  check_in: "Check-in",
  staff: "Personel",
  customers: "Müşteriler",
  venues: "Mekânlar",
  invitations: "Davetiyeler",
  notifications: "Bildirimler",
  reviews: "Değerlendirmeler",
  ticketing: "Bilet ve Satış",
  finance: "Finans",
  archive: "Arşiv ve Raporlar",
};

/** Fiil sırası ve `PermissionRow` bayrakları. */
export const VERB_FLAGS = [
  ["view", "canView", "Görüntüle"],
  ["create", "canCreate", "Oluştur"],
  ["edit", "canEdit", "Düzenle"],
  ["delete", "canDelete", "Sil"],
] as const satisfies readonly (readonly [Verb, keyof Omit<PermissionRow, "module">, string])[];

export type GridRow = { module: Module; label: string; verbs: Verb[] };

/** Yönetici Asistanı izin tablosunun açıklaması. */
export const ASSISTANT_GRANT_HINT =
  "Boş bırakılan modüller departman tavanının tamamını alır; seçim yapılan modüllerde yalnız seçilen izinler geçerlidir (silme yok).";

/** İzin tablosu satırları: üyeliklerin verilebilir tavanındaki modüller ve fiiller (asistan `delete` hariç). */
export function permissionGrid(memberships: readonly Membership[]): GridRow[] {
  const ceiling = grantableCeiling(memberships);
  return PERMISSION_MODULES.flatMap((module) => {
    const verbs = ceiling[module];
    return verbs && verbs.length > 0 ? [{ module, label: MODULE_LABELS[module], verbs: [...verbs] }] : [];
  });
}

/** Üyelik değişince tavan dışında kalan fiilleri kapatır; hiçbir fiili kalmayan satırı atar. */
export function pruneGrants(grants: readonly PermissionRow[], memberships: readonly Membership[]): PermissionRow[] {
  const ceiling = grantableCeiling(memberships);
  const pruned: PermissionRow[] = [];
  for (const grant of grants) {
    const allowed = ceiling[grant.module] ?? [];
    const row: PermissionRow = {
      module: grant.module,
      canView: grant.canView && allowed.includes("view"),
      canCreate: grant.canCreate && allowed.includes("create"),
      canEdit: grant.canEdit && allowed.includes("edit"),
      canDelete: grant.canDelete && allowed.includes("delete"),
    };
    if (row.canView || row.canCreate || row.canEdit || row.canDelete) pruned.push(row);
  }
  return pruned;
}

export type EffectiveRow = PermissionRow & { module: PermissionModule };

/**
 * Kullanıcının gerçekte aldığı modül yetkileri (`policy.ts` kararıyla aynı): sistem yöneticisi tüm
 * modüllerde tam yetkili; departman yöneticisi tavanın tamamını, asistan satır yoksa `delete` dışındaki
 * tavanı, satır varsa satırla tavanın kesişimini, kullanıcı ise yalnız izin satırındaki bayrakları alır.
 */
export function effectivePermissions(
  role: Role,
  memberships: readonly Membership[],
  permissions: readonly PermissionRow[],
): EffectiveRow[] {
  if (role === "admin") {
    return PERMISSION_MODULES.map((module) => ({
      module,
      canView: true,
      canCreate: true,
      canEdit: true,
      canDelete: true,
    }));
  }
  if (role === "owner") {
    return PERMISSION_MODULES.map((module) => ({
      module,
      canView: true,
      canCreate: false,
      canEdit: false,
      canDelete: false,
    }));
  }
  const hasRow = new Set(permissions.map((row) => row.module));
  const granted = (module: Module, flag: keyof Omit<PermissionRow, "module">) =>
    permissions.some((row) => row.module === module && row[flag]);
  const rows: EffectiveRow[] = [];
  for (const mod of PERMISSION_MODULES) {
    const row: EffectiveRow = { module: mod, canView: false, canCreate: false, canEdit: false, canDelete: false };
    for (const [verb, flag] of VERB_FLAGS) {
      row[flag] = memberships.some(({ department, level }) => {
        if (!ceilingOf(department, mod).includes(verb)) return false;
        if (level === "manager") return true;
        const allowedByRow = granted(mod, flag);
        return level === "assistant" ? verb !== "delete" && (!hasRow.has(mod) || allowedByRow) : allowedByRow;
      });
    }
    if (row.canView || row.canCreate || row.canEdit || row.canDelete) rows.push(row);
  }
  return rows;
}

/** Liste sütunu: "Sistem Yöneticisi" ya da "Departman · Düzey, …". */
export function accessSummary(role: Role, memberships: readonly Membership[]): string {
  if (role === "admin") return ADMIN_LABEL;
  if (role === "owner") return OWNER_LABEL;
  if (memberships.length > 0) {
    return memberships.map((m) => `${DEPARTMENT_LABELS[m.department]} · ${LEVEL_LABELS[m.level]}`).join(", ");
  }
  return "Departman atanmamış";
}

/** Rol seçimi: yönetici, departman kullanıcısı ve salt-okunur sahip. */
export const ROLE_CHOICES = [
  { value: "admin", label: ADMIN_LABEL },
  { value: "user", label: "Departman kullanıcısı" },
  { value: "owner", label: OWNER_LABEL },
] as const;

/** Rolün departman ve izin alanları var mı? (Sistem yöneticisi için gizlenir.) */
export function usesDepartments(role: Role): boolean {
  return role === "user";
}
