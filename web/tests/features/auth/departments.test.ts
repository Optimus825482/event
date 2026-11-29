import { describe, expect, it } from "vitest";
import {
  DEPARTMENTS,
  DEPARTMENT_LABELS,
  DEPARTMENT_LEVELS,
  LEVEL_LABELS,
  ceilingOf,
  grantableCeiling,
  type Department,
} from "@/features/auth/departments";
import type { Module, Verb } from "@/features/auth/policy";

// Tavan notasyonu: v=view c=create e=edit d=delete, "-" = yok (kapalı).
const VERB_CHARS = { v: "view", c: "create", e: "edit", d: "delete" } as const;
const toVerbs = (notation: string): Verb[] =>
  [...notation]
    .filter((ch) => ch !== "-")
    .map((ch) => VERB_CHARS[ch as keyof typeof VERB_CHARS]);

// Tablo elle yazıldı: 14 modül × 4 departman.
const MATRIX: Record<Department, Record<Module, string>> = {
  entertainment: {
    events: "vced", invitations: "vced", notifications: "vced", venues: "v---",
    staff: "----", reviews: "----", reservations: "----", customers: "----",
    check_in: "----", users: "----", settings: "----",
    ticketing: "vced", finance: "vced", archive: "vced",
  },
  fnb: {
    events: "v---", invitations: "----", notifications: "v---", venues: "vced",
    staff: "vced", reviews: "vced", reservations: "----", customers: "----",
    check_in: "----", users: "----", settings: "----",
    ticketing: "----", finance: "----", archive: "----",
  },
  casino: {
    events: "v---", invitations: "----", notifications: "v---", venues: "v---",
    staff: "----", reviews: "----", reservations: "vced", customers: "vced",
    check_in: "----", users: "----", settings: "----",
    ticketing: "----", finance: "----", archive: "----",
  },
  checkin: {
    events: "----", invitations: "----", notifications: "v---", venues: "----",
    staff: "----", reviews: "----", reservations: "vc--", customers: "vc--",
    check_in: "vced", users: "----", settings: "----",
    ticketing: "----", finance: "----", archive: "----",
  },
};

describe("departman tavanı", () => {
  it("sözlük sabittir", () => {
    expect(DEPARTMENTS).toEqual(["entertainment", "fnb", "casino", "checkin"]);
    expect(DEPARTMENT_LEVELS).toEqual(["manager", "assistant", "member"]);
    expect(DEPARTMENT_LABELS).toEqual({
      entertainment: "Entertainment",
      fnb: "Food & Beverage",
      casino: "Casino",
      checkin: "Kapı · Check-in",
    });
    expect(LEVEL_LABELS).toEqual({ manager: "Yönetici", assistant: "Yönetici Asistanı", member: "Kullanıcı" });
  });
  it("matris tablodaki gibidir", () => {
    for (const d of DEPARTMENTS) {
      for (const m of Object.keys(MATRIX[d]) as Module[]) {
        expect(ceilingOf(d, m), `${d}/${m}`).toEqual(toVerbs(MATRIX[d][m]));
      }
    }
  });
  it("checkin departmanı check_in ile walk-in için reservations ve customers açar; diğer departmanlarda check_in yoktur", () => {
    expect(ceilingOf("checkin", "check_in")).toEqual(["view", "create", "edit", "delete"]);
    expect(ceilingOf("checkin", "reservations")).toEqual(["view", "create"]);
    expect(ceilingOf("checkin", "customers")).toEqual(["view", "create"]);
    for (const d of ["entertainment", "fnb", "casino"] as const) expect(ceilingOf(d, "check_in")).toEqual([]);
  });
  it("users ve settings hiçbir tavanda yoktur", () => {
    for (const d of DEPARTMENTS) for (const m of ["users", "settings"] as const) expect(ceilingOf(d, m)).toEqual([]);
  });
  it("grantableCeiling member üyeliğinin tavanını birleştirir, manager satır üretmez", () => {
    const g = grantableCeiling([{ department: "fnb", level: "member" }, { department: "casino", level: "manager" }]);
    expect(g.venues).toEqual(["view", "create", "edit", "delete"]);
    expect(g.reservations).toBeUndefined();
    expect(grantableCeiling([])).toEqual({});
  });
  it("grantableCeiling asistan üyeliğini delete hariç birleştirir", () => {
    const g = grantableCeiling([
      { department: "checkin", level: "assistant" },
      { department: "casino", level: "manager" },
    ]);
    expect(g).toEqual({
      notifications: ["view"],
      reservations: ["view", "create"],
      customers: ["view", "create"],
      check_in: ["view", "create", "edit"],
    });
    expect(grantableCeiling([{ department: "fnb", level: "manager" }])).toEqual({});
  });
});
