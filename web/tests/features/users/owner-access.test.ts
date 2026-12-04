import { afterEach, expect, it } from "vitest";
import { db } from "@/db/client";
import { loadMemberships, loadPermissions } from "@/features/auth/permissions";
import { ACCESS_MESSAGES, checkAccess } from "@/features/users/access-rules";
import { accessSummary, effectivePermissions, ROLE_CHOICES, usesDepartments } from "@/features/users/form-model";
import { createUser, updateUser } from "@/features/users/service";
import { adminActor, persistActor } from "../../helpers/actors";
import { deleteUsersById } from "../../helpers/cleanup";

const created: string[] = [];
afterEach(async () => {
  await deleteUsersById(created.splice(0));
});

it("owner üyeliksiz ve satırsız geçerli", () => expect(checkAccess("owner", [], [])).toBeNull());
it("owner'a departman verilemez", () =>
  expect(checkAccess("owner", [{ department: "fnb", level: "manager" }], [])).toBe(ACCESS_MESSAGES.ownerNoAccess));
it("owner'a izin satırı verilemez", () =>
  expect(
    checkAccess("owner", [], [{ module: "events", canView: true, canCreate: false, canEdit: false, canDelete: false }]),
  ).toBe(ACCESS_MESSAGES.ownerNoAccess));
it("owner etkin yetkileri yalnızca görüntüleme", () => {
  const rows = effectivePermissions("owner", [], []);
  expect(rows.length).toBeGreaterThan(0);
  expect(rows.every((r) => r.canView && !r.canCreate && !r.canEdit && !r.canDelete)).toBe(true);
});
it("rol seçenekleri", () => expect(ROLE_CHOICES).toContainEqual({ value: "owner", label: "Sahip (OMS)" }));
it("özet", () => expect(accessSummary("owner", [])).toBe("Sahip (OMS)"));
it("owner departman formu kullanmaz", () => expect(usesDepartments("owner")).toBe(false));

it("user → owner güncellemesi üyelikleri temizler", async () => {
  const admin = await persistActor(db, adminActor());
  created.push(admin.id);
  const user = await createUser(db, admin, {
    username: `own_${admin.id.slice(0, 8)}`,
    password: "Parola!2025-Test",
    role: "user",
    memberships: [{ department: "fnb", level: "member" }],
    permissions: [{ module: "events", canView: true, canCreate: false, canEdit: false, canDelete: false }],
  });
  created.push(user.id);
  expect(await loadPermissions(user.id)).toHaveLength(1);
  expect(await loadMemberships(user.id)).toHaveLength(1);

  const updated = await updateUser(db, admin, { id: user.id, role: "owner" });
  expect(updated.role).toBe("owner");
  expect(await loadMemberships(user.id)).toEqual([]);
  expect(await loadPermissions(user.id)).toEqual([]);
});
