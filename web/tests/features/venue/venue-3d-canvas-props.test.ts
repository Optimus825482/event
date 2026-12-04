import { describe, expect, it } from "vitest";
import { canvasSettingsFor } from "@/features/venue/components/venue-3d-canvas-props";

describe("canvasSettingsFor", () => {
  it("iPhone güvenli kip", () =>
    expect(canvasSettingsFor({ lowPower: true, diamond: false })).toEqual({
      dpr: [1, 2],
      frameloop: "demand",
      shadows: false,
      gl: { antialias: false, preserveDrawingBuffer: false, powerPreference: "low-power", toneMappingExposure: 1.15 },
    }));

  it("güvenli kip Diamond planında da aynı", () =>
    expect(canvasSettingsFor({ lowPower: true, diamond: true })).toEqual(canvasSettingsFor({ lowPower: true, diamond: false })));

  it("mevcut davranış korunur", () =>
    expect(canvasSettingsFor({ lowPower: false, diamond: false })).toMatchObject({
      frameloop: "always",
      shadows: true,
      gl: { preserveDrawingBuffer: true },
    }));

  it("mevcut davranış birebir: R3F varsayılan dpr, antialias açık, Diamond'da gölge yok, güç tercihi yok", () => {
    expect(canvasSettingsFor({ lowPower: false, diamond: false })).toEqual({
      dpr: [1, 2],
      frameloop: "always",
      shadows: true,
      gl: { antialias: true, preserveDrawingBuffer: true, toneMappingExposure: 1.15 },
    });
    expect(canvasSettingsFor({ lowPower: false, diamond: true }).shadows).toBe(false);
    expect(canvasSettingsFor({ lowPower: false, diamond: true }).gl).not.toHaveProperty("powerPreference");
  });

  it("dpr üst sınırı 2'yi geçmez", () => {
    for (const lowPower of [true, false]) {
      const { dpr } = canvasSettingsFor({ lowPower, diamond: false });
      expect(Array.isArray(dpr) ? Math.max(...dpr) : dpr).toBeLessThanOrEqual(2);
    }
  });
});
