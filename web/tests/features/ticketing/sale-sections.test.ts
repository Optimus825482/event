import { describe, expect, it } from "vitest";
import { firstSaleTabHref, saleTabs } from "@/features/ticketing/sale-sections";
import { adminActor, managerActor, memberActor, noAccessActor } from "../../helpers/actors";

const keys = (actor: Parameters<typeof saleTabs>[0]) => saleTabs(actor).map((tab) => tab.key);

describe("saleTabs", () => {
  it("Entertainment yöneticisi ve admin dört sekmeyi sırayla görür", () => {
    expect(saleTabs(managerActor("entertainment")).map((tab) => [tab.href, tab.label])).toEqual([
      ["/buyers", "Müşteriler"],
      ["/open-tickets", "Açık Biletler"],
      ["/sales-site", "Satış Sitesi"],
      ["/studio", "Görsel Tasarım Stüdyosu"],
    ]);
    expect(keys(adminActor())).toEqual(["buyers", "open", "site", "studio"]);
  });

  it("sekme, hedef sayfanın istediği izne göre görünür", () => {
    expect(keys(memberActor("entertainment", { invitations: "v---" }))).toEqual(["studio"]);
    expect(keys(memberActor("entertainment", { ticketing: "v---" }))).toEqual(["buyers", "open"]);
    expect(keys(memberActor("entertainment", { events: "v---" }))).toEqual(["site", "studio"]);
  });

  it("giriş ilk erişilebilir sekmeye yönlenir; izni olmayan için sekme yoktur", () => {
    expect(firstSaleTabHref(managerActor("entertainment"))).toBe("/buyers");
    expect(firstSaleTabHref(memberActor("entertainment", { invitations: "v---" }))).toBe("/studio");
    expect(firstSaleTabHref(noAccessActor())).toBeNull();
    expect(firstSaleTabHref(managerActor("fnb"))).toBeNull();
  });
});
