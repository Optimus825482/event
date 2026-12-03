import { beforeEach, describe, expect, it } from "vitest";
import { db } from "@/db/client";
import { venueTemplates } from "@/db/schema";
import type { Actor } from "@/features/auth/session";
import { venueActionDefs } from "@/features/venue/action-defs";
import { countTemplateTabs, filterTemplates } from "@/features/venue/components/template-filter";
import { buildTemplatePreview } from "@/features/venue/components/template-preview-model";
import { parseTemplateLayout } from "@/features/venue/template-layout";
import { createBlankTemplate, listVenueTemplates } from "@/features/venue/templates-service";
import { createAction } from "@/lib/action";
import { managerActor, noAccessActor, persistActor } from "../../helpers/actors";
import { truncateAll } from "../../helpers/db";

async function makeActor(actor: Actor = managerActor("fnb")): Promise<Actor> {
  return persistActor(db, actor);
}

describe("createBlankTemplate", () => {
  beforeEach(async () => {
    await truncateAll();
  });

  it("masasız şablonu işlemi yapanın adına yazar ve varsayılan özel olur", async () => {
    const actor = await makeActor(managerActor("fnb"));
    const row = await createBlankTemplate(db, actor, { name: "  Boş Salon ", description: " not " });
    expect(row).toMatchObject({ name: "Boş Salon", description: "not", isPublic: false, createdById: actor.id });
    const layout = parseTemplateLayout(row.layoutData);
    expect(layout.tables).toHaveLength(0);
    expect(layout.decor.elements).toHaveLength(0);
    const [summary] = await listVenueTemplates(db, actor);
    expect(summary).toMatchObject({ tableCount: 0, capacity: 0, canManage: true });
  });

  it("eylem: F&B yöneticisi oluşturur, doğrulama alan hatası verir, mekân izni olmayan reddedilir", async () => {
    const run = async (actor: Actor | null, input: unknown) => {
      const { defineAction } = createAction({ getActor: async () => actor });
      return defineAction(venueActionDefs.createBlankTemplate)(input);
    };
    const owner = await makeActor(managerActor("fnb"));
    const ok = await run(owner, { name: "Salon", description: "", isPublic: true });
    expect(ok.ok).toBe(true);
    const [row] = await db.select().from(venueTemplates);
    expect(row).toMatchObject({ name: "Salon", description: null, isPublic: true, createdById: owner.id });

    const bad = await run(owner, { name: "   " });
    expect(bad).toMatchObject({ ok: false, code: "invalid" });
    if (!bad.ok) expect(bad.fieldErrors?.name?.length).toBeGreaterThan(0);

    const staff = await makeActor(noAccessActor());
    expect(await run(staff, { name: "X" })).toMatchObject({ ok: false, code: "forbidden" });
    expect(await db.select().from(venueTemplates)).toHaveLength(1);
  });

  it("başka kullanıcıya ait özel şablon listede görünmez", async () => {
    const a = await makeActor(managerActor("fnb"));
    const b = await makeActor(managerActor("fnb"));
    await createBlankTemplate(db, a, { name: "A özel" });
    await createBlankTemplate(db, a, { name: "A açık", isPublic: true });
    expect((await listVenueTemplates(db, b)).map((t) => t.name)).toEqual(["A açık"]);
  });
});

describe("şablon süzme ve sayımlar", () => {
  const rows = [
    { name: "Düğün Salonu", description: "Büyük salon", createdByName: "Ayşe", isPublic: true },
    { name: "Konser", description: null, createdByName: "Ben", isPublic: false },
    { name: "İstanbul Gala", description: "düğün için", createdByName: null, isPublic: false },
  ];

  it("sekme sayıları aramaya göre hesaplanır", () => {
    expect(countTemplateTabs(rows, "")).toEqual({ all: 3, public: 1, private: 2 });
    expect(countTemplateTabs(rows, "düğün")).toEqual({ all: 2, public: 1, private: 1 });
  });

  it("Türkçe büyük/küçük harf ve ad/açıklama/oluşturan alanlarında arar", () => {
    expect(filterTemplates(rows, "İSTANBUL", "all").map((t) => t.name)).toEqual(["İstanbul Gala"]);
    expect(filterTemplates(rows, "ayşe", "all").map((t) => t.name)).toEqual(["Düğün Salonu"]);
  });

  it("sekmeler herkese açık / özel olarak ayırır", () => {
    expect(filterTemplates(rows, "", "public").map((t) => t.name)).toEqual(["Düğün Salonu"]);
    expect(filterTemplates(rows, "", "private").map((t) => t.name)).toEqual(["Konser", "İstanbul Gala"]);
  });
});

