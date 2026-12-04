import { Check } from "lucide-react";
import type { Membership } from "@/features/auth/departments";
import type { PermissionRow } from "@/features/auth/policy";
import type { Role } from "@/features/auth/roles";
import { OWNER_LABEL } from "@/components/layout/role-labels";
import { accessSummary, effectivePermissions, MODULE_LABELS, VERB_FLAGS } from "../form-model";

/**
 * Kullanıcının gerçekte aldığı yetkilerin salt-okunur özeti: rol/departman/düzey ile modül başına
 * görüntüleme, oluşturma, düzenleme ve silme işaretleri. Asistan satırı olmayan modüllerde tavanın
 * tamamı, member için yalnız izin satırları, admin için tüm yetkiler gösterilir.
 */
export function EffectivePermissions({
  role,
  memberships,
  permissions,
}: {
  role: Role;
  memberships: readonly Membership[];
  permissions: readonly PermissionRow[];
}) {
  const rows = effectivePermissions(role, memberships, permissions);
  const reviewsNeedStaff =
    role === "user" &&
    rows.some((row) => row.module === "reviews") &&
    !memberships.some((m) => m.department === "fnb" && m.level !== "member");

  return (
    <div className="min-w-0 space-y-3">
      <p className="text-sm text-muted-foreground">
        {role === "admin"
          ? "Sistem Yöneticisi · tüm yetkiler"
          : role === "owner"
            ? `${OWNER_LABEL} · yalnızca görüntüleme`
            : accessSummary(role, memberships)}
      </p>
      {rows.length > 0 ? (
        <div className="overflow-x-auto">
          <table className="w-full min-w-max text-sm">
            <thead>
              <tr className="border-b text-left text-muted-foreground">
                <th className="py-2 pr-4 font-medium whitespace-nowrap">Modül</th>
                {VERB_FLAGS.map(([, , label]) => (
                  <th key={label} className="py-2 pr-4 font-medium whitespace-nowrap">
                    {label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.module} className="border-b last:border-0">
                  <td className="py-2 pr-4">{MODULE_LABELS[row.module]}</td>
                  {VERB_FLAGS.map(([verb, flag]) => (
                    <td key={verb} className="py-2 pr-4">
                      {row[flag] ? (
                        <Check className="h-4 w-4 text-emerald-600" aria-label="Var" />
                      ) : (
                        <span className="text-muted-foreground" aria-hidden="true">
                          –
                        </span>
                      )}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <p className="text-sm text-muted-foreground">Tanımlı yetki yok.</p>
      )}
      {reviewsNeedStaff ? (
        <p className="text-sm text-muted-foreground">
          Değerlendirmeler için ayrıca değerlendirici personel kaydı gerekir.
        </p>
      ) : null}
    </div>
  );
}
