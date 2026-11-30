import { beforeEach, describe, expect, it } from "vitest";
import { db } from "@/db/client";
import { invitationDesigns } from "@/db/schema";
import { invitationActionDefs } from "@/features/invitations/action-defs";
import {
  MAX_FONT_SIZE,
  MAX_LAYERS,
  MAX_TEXT_LENGTH,
  STUDIO_CANVAS,
  invitationDesignSchema,
  type InvitationDesign,
} from "@/features/invitations/studio/schema";
import { getDesign, saveDesign } from "@/features/invitations/studio/service";
import { createAction } from "@/lib/action";
import { adminActor, noAccessActor, persistActor } from "../../helpers/actors";
import { truncateAll } from "../../helpers/db";
import * as f from "../../helpers/factories";

function designWith(content = "Selam"): InvitationDesign {
  return {
    version: 1,
    canvas: { width: STUDIO_CANVAS.width, height: STUDIO_CANVAS.height },
    layers: [
      {
        id: "t1",
        type: "text",
        content,
        x: 40,
        y: 400,
        width: 720,
        fontSize: 40,
        fontFamily: "Inter",
        fill: "#0F172A",
        align: "center",
        rotation: 0,
        opacity: 1,
      },
    ],
  };
}

const textLayer = (index: number) => ({
  id: `t${index}`,
  type: "text" as const,
  content: "Metin",
  x: 0,
  y: 0,
  width: 100,
  fontSize: 20,
  fontFamily: "Inter",
  fill: "#000000",
  align: "center" as const,
});

describe("tasarım şeması", () => {
  it("geçerli tasarımı kabul eder ve varsayılanları doldurur", () => {
    const parsed = invitationDesignSchema.parse({
      version: 1,
      canvas: { width: 800, height: 1120 },
      layers: [{ id: "r1", type: "rect", x: 10, y: 10, width: 100, height: 60, fill: "#FFFFFF" }],
    });
    expect(parsed.layers[0]).toMatchObject({ type: "rect", rotation: 0, opacity: 1 });
  });

  it(`en fazla ${MAX_LAYERS} katman kabul eder`, () => {
    const layers = Array.from({ length: MAX_LAYERS }, (_, i) => textLayer(i));
    expect(invitationDesignSchema.safeParse({ version: 1, canvas: { width: 800, height: 1120 }, layers }).success).toBe(true);
    expect(
      invitationDesignSchema.safeParse({ version: 1, canvas: { width: 800, height: 1120 }, layers: [...layers, textLayer(99)] }).success,
    ).toBe(false);
  });

  it("metin uzunluğu ve yazı boyutu sınırlarını uygular", () => {
    const long = { ...designWith("x".repeat(MAX_TEXT_LENGTH + 1)) };
    expect(invitationDesignSchema.safeParse(long).success).toBe(false);

    const big = designWith();
    const layer = big.layers[0];
    if (layer?.type !== "text") throw new Error("beklenen metin katmanı");
    layer.fontSize = MAX_FONT_SIZE + 1;
    expect(invitationDesignSchema.safeParse(big).success).toBe(false);
  });

  it("veri URL'sini kabul eder, dış URL ve bilinmeyen kaynağı reddeder", () => {
    const data = {
      ...designWith(),
      layers: [
        {
          id: "i1",
          type: "image" as const,
          src: "data:image/png;base64,AAAA",
          x: 0,
          y: 0,
          width: 100,
          height: 100,
          rotation: 0,
          opacity: 1,
        },
      ],
    };
    expect(invitationDesignSchema.safeParse(data).success).toBe(true);

    for (const src of ["https://ornek.test/a.png", "javascript:alert(1)", "other/file.webp"]) {
      const design: InvitationDesign = {
        version: 1,
        canvas: { width: 800, height: 1120 },
        layers: [{ id: "i1", type: "image", src, x: 0, y: 0, width: 100, height: 100, rotation: 0, opacity: 1 }],
      };
      expect(invitationDesignSchema.safeParse(design).success).toBe(false);
    }
  });
});

describe("tasarım servisi", () => {
  beforeEach(async () => {
    await truncateAll();
  });

  it("kayıt yokken etkinlik adı/tarihi ve kapak görseliyle varsayılan tasarım üretir", async () => {
    const cover = `event/${crypto.randomUUID()}.webp`;
    const event = await f.createEvent(db, { name: "Bahar Balosu", coverImage: cover });
    const design = await getDesign(db, event.id);
    expect(design.version).toBe(1);
    expect(design.canvas).toEqual(STUDIO_CANVAS);
    expect(design.layers[0]).toMatchObject({ type: "image", src: cover });
    expect(design.layers.some((layer) => layer.type === "text" && layer.content === "Bahar Balosu")).toBe(true);
  });

  it("kaydeder, okur ve ikinci kayıtta aynı satırı günceller", async () => {
    const admin = await persistActor(db, adminActor());
    const event = await f.createEvent(db);

    await saveDesign(db, admin, event.id, designWith("İlk"));
    expect(await getDesign(db, event.id)).toEqual(designWith("İlk"));

    await saveDesign(db, admin, event.id, designWith("Güncel"));
    expect(await getDesign(db, event.id)).toEqual(designWith("Güncel"));
    expect(await db.select().from(invitationDesigns)).toHaveLength(1);
  });

  it("başka etkinliğin görselini reddeder", async () => {
    const admin = await persistActor(db, adminActor());
    const otherCover = `event/${crypto.randomUUID()}.webp`;
    const event = await f.createEvent(db);
    await f.createEvent(db, { coverImage: otherCover });

    const design: InvitationDesign = {
      ...designWith(),
      layers: [{ id: "i1", type: "image", src: otherCover, x: 0, y: 0, width: 100, height: 100, rotation: 0, opacity: 1 }],
    };
    await expect(saveDesign(db, admin, event.id, design)).rejects.toMatchObject({ code: "invalid" });
  });

  it("üyeliksiz kullanıcı action üzerinden kaydedemez", async () => {
    const outsider = await persistActor(db, noAccessActor());
    const event = await f.createEvent(db);
    const { defineAction } = createAction({ getActor: async () => outsider });
    const res = await defineAction(invitationActionDefs.saveDesign)({ eventId: event.id, design: designWith() });
    expect(res).toMatchObject({ ok: false, code: "forbidden" });
  });
});
