import { describe, expect, it } from "vitest";
import { can, MODULES, VERBS } from "@/features/auth/policy";
import { ROLES } from "@/features/auth/roles";
import { actorLabel } from "@/components/layout/role-labels";
import { ownerActor } from "../../helpers/actors";

const owner = ownerActor();
const viewable = MODULES.filter((m) => m !== "users" && m !== "settings");

describe("owner rolü", () => {
  it("ROLES owner içerir", () => expect(ROLES).toContain("owner"));
  it.each(viewable)("%s modülünü görüntüler", (m) => expect(can(owner, m, "view")).toBe(true));
  it.each(MODULES.flatMap((m) => VERBS.filter((v) => v !== "view").map((v) => [m, v] as const)))(
    "%s:%s reddedilir",
    (m, v) => expect(can(owner, m, v)).toBe(false),
  );
  it.each(["users", "settings"] as const)("%s görüntülenemez", (m) => expect(can(owner, m, "view")).toBe(false));
  it("etiket", () => expect(actorLabel(owner)).toBe("Sahip (OMS)"));
  it("üyelik ya da izin satırı sahibe yazma yetkisi vermez", () => {
    const sneaky = ownerActor({
      memberships: [{ department: "fnb", level: "manager" }],
      permissions: [{ module: "events", canView: true, canCreate: true, canEdit: true, canDelete: true }],
    });
    for (const m of MODULES) for (const v of VERBS.filter((x) => x !== "view")) {
      expect(can(sneaky, m, v)).toBe(false);
    }
  });
});