describe("buildTemplatePreview", () => {
  const decor = { width: 1000, height: 600, elements: [] };

  it("boş yerleşim yalnızca tuvali gösterir ve empty işaretlenir", () => {
    const m = buildTemplatePreview({ tables: [], decor });
    expect(m.empty).toBe(true);
    expect(m.viewBox).toEqual({ x: -40, y: -40, width: 1080, height: 680 });
  });

  it("masa x/y merkezdir; loca dikdörtgendir; VIP isteğe bağlı alandan okunur", () => {
    const m = buildTemplatePreview({
      tables: [
        { label: "1", capacity: 10, x: 100, y: 200, isLoca: false },
        { label: "2", capacity: 4, x: 300, y: 200, isLoca: true },
        { label: "3", capacity: 4, x: 500, y: 200, isLoca: false, isVip: true },
      ],
      decor,
    });
    const [std, loca, vip] = m.tables;
    expect(std).toMatchObject({ kind: "standard", cx: 100, cy: 200, rx: 30.5, ry: 30.5, rotation: 0 });
    // Loca: kapasite 4 → çap 46; kabin 1.2x0.9 → 55.2 x 41.4.
    expect(loca?.rx).toBeCloseTo(27.6, 6);
    expect(loca?.ry).toBeCloseTo(20.7, 6);
    expect(loca?.kind).toBe("loca");
    expect(loca && loca.rx > loca.ry).toBe(true);
    expect(vip?.kind).toBe("vip");
  });

  it("tuvalin dışına taşan masa ve dekor görünümü genişletir; ek alanlar sorun çıkarmaz", () => {
    const table = { label: "1", capacity: 8, x: 1500, y: -100, isLoca: false, isPinned: true, size: "L", floor: 2 };
    const m = buildTemplatePreview({
      tables: [table],
      decor: {
        width: 1000,
        height: 600,
        elements: [{ id: "s", kind: "stage", x: -200, y: 0, width: 100, height: 50, rotation: 0, label: "Sahne" }],
      },
    });
    expect(m.viewBox.x).toBeLessThanOrEqual(-240);
    expect(m.viewBox.x + m.viewBox.width).toBeGreaterThanOrEqual(1500 + 28);
    expect(m.viewBox.y).toBeLessThanOrEqual(-100 - 28);
    expect(m.empty).toBe(false);
  });

  it("sonlu olmayan koordinatlar 0'a düşer", () => {
    const m = buildTemplatePreview({
      tables: [{ label: "1", capacity: 8, x: Number.NaN, y: Number.POSITIVE_INFINITY, isLoca: false }],
      decor,
    });
    expect(m.tables[0]).toMatchObject({ cx: 0, cy: 0 });
    expect(Number.isFinite(m.viewBox.width)).toBe(true);
  });

  it("kayıtlı size kapasiteyi yener; size yoksa kapasiteden türetilir", () => {
    const m = buildTemplatePreview({
      tables: [
        { label: "a", capacity: 10, x: 0, y: 0, isLoca: false, size: 40 },
        { label: "b", capacity: 10, x: 100, y: 0, isLoca: false },
        { label: "c", capacity: 10, x: 200, y: 0, isLoca: false, size: "L" },
        { label: "d", capacity: 10, x: 300, y: 0, isLoca: false, size: 0 },
      ],
      decor,
    });
    expect(m.tables[0]).toMatchObject({ rx: 20, ry: 20 });
    // Kapasite 10 → 36 + 10 * 2.5 = 61 çap.
    expect(m.tables[1]).toMatchObject({ rx: 30.5, ry: 30.5 });
    // Sayı olmayan ve geçersiz size kapasiteye düşer.
    expect(m.tables[2]).toMatchObject({ rx: 30.5, ry: 30.5 });
    expect(m.tables[3]).toMatchObject({ rx: 30.5, ry: 30.5 });
  });

  it("loca 1.2x0.9 kutudur ve açısı taşınır; masada açı 0 kalır", () => {
    const m = buildTemplatePreview({
      tables: [
        { label: "L", capacity: 4, x: 500, y: 300, isLoca: true, size: 50, rotation: 90 },
        { label: "T", capacity: 4, x: 100, y: 300, isLoca: false, size: 50, rotation: 90 },
      ],
      decor,
    });
    const [loca, table] = m.tables;
    expect(loca?.rx).toBeCloseTo(30, 6); // 50 * 1.2 / 2
    expect(loca?.ry).toBeCloseTo(22.5, 6); // 50 * 0.9 / 2
    expect(loca?.rotation).toBe(90);
    expect(table).toMatchObject({ rx: 25, ry: 25, rotation: 0 });
  });

  it("döndürülmüş loca görünümü dönmüş sınır kutusuna göre genişletir", () => {
    const m = buildTemplatePreview({
      tables: [{ label: "L", capacity: 4, x: 1000, y: 300, isLoca: true, size: 50, rotation: 90 }],
      decor,
    });
    // 90 derecede kutu 45 x 60 olur: sağ kenar 1000 + 22.5.
    expect(m.viewBox.x + m.viewBox.width).toBeCloseTo(1000 + 22.5 + 40, 6);
  });

  it("sık yerleşimde (size 40, merkezler ~41px) daireler çakışmaz", () => {
    const tables = Array.from({ length: 161 }, (_, i) => ({
      label: String(i + 1),
      capacity: 10,
      x: (i % 23) * 41,
      y: Math.floor(i / 23) * 41,
      isLoca: false,
      size: 40,
    }));
    const m = buildTemplatePreview({ tables, decor });
    expect(m.tables).toHaveLength(161);
    for (const t of m.tables) expect(t).toMatchObject({ rx: 20, ry: 20 });
    // En yakın komşu merkez uzaklığı 41 > 20 + 20: hiçbir iki daire kesişmez.
    for (let i = 0; i < m.tables.length; i++) {
      for (let j = i + 1; j < m.tables.length; j++) {
        const a = m.tables[i]!;
        const b = m.tables[j]!;
        expect(Math.hypot(a.cx - b.cx, a.cy - b.cy)).toBeGreaterThan(a.rx + b.rx);
      }
    }
  });

  it("dekor sol üst köşe çevresinde döner ve görünüm sınırı buna göre genişler", () => {
    const m = buildTemplatePreview({
      tables: [],
      decor: {
        width: 1000,
        height: 600,
        // 100x50, 90 derece: köşeler (0,0),(0,100),(-50,100),(-50,0) → x en az -50.
        elements: [{ id: "s", kind: "stage", x: 0, y: 0, width: 100, height: 50, rotation: 90, label: "S" }],
      },
    });
    expect(m.viewBox.x).toBeCloseTo(-50 - 40, 6);
  });
});
