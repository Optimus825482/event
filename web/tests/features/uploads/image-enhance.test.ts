import sharp from "sharp";
import { describe, expect, it } from "vitest";
import { enhanceImage, type EnhanceParams } from "@/features/uploads/image-enhance";
import { ImageRejectedError } from "@/features/uploads/images";

async function solid(background: string, width = 40, height = 30): Promise<Buffer> {
  return sharp({ create: { width, height, channels: 3, background } }).png().toBuffer();
}

async function metadata(buffer: Buffer) {
  return sharp(buffer).metadata();
}

async function mean(buffer: Buffer): Promise<number> {
  const stats = await sharp(buffer).stats();
  return stats.channels[0]!.mean;
}

describe("enhanceImage", () => {
  it("varsayılan ayarlar WebP üretir ve boyutu korur", async () => {
    const output = await enhanceImage(await solid("#808080"));
    const meta = await metadata(output);
    expect(meta.format).toBe("webp");
    expect(meta.width).toBe(40);
    expect(meta.height).toBe(30);
  });

  it("parlaklık 200 görüntüyü aydınlatır", async () => {
    const input = await solid("#808080");
    const output = await enhanceImage(input, { brightness: 200 });
    expect(await mean(output)).toBeGreaterThan(200);
  });

  it("kontrast 150 koyu tonu daha da koyulaştırır", async () => {
    const input = await solid("#404040");
    const output = await enhanceImage(input, { contrast: 150 });
    // 1.5 * 64 - 64 = 32
    expect(Math.abs((await mean(output)) - 32)).toBeLessThan(6);
  });

  it("rotate 90 en ve boyu yer değiştirir", async () => {
    const output = await enhanceImage(await solid("#336699"), { rotate: 90 });
    const meta = await metadata(output);
    expect(meta.width).toBe(30);
    expect(meta.height).toBe(40);
  });

  it("crop verilen bölgeyi keser", async () => {
    const output = await enhanceImage(await solid("#336699"), {
      crop: { x: 5, y: 5, width: 10, height: 12 },
    });
    const meta = await metadata(output);
    expect(meta.width).toBe(10);
    expect(meta.height).toBe(12);
  });

  it("crop koordinatları döndürme sonrası yöne göre doğrulanır", async () => {
    const input = await solid("#336699");
    await expect(
      enhanceImage(input, { rotate: 90, crop: { x: 0, y: 0, width: 40, height: 20 } }),
    ).rejects.toBeInstanceOf(ImageRejectedError);
    const output = await enhanceImage(input, { rotate: 90, crop: { x: 0, y: 0, width: 30, height: 20 } });
    const meta = await metadata(output);
    expect(meta.width).toBe(30);
    expect(meta.height).toBe(20);
  });

  it("kenar dışına taşan crop reddedilir", async () => {
    await expect(
      enhanceImage(await solid("#336699"), { crop: { x: 30, y: 0, width: 20, height: 10 } }),
    ).rejects.toBeInstanceOf(ImageRejectedError);
  });

  it("0-200 dışındaki değerler reddedilir", async () => {
    const input = await solid("#336699");
    await expect(enhanceImage(input, { brightness: 201 })).rejects.toBeInstanceOf(ImageRejectedError);
    await expect(enhanceImage(input, { contrast: -1 })).rejects.toBeInstanceOf(ImageRejectedError);
    await expect(
      enhanceImage(input, { rotate: 45 as unknown as EnhanceParams["rotate"] }),
    ).rejects.toBeInstanceOf(ImageRejectedError);
  });

  it("büyük görüntü 2048 px sınırına küçültülür", async () => {
    const input = await solid("#336699", 3000, 10);
    const output = await enhanceImage(input);
    const meta = await metadata(output);
    expect(meta.width).toBe(2048);
    expect(meta.height).toBeLessThanOrEqual(10);
  });

  it("keskinlik 100 üstünde uygulanır ve geçerli WebP döner", async () => {
    const output = await enhanceImage(await solid("#336699"), { sharpen: 150 });
    expect((await metadata(output)).format).toBe("webp");
  });

  it("bozuk tampon ImageRejectedError ile reddedilir", async () => {
    await expect(enhanceImage(Buffer.alloc(32))).rejects.toBeInstanceOf(ImageRejectedError);
  });
});
