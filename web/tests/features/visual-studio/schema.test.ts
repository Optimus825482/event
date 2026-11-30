import { describe, expect, it } from "vitest";
import { invitationDesignSchema } from "@/features/invitations/studio/schema";
import {
  VISUAL_KINDS,
  VISUAL_SIZES,
  parseStoredVisualDesign,
  saveVisualDesignSchema,
  visualDesignSchema,
  type VisualDesign,
  type VisualKind,
} from "@/features/visual-studio/schema";

function designFor(kind: VisualKind): VisualDesign {
  const { width, height } = VISUAL_SIZES[kind];
  return {
    version: 1,
    canvas: { width, height },
    layers: [
      {
        id: "t1",
        type: "text",
        content: "Gece Konseri",
        x: 40,
        y: 40,
        width: width - 80,
        fontSize: 40,
        fontFamily: "Inter",
        fill: "#F9FAFB",
        align: "center",
        rotation: 0,
        opacity: 1,
      },
    ],
  };
}

const imageDataUrl = "data:image/webp;base64,AAAA";

describe("görsel stüdyo şeması", () => {
  it("beş türü ve boyutlarını tanımlar", () => {
    expect(VISUAL_KINDS).toEqual(["hero", "cover", "poster", "social", "artist"]);
    expect(VISUAL_SIZES.hero).toMatchObject({ width: 1920, height: 1080, label: "Hero" });
    expect(VISUAL_SIZES.cover).toMatchObject({ width: 1200, height: 630, label: "Kapak" });
    expect(VISUAL_SIZES.poster).toMatchObject({ width: 1080, height: 1350, label: "Afiş" });
    expect(VISUAL_SIZES.social).toMatchObject({ width: 1080, height: 1080, label: "Sosyal medya" });
    expect(VISUAL_SIZES.artist).toMatchObject({ width: 1080, height: 1350, label: "Sanatçı" });
  });

  it("tasarım modeli davetiye stüdyosuyla aynıdır", () => {
    expect(visualDesignSchema).toBe(invitationDesignSchema);
  });

  it("seçilen türün tuval boyutunu zorunlu kılar", () => {
    for (const kind of VISUAL_KINDS) {
      const valid = saveVisualDesignSchema.safeParse({
        eventId: crypto.randomUUID(),
        kind,
        design: designFor(kind),
        imageDataUrl,
      });
      expect(valid.success).toBe(true);

      const wrong = saveVisualDesignSchema.safeParse({
        eventId: crypto.randomUUID(),
        kind,
        design: designFor(kind === "hero" ? "poster" : "hero"),
        imageDataUrl,
      });
      expect(wrong.success).toBe(false);
    }
  });

  it("saklı tasarımı çözer, bozuk veride null döner", () => {
    const design = designFor("social");
    expect(parseStoredVisualDesign(design)).toEqual(design);
    expect(parseStoredVisualDesign({ version: 1, canvas: { width: 10, height: 10 }, layers: [] })).toBeNull();
    expect(parseStoredVisualDesign("bozuk")).toBeNull();
  });
});
