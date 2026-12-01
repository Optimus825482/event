import { describe, expect, it } from "vitest";
import type { Membership } from "@/features/auth/departments";
import type { PermissionRow } from "@/features/auth/policy";
import { accessSummary, effectivePermissions, permissionGrid, pruneGrants } from "@/features/users/form-model";

const fnbMember: Membership = { department: "fnb", level: "member" };
const casinoMember: Membership = { department: "casino", level: "member" };

function row(module: PermissionRow["module"], verbs: ("view" | "create" | "edit" | "delete")[]): PermissionRow {
  return {
    module,
    canView: verbs.includes("view"),
    canCreate: verbs.includes("create"),
    canEdit: verbs.includes("edit"),
    canDelete: verbs.includes("delete"),
  };
}

describe("permissionGrid", () => {
  it("Entertainment kullanıcısı için izin tablosu yeni modülleri etiketleriyle içerir", () => {
    const grid = permissionGrid([{ department: "entertainment", level: "member" }]);
    expect(grid.slice(-3).map((r) => [r.module, r.label])).toEqual([
      ["ticketing", "Bilet ve Satış"],
      ["finance", "Finans"],
      ["archive", "Arşiv ve Raporlar"],
    ]);
  });

  it("F&B kullanıcısı için tavandaki modülleri PERMISSION_MODULES sırasıyla verir", () => {
    const grid = permissionGrid([fnbMember]);
    expect(grid.map((g) => g.module)).toEqual(["events", "notifications", "venues", "staff", "reviews"]);
    const verbs = (module: string) => grid.find((g) => g.module === module)?.verbs;
    const full = ["view", "create", "edit", "delete"];
    expect(verbs("venues")).toEqual(full);
    expect(verbs("staff")).toEqual(full);
    expect(verbs("reviews")).toEqual(full);
    expect(verbs("events")).toEqual(["view"]);
    expect(verbs("notifications")).toEqual(["view"]);
    expect(grid.find((g) => g.module === "venues")?.label).toBe("Mekânlar");
  });

  it("checkin kullanıcısı için izin tablosu bildirim, rezervasyon, müşteri ve check-in tavanını içerir", () => {
    const grid = permissionGrid([{ department: "checkin", level: "member" }]);
    expect(grid).toEqual([
      { module: "notifications", label: "Bildirimler", verbs: ["view"] },
      { module: "reservations", label: "Rezervasyonlar", verbs: ["view", "create"] },
      { module: "customers", label: "Müşteriler", verbs: ["view", "create"] },
      { module: "check_in", label: "Check-in", verbs: ["view", "create", "edit", "delete"] },
    ]);
  });

  it("yönetici tabloya modül eklemez, asistan delete hariç tavanı verir", () => {
    expect(permissionGrid([{ department: "fnb", level: "manager" }])).toEqual([]);
    const grid = permissionGrid([{ department: "fnb", level: "assistant" }]);
    expect(grid.map((g) => g.module)).toEqual(["events", "notifications", "venues", "staff", "reviews"]);
    expect(grid.find((g) => g.module === "venues")?.verbs).toEqual(["view", "create", "edit"]);
  });

  it("birden çok departmanın tavanı birleşir", () => {
    const grid = permissionGrid([fnbMember, casinoMember]);
    expect(grid.find((g) => g.module === "venues")?.verbs).toEqual(["view", "create", "edit", "delete"]);
    expect(grid.map((g) => g.module)).toContain("customers");
  });
});

describe("pruneGrants", () => {
  it("üyelik kalkınca tavan dışı modül satırını atar", () => {
    const grants = [row("venues", ["view", "edit"]), row("reservations", ["view"])];
    expect(pruneGrants(grants, [casinoMember])).toEqual([row("venues", ["view"]), row("reservations", ["view"])]);
    expect(pruneGrants(grants, [])).toEqual([]);
  });

  it("tavan dışındaki fiilleri kapatır", () => {
    expect(pruneGrants([row("events", ["view", "edit"])], [fnbMember])).toEqual([row("events", ["view"])]);
  });

  it("tavan içindeki satırlara dokunmaz; yönetici düzeyi tüm satırları atar", () => {
    const grants = [row("venues", ["view", "create"]), row("staff", ["view", "create"])];
    expect(pruneGrants(grants, [fnbMember])).toEqual(grants);
    expect(pruneGrants(grants, [{ department: "fnb", level: "manager" }])).toEqual([]);
  });

  it("asistan üyeliğinde delete kapatılır", () => {
    expect(pruneGrants([row("check_in", ["view", "create", "edit", "delete"])], [{ department: "checkin", level: "assistant" }])).toEqual([
      row("check_in", ["view", "create", "edit"]),
    ]);
  });
});

