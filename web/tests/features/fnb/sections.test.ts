import { describe, expect, it } from "vitest";
import { fnbEventBackLink, fnbMissingSteps } from "@/features/events/fnb-list";
import { countPendingReviewEvents } from "@/features/reviews/pending";
import { activeTeamSection, teamSectionTabs } from "@/features/staffing/team-sections";
import { firstTemplateTabHref, templateTabs } from "@/features/venue/template-sections";
import { adminActor, managerActor, memberActor, noAccessActor } from "../../helpers/actors";

const keys = (tabs: readonly { key: string }[]) => tabs.map((t) => t.key);

describe("templateTabs", () => {
  it("yönetici iki sekmeyi de görür; ilk sekme yerleşim şablonlarıdır", () => {
    const actor = managerActor("fnb");
    expect(templateTabs(actor).map((t) => t.href)).toEqual(["/venues", "/fnb/templates/team"]);
    expect(firstTemplateTabHref(actor)).toBe("/venues");
  });

  it("yalnızca personel izni olan ekip şablonlarına iner", () => {
    const actor = memberActor("fnb", { staff: "v---" });
    expect(keys(templateTabs(actor))).toEqual(["team"]);
    expect(firstTemplateTabHref(actor)).toBe("/fnb/templates/team");
  });

  it("yalnızca yerleşim izni olan ekip şablonlarını görmez", () => {
    expect(keys(templateTabs(memberActor("fnb", { venues: "v---" })))).toEqual(["layout"]);
  });

  it("izni olmayan için sekme yoktur", () => {
    expect(templateTabs(noAccessActor())).toEqual([]);
    expect(firstTemplateTabHref(noAccessActor())).toBeNull();
  });
});

describe("teamSectionTabs", () => {
  it("F&B yöneticisi dört sekmeyi de görür", () => {
    expect(teamSectionTabs(managerActor("fnb")).map((t) => [t.key, t.href])).toEqual([
      ["people", "/staff"],
      ["teams", "/staff?tab=teams"],
      ["mine", "/fnb/team"],
      ["reviews", "/fnb/team/reviews"],
    ]);
  });

  it("admin dört sekmeyi de görür", () => {
    expect(keys(teamSectionTabs(adminActor()))).toEqual(["people", "teams", "mine", "reviews"]);
  });

  it("kaptan (yalnızca değerlendirme izni, bağlı personel kaydı) kendi panelini ve değerlendirmeleri görür", () => {
    const captain = memberActor("fnb", { reviews: "vce-" }, { staffId: "11111111-1111-4111-8111-111111111111" });
    expect(keys(teamSectionTabs(captain))).toEqual(["mine", "reviews"]);
  });

  it("personel kaydına bağlı olmayan değerlendirme izni kaptan panelini açmaz", () => {
    expect(keys(teamSectionTabs(memberActor("fnb", { reviews: "v---" })))).toEqual([]);
  });

  it("yalnızca personel izni olan Personel ve Ekipler sekmelerini görür", () => {
    expect(keys(teamSectionTabs(memberActor("fnb", { staff: "v---" })))).toEqual(["people", "teams"]);
  });

  it("F&B üyesi olmayan /fnb/team sekmelerini görmez", () => {
    expect(keys(teamSectionTabs(managerActor("entertainment")))).not.toContain("mine");
    expect(keys(teamSectionTabs(managerActor("entertainment")))).not.toContain("reviews");
  });
});

describe("activeTeamSection", () => {
  it("yola göre etkin sekmeyi bulur", () => {
    expect(activeTeamSection("/fnb/team")).toBe("mine");
    expect(activeTeamSection("/fnb/team/events/abc")).toBe("mine");
    expect(activeTeamSection("/fnb/team/members")).toBe("mine");
    expect(activeTeamSection("/fnb/team/reviews")).toBe("reviews");
    expect(activeTeamSection("/fnb/team/reviews/abc")).toBe("reviews");
    expect(activeTeamSection("/staff")).toBe("people");
    expect(activeTeamSection("/staff/abc")).toBe("people");
    expect(activeTeamSection("/fnb")).toBeNull();
  });
});

describe("fnbMissingSteps", () => {
  it("masası olmayan etkinlikte yerleşim, ekibi olmayanda ekip eksiktir", () => {
    expect(fnbMissingSteps({ tableCount: 0, teamCount: 0 })).toEqual(["layout", "team"]);
    expect(fnbMissingSteps({ tableCount: 12, teamCount: 0 })).toEqual(["team"]);
    expect(fnbMissingSteps({ tableCount: 0, teamCount: 2 })).toEqual(["layout"]);
    expect(fnbMissingSteps({ tableCount: 12, teamCount: 2 })).toEqual([]);
  });
});

describe("fnbEventBackLink", () => {
  const event = { id: "e1", name: "Gala" };

  it("Entertainment üyesi etkinlik detayına döner", () => {
    expect(fnbEventBackLink(managerActor("entertainment"), event)).toEqual({
      href: "/events/e1",
      label: "Gala",
      eventHref: null,
    });
  });

  it("F&B kullanıcısı F&B etkinlik listesine döner (etkinlik detayına erişemez)", () => {
    expect(fnbEventBackLink(managerActor("fnb"), event)).toEqual({
      href: "/fnb/events",
      label: "F&B Etkinlikleri",
      eventHref: null,
    });
  });

  it("admin F&B listesine döner, etkinlik detayı ikinci bağlantı olarak kalır", () => {
    expect(fnbEventBackLink(adminActor(), event)).toEqual({
      href: "/fnb/events",
      label: "F&B Etkinlikleri",
      eventHref: "/events/e1",
    });
  });
});

describe("countPendingReviewEvents", () => {
  it("değerlendirmesi açık ve tamamlanmamış etkinlikleri sayar", () => {
    const base = { reviewEnabled: true, memberCount: 4, completedCount: 1 };
    expect(
      countPendingReviewEvents([
        base,
        { ...base, completedCount: 4 },
        { ...base, reviewEnabled: false },
        { reviewEnabled: true, memberCount: 0, completedCount: 0 },
      ]),
    ).toBe(1);
  });
});
