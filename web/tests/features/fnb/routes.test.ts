import { beforeEach, describe, expect, it, vi } from "vitest";
import { db } from "@/db/client";
import { ForbiddenError } from "@/features/auth/errors";
import { adminActor, managerActor, memberActor, noAccessActor } from "../../helpers/actors";
import { truncateAll } from "../../helpers/db";

const mocks = vi.hoisted(() => {
  const notFound = vi.fn((): never => {
    throw new Error("NEXT_NOT_FOUND");
  });
  const redirect = vi.fn((href: string): never => {
    throw new Error(`NEXT_REDIRECT:${href}`);
  });
  return { notFound, redirect, requirePolicyActor: vi.fn() };
});

vi.mock("next/navigation", () => ({ notFound: mocks.notFound, redirect: mocks.redirect }));
vi.mock("@/features/auth/permissions", () => ({ requirePolicyActor: mocks.requirePolicyActor }));

import DefinitionsPage from "@/app/(app)/admin/definitions/page";
import FnbReportsPage from "@/app/(app)/fnb/reports/page";
import LeaderDashboardPage from "@/app/(app)/fnb/team/page";
import LegacyLeaderReportsPage from "@/app/(app)/fnb/team/reports/page";
import LegacyOrganizationTemplatesPage from "@/app/(app)/fnb/team/templates/page";
import FnbTemplatesPage from "@/app/(app)/fnb/templates/page";
import { loadFnbEventAccess } from "@/features/staffing/fnb-event-access";

beforeEach(() => {
  mocks.notFound.mockClear();
  mocks.redirect.mockClear();
  mocks.requirePolicyActor.mockReset();
});

describe("/fnb/templates", () => {
  it("yerleşim izni olanı /venues adresine, yalnızca personel izni olanı ekip şablonlarına yönlendirir", async () => {
    mocks.requirePolicyActor.mockResolvedValue(managerActor("fnb"));
    await expect(FnbTemplatesPage()).rejects.toThrow("NEXT_REDIRECT:/venues");
    mocks.requirePolicyActor.mockResolvedValue(memberActor("fnb", { staff: "v---" }));
    await expect(FnbTemplatesPage()).rejects.toThrow("NEXT_REDIRECT:/fnb/templates/team");
  });

  it("iki izni de olmayanı 404'e düşürür", async () => {
    mocks.requirePolicyActor.mockResolvedValue(memberActor("fnb", { events: "v---" }));
    await expect(FnbTemplatesPage()).rejects.toThrow("NEXT_NOT_FOUND");
  });
});

describe("eski adresler", () => {
  it("/fnb/team/templates ve /fnb/team/reports yeni adreslere yönlenir", () => {
    expect(() => LegacyOrganizationTemplatesPage()).toThrow("NEXT_REDIRECT:/fnb/templates/team");
    expect(() => LegacyLeaderReportsPage()).toThrow("NEXT_REDIRECT:/fnb/reports");
  });
});

describe("/fnb/team", () => {
  it("kaptan paneli olmayan ama personel izni olan kullanıcıyı /staff adresine yönlendirir", async () => {
    mocks.requirePolicyActor.mockResolvedValue(memberActor("fnb", { staff: "v---" }));
    await expect(LeaderDashboardPage()).rejects.toThrow("NEXT_REDIRECT:/staff");
  });
});

describe("/fnb/reports", () => {
  it("ne değerlendirme ne personel izni olanı 404'e düşürür", async () => {
    mocks.requirePolicyActor.mockResolvedValue(memberActor("fnb", { venues: "v---", events: "v---" }));
    await expect(FnbReportsPage()).rejects.toThrow("NEXT_NOT_FOUND");
  });
});

describe("/admin/definitions", () => {
  it("admin dışındakileri reddeder", async () => {
    for (const actor of [managerActor("fnb"), managerActor("entertainment"), noAccessActor()]) {
      mocks.requirePolicyActor.mockResolvedValue(actor);
      await expect(DefinitionsPage()).rejects.toBeInstanceOf(ForbiddenError);
    }
  });

  it("admine açılır", async () => {
    mocks.requirePolicyActor.mockResolvedValue(adminActor());
    await expect(DefinitionsPage()).resolves.toBeTruthy();
  });
});

describe("loadFnbEventAccess", () => {
  beforeEach(async () => {
    await truncateAll();
  });

  it("yöneticiye tüm kısayolları açar ve değerlendirilebilir etkinlikleri yükler", async () => {
    const { access, reviewable } = await loadFnbEventAccess(db, managerActor("fnb"));
    expect(access).toMatchObject({ canLayout: true, canTeams: true, canImport: true, canReport: true });
    expect(reviewable).toEqual([]);
  });

  it("yalnızca yerleşim izni olana ekip, içe aktarma, rapor ve değerlendirme kısayolu vermez", async () => {
    const { access, reviewable } = await loadFnbEventAccess(db, memberActor("fnb", { venues: "v---", events: "v---" }));
    expect(access).toMatchObject({ canLayout: true, canTeams: false, canImport: false, canReport: false });
    expect(access.reviewableEventIds.size).toBe(0);
    expect(reviewable).toBeNull();
  });
});
