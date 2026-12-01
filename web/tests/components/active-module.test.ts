import { describe, expect, it } from "vitest";
import { buildCrumbs, findActiveGroup, isItemActive } from "@/components/layout/active-module";
import { NAV_ITEMS } from "@/features/auth/nav";
import type { ShellGroup, ShellItem } from "@/components/layout/shell-nav";

const groups: ShellGroup[] = [
  { key: "events", label: "Etkinlik", accent: "blue", icon: "calendar", extraPrefixes: ["/import/assignments"], items: [{ href: "/events", label: "Etkinlikler", icon: "calendar" }] },
  { key: "reservations", label: "Rezervasyon", accent: "purple", icon: "ticket", extraPrefixes: [], items: [{ href: "/reservations", label: "Rezervasyonlar", icon: "ticket" }] },
];

describe("findActiveGroup", () => {
  it("yola en uzun önekle uyan modülü seçer", () => {
    expect(findActiveGroup(groups, "/reservations/abc")?.key).toBe("reservations");
    expect(findActiveGroup(groups, "/import/assignments/x")?.key).toBe("events");
  });

  it("joker önek tek yol parçasına uyar ve kısa düz önekten önce gelir", () => {
    const withFnb: ShellGroup[] = [
      ...groups,
      { key: "fnb", label: "F&B", accent: "cyan", icon: "star", extraPrefixes: ["/events/*/venue"], items: [{ href: "/fnb", label: "Pano", icon: "star" }] },
    ];
    expect(findActiveGroup(withFnb, "/events/abc/venue")?.key).toBe("fnb");
    expect(findActiveGroup(withFnb, "/events/abc/venue/edit")?.key).toBe("fnb");
    expect(findActiveGroup(withFnb, "/events/abc/tables")?.key).toBe("events");
    expect(findActiveGroup(withFnb, "/events/abc")?.key).toBe("events");
  });

  it("uyuşmayan yolda ilk modüle düşer", () => {
    expect(findActiveGroup(groups, "/")?.key).toBe("events");
  });
});

describe("isItemActive", () => {
  const root: ShellItem = { href: "/fnb/team", label: "Pano", icon: "star" };
  const events: ShellItem = { href: "/fnb/team/events", label: "Etkinlikler", icon: "calendar" };
  const items: ShellItem[] = [root, events, { href: "/fnb/team/members", label: "Ekibim", icon: "users" }];

  it("kök öğe yalnızca tam eşleşmede ya da daha uzun kardeş uymadığında etkindir", () => {
    expect(isItemActive("/fnb/team", root, items)).toBe(true);
    expect(isItemActive("/fnb/team/events", root, items)).toBe(false);
    expect(isItemActive("/fnb/team/events/abc", root, items)).toBe(false);
    expect(isItemActive("/fnb/team/events/abc", events, items)).toBe(true);
    expect(isItemActive("/fnb/team/other", root, items)).toBe(true);
  });

  it("F&B ekip yollarında en uzun eşleşen öğe etkindir; üst F&B öğesi etkin değildir", () => {
    const fnbEvents: ShellItem = { href: "/fnb", label: "Etkinlikler", icon: "calendar" };
    const team: ShellItem = { href: "/fnb/team", label: "Ekip Panosu", icon: "layout-dashboard" };
    const reviews: ShellItem = { href: "/fnb/team/reviews", label: "Değerlendirmeler", icon: "star" };
    const fnbItems: ShellItem[] = [fnbEvents, team, reviews];
    expect(isItemActive("/fnb/team/reviews/abc", reviews, fnbItems)).toBe(true);
    expect(isItemActive("/fnb/team/reviews/abc", team, fnbItems)).toBe(false);
    expect(isItemActive("/fnb/team/reviews/abc", fnbEvents, fnbItems)).toBe(false);
  });

  it("kardeşsiz öğe önek eşleşmesini korur", () => {
    expect(isItemActive("/events/1", { href: "/events", label: "E", icon: "calendar" })).toBe(true);
    expect(isItemActive("/eventsx", { href: "/events", label: "E", icon: "calendar" })).toBe(false);
  });
});

describe("activePrefixes", () => {
  const team: ShellItem = { href: "/fnb/team", label: "Ekip", icon: "users", activePrefixes: ["/staff"] };
  const templates: ShellItem = { href: "/fnb/templates", label: "Şablonlar", icon: "layout-template", activePrefixes: ["/venues"] };
  const fnb: ShellGroup = { key: "fnb", label: "F&B", accent: "cyan", icon: "star", extraPrefixes: [], items: [team, templates] };

  it("sekme öneki, o yolun altında kendi öğesi olan kardeşe yol verir", () => {
    const sales: ShellItem = { href: "/ticket-sales", label: "Bilet Satış", icon: "ticket", activePrefixes: ["/sales-site"] };
    const traffic: ShellItem = { href: "/sales-site/insights", label: "Site Trafik", icon: "activity" };
    const items = [sales, traffic];
    expect(isItemActive("/sales-site", sales, items)).toBe(true);
    expect(isItemActive("/sales-site/abc", sales, items)).toBe(true);
    expect(isItemActive("/sales-site/insights", sales, items)).toBe(false);
    expect(isItemActive("/sales-site/insights", traffic, items)).toBe(true);
  });

  it("sekme yolu, öğesi olmasa da öğeyi ve modülü etkin kılar", () => {
    expect(isItemActive("/staff", team, fnb.items)).toBe(true);
    expect(isItemActive("/staff/abc", team, fnb.items)).toBe(true);
    expect(isItemActive("/venues", templates, fnb.items)).toBe(true);
    expect(isItemActive("/venues", team, fnb.items)).toBe(false);
    expect(findActiveGroup([...groups, fnb], "/staff/abc")?.key).toBe("fnb");
  });
});

describe("buildCrumbs F&B ekip yolları", () => {
  const navLinks = new Set(NAV_ITEMS.map((i) => i.href));
  const id = "3f2c1a9e-1111-4222-8333-444455556666";

  it("ekip sayfaları menüdeki Ekip başlığı altında kırıntılanır", () => {
    expect(buildCrumbs(`/fnb/team/members/${id}`, navLinks)).toEqual([
      { label: "Ekip", href: "/fnb/team" },
      { label: "Üyeler", href: null },
      { label: "Detay", href: null },
    ]);
    expect(buildCrumbs(`/fnb/team/reviews/${id}`, navLinks)).toEqual([
      { label: "Ekip", href: "/fnb/team" },
      { label: "Değerlendirmeler", href: null },
      { label: "Detay", href: null },
    ]);
    expect(buildCrumbs("/fnb", navLinks)).toEqual([{ label: "Pano", href: null }]);
  });
});

describe("buildCrumbs", () => {
  const linkable = new Set(["/events"]);

  it("kimlik segmentini Detay yapar ve yalnızca gerçek sayfaları bağlar", () => {
    const id = "3f2c1a9e-1111-4222-8333-444455556666";
    expect(buildCrumbs(`/events/${id}/venue`, linkable)).toEqual([
      { label: "Etkinlikler", href: "/events" },
      { label: "Detay", href: `/events/${id}` },
      { label: "Yerleşim Planı", href: null },
    ]);
  });

  it("tahsis ve masalar segmentleri Türkçe etiket alır", () => {
    const id = "3f2c1a9e-1111-4222-8333-444455556666";
    expect(buildCrumbs(`/reservations/${id}/allocation`, new Set()).at(-1)?.label).toBe("Masa tahsisi");
    expect(buildCrumbs(`/events/${id}/tables`, new Set()).at(-1)?.label).toBe("Masalar ve Satış");
  });
});
