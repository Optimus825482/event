import { beforeEach, describe, expect, it, vi } from "vitest";
import { DEPARTMENTS } from "@/features/auth/departments";
import { adminActor, managerActor, noAccessActor } from "../../helpers/actors";

const mocks = vi.hoisted(() => {
  const notFound = vi.fn((): never => {
    throw new Error("NEXT_NOT_FOUND");
  });
  return { notFound, requirePolicyActor: vi.fn() };
});

vi.mock("next/navigation", () => ({ notFound: mocks.notFound }));
vi.mock("@/features/auth/permissions", () => ({ requirePolicyActor: mocks.requirePolicyActor }));

import FnbLayout from "@/app/(app)/fnb/layout";
import DashboardLayout from "@/app/(app)/dashboard/layout";
import CasinoLayout from "@/app/(app)/casino/layout";
import CheckInLayout from "@/app/(app)/check-in/layout";
import SalesSiteLayout from "@/app/(app)/sales-site/layout";
import VenuesLayout from "@/app/(app)/venues/layout";

const child = "içerik";

/** Düzen çocuğu doğrudan ya da sekme çubuğuyla birlikte bir fragment içinde döndürebilir. */
function rendersChild(result: unknown): boolean {
  if (result === child) return true;
  const children = (result as { props?: { children?: unknown } } | null)?.props?.children;
  return Array.isArray(children) ? children.includes(child) : children === child;
}

const layouts = [
  { name: "Entertainment panosu", Layout: DashboardLayout, department: "entertainment" },
  { name: "Casino panosu", Layout: CasinoLayout, department: "casino" },
  { name: "Check-in", Layout: CheckInLayout, department: "checkin" },
  { name: "F&B", Layout: FnbLayout, department: "fnb" },
  { name: "Satış Sitesi", Layout: SalesSiteLayout, department: "entertainment" },
  { name: "Yerleşim şablonları", Layout: VenuesLayout, department: "fnb" },
] as const;

describe.each(layouts)("$name düzeni", ({ Layout, department }) => {
  beforeEach(() => {
    mocks.notFound.mockClear();
    mocks.requirePolicyActor.mockReset();
  });

  it("kendi departmanının üyesini ve admine geçirir", async () => {
    for (const actor of [managerActor(department), adminActor()]) {
      mocks.requirePolicyActor.mockResolvedValue(actor);
      expect(rendersChild(await Layout({ children: child }))).toBe(true);
    }
    expect(mocks.notFound).not.toHaveBeenCalled();
  });

  it("diğer departmanların üyelerini ve üyeliksizi 404'e düşürür", async () => {
    for (const other of DEPARTMENTS.filter((d) => d !== department)) {
      mocks.requirePolicyActor.mockResolvedValue(managerActor(other));
      await expect(Layout({ children: child })).rejects.toThrow("NEXT_NOT_FOUND");
    }
    mocks.requirePolicyActor.mockResolvedValue(noAccessActor());
    await expect(Layout({ children: child })).rejects.toThrow("NEXT_NOT_FOUND");
  });
});
