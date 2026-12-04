import { eq } from "drizzle-orm";
import { afterEach, describe, expect, it } from "vitest";
import { db } from "@/db/client";
import { userPermissions, users } from "@/db/schema";
import { getActorFromHeaders } from "@/features/auth/session";
import { inDepartment } from "@/features/auth/scope";
import { canManageFnbCosts } from "@/features/finance/fnb-costs-service";
import { canRequestTransfer } from "@/features/ticketing/transfers";
import { createAdmin } from "../../../scripts/create-admin-dev";
import { ownerActor } from "../../helpers/actors";
import { deleteUsersById } from "../../helpers/cleanup";
import { createMembership } from "../../helpers/factories";
import { PASSWORD, sessionCookie, signIn } from "./helpers";

const fullRow = (module: "events" | "ticketing") => ({
  module,
  canView: true,
  canCreate: true,
  canEdit: true,
  canDelete: true,
});

const sneakyFnb = ownerActor({
  memberships: [{ department: "fnb", level: "manager" }],
  permissions: [fullRow("events"), fullRow("ticketing")],
});
const sneakyEntertainment = ownerActor({
  memberships: [{ department: "entertainment", level: "manager" }],
  permissions: [fullRow("events"), fullRow("ticketing")],
});

describe("owner üyelik tabanlı yazma kapıları", () => {
  it("fnb yöneticisi üyeliği olan sahip F&B giderlerini yönetemez", () => {
    expect(canManageFnbCosts(sneakyFnb)).toBe(false);
  });
  it("entertainment yöneticisi üyeliği olan sahip aktarım talebi açamaz", () => {
    expect(canRequestTransfer(sneakyEntertainment)).toBe(false);
  });
  it("tersi çapraz durumlar da reddedilir", () => {
    expect(canManageFnbCosts(sneakyEntertainment)).toBe(false);
    expect(canRequestTransfer(sneakyFnb)).toBe(false);
  });
  it("inDepartment sahip için her zaman false", () => {
    expect(inDepartment(sneakyFnb, "fnb")).toBe(false);
    expect(inDepartment(sneakyFnb, "fnb", ["manager"])).toBe(false);
  });
});

describe("owner aktörü oturumdan yüklenirken", () => {
  const created: string[] = [];
  afterEach(async () => {
    await deleteUsersById(created.splice(0));
  });

  it("üyelik ve izin satırı olsa bile boş üyelik ve izinle gelir; user rolü yüklenmeye devam eder", async () => {
    const username = `own_${Math.random().toString(36).slice(2, 10)}`;
    const account = await createAdmin({ username, password: PASSWORD });
    created.push(account.id);
    await db.update(users).set({ role: "owner" }).where(eq(users.id, account.id));
    await createMembership(db, { userId: account.id, department: "fnb", level: "manager" });
    await db.insert(userPermissions).values({
      userId: account.id,
      module: "events",
      canView: true,
      canCreate: true,
      canEdit: true,
      canDelete: true,
    });
    const headers = new Headers({ cookie: sessionCookie(await signIn(username, PASSWORD)) });

    const actor = await getActorFromHeaders(headers);
    expect(actor).toMatchObject({ id: account.id, role: "owner", memberships: [], permissions: [] });

    await db.update(users).set({ role: "user" }).where(eq(users.id, account.id));
    const asUser = await getActorFromHeaders(headers);
    expect(asUser?.memberships).toEqual([{ department: "fnb", level: "manager" }]);
    expect(asUser?.permissions).toHaveLength(1);
  });
});