describe("effectivePermissions", () => {
  const fbAssistant: Membership = { department: "fnb", level: "assistant" };

  it("sistem yöneticisi tüm modüllerde tam yetkili", () => {
    const rows = effectivePermissions("admin", [], []);
    expect(rows).toHaveLength(12);
    expect(rows.every((r) => r.canView && r.canCreate && r.canEdit && r.canDelete)).toBe(true);
  });

  it("asistan satır yoksa tavanın tamamını (delete hariç) alır", () => {
    const rows = effectivePermissions("user", [fbAssistant], []);
    expect(rows.map((r) => r.module)).toEqual(["events", "notifications", "venues", "staff", "reviews"]);
    expect(rows.find((r) => r.module === "venues")).toEqual(row("venues", ["view", "create", "edit"]));
    expect(rows.find((r) => r.module === "staff")).toEqual(row("staff", ["view", "create", "edit"]));
    expect(rows.find((r) => r.module === "events")).toEqual(row("events", ["view"]));
  });

  it("asistan satırı varsa yalnız satırdaki izinler geçerlidir", () => {
    const rows = effectivePermissions("user", [fbAssistant], [row("venues", ["view"]), row("staff", ["view", "create"])]);
    expect(rows).toContainEqual(row("venues", ["view"]));
    expect(rows).toContainEqual(row("staff", ["view", "create"]));
    expect(rows.find((r) => r.module === "venues")?.canCreate).toBe(false);
    expect(rows.find((r) => r.module === "staff")?.canEdit).toBe(false);
    // Satır verilmeyen modül tavanın tamamını korur.
    expect(rows.find((r) => r.module === "reviews")).toEqual(row("reviews", ["view", "create", "edit"]));
  });

  it("member yalnız izin satırını alır, manager tavanın tamamını alır", () => {
    expect(effectivePermissions("user", [fnbMember], [])).toEqual([]);
    const memberRows = effectivePermissions("user", [fnbMember], [row("venues", ["view", "create"])]);
    expect(memberRows).toEqual([row("venues", ["view", "create"])]);
    const managerRows = effectivePermissions("user", [{ department: "fnb", level: "manager" }], []);
    expect(managerRows.find((r) => r.module === "staff")).toEqual(row("staff", ["view", "create", "edit", "delete"]));
  });

  it("asistan ile member üyeliği birleşince member'ın delete izni korunur", () => {
    const rows = effectivePermissions("user", [fbAssistant, casinoMember], [
      row("reservations", ["view", "create"]),
    ]);
    expect(rows.find((r) => r.module === "reservations")).toEqual(row("reservations", ["view", "create"]));
    expect(rows.find((r) => r.module === "venues")).toEqual(row("venues", ["view", "create", "edit"]));
  });
});

describe("accessSummary", () => {
  it("sistem yöneticisi", () => {
    expect(accessSummary("admin", [])).toBe("Sistem Yöneticisi");
  });

  it("departman ve düzeyleri sırayla yazar", () => {
    expect(
      accessSummary("user", [
        { department: "fnb", level: "manager" },
        { department: "casino", level: "member" },
      ]),
    ).toBe("Food & Beverage · Yönetici, Casino · Kullanıcı");
    expect(accessSummary("user", [{ department: "entertainment", level: "assistant" }])).toBe(
      "Entertainment · Yönetici Asistanı",
    );
  });

  it("üyeliksiz kullanıcı", () => {
    expect(accessSummary("user", [])).toBe("Departman atanmamış");
  });
});
