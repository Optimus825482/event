import { describe, expect, it } from "vitest";
import { canOpenVenueEditor } from "@/features/venue/access";
import { adminActor, managerActor, memberActor } from "../../helpers/actors";

describe("canOpenVenueEditor", () => {
  it("salon görüntüleme yetkisi olan kullanıcılar için true", () => {
    expect(canOpenVenueEditor(adminActor())).toBe(true);
    expect(canOpenVenueEditor(managerActor("entertainment"))).toBe(true);
    expect(canOpenVenueEditor(managerActor("fnb"))).toBe(true);
    expect(canOpenVenueEditor(memberActor("fnb", { events: "v---", venues: "v---" }))).toBe(true);
  });

  it("salon yetkisi yoksa false", () => {
    expect(canOpenVenueEditor(memberActor("fnb", { events: "v---", venues: "----" }))).toBe(false);
    expect(canOpenVenueEditor(managerActor("checkin"))).toBe(false);
  });

  it("etkinlik görüntüleme yetkisi yoksa false", () => {
    expect(canOpenVenueEditor(memberActor("fnb", { events: "----", venues: "v---" }))).toBe(false);
  });
});
