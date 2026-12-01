import { existsSync, readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const FOLDER = path.resolve(import.meta.dirname, "../../drizzle");
const ZERO_UUID = "00000000-0000-0000-0000-000000000000";

interface Entry {
  idx: number;
  tag: string;
  when: number;
}
interface Snapshot {
  id: string;
  prevId: string;
}

const entries: Entry[] = JSON.parse(readFileSync(path.join(FOLDER, "meta", "_journal.json"), "utf8")).entries;
const pad4 = (n: number) => String(n).padStart(4, "0");
const snapshotPath = (i: number) => path.join(FOLDER, "meta", `${pad4(i)}_snapshot.json`);

/**
 * Elle yazılmış migration'lar: `drizzle-kit generate` çıktısı olmadıkları için snapshot dosyaları yoktur.
 * Liste kapalıdır; yeni bir migration snapshot'sız eklenirse test düşer.
 */
const HAND_WRITTEN = new Set([
  "0024_sync_diamond_ballroom_template",
  "0025_clean_demo_descriptions",
  "0027_merit_diamond_aligned_template",
  "0037_studio_gallery_pool",
]);
/**
 * Tarihsel istisna: 0025 elle ileri bir zaman damgasıyla yazıldı, 0026 ondan küçük kaldı. Uygulanmış göç
 * geçmişinin zaman damgası değiştirilemez (göç denetimleri damgaları karşılaştırır); başka terslik kabul edilmez.
 */
const KNOWN_WHEN_INVERSIONS = new Set(["0026_red_slayback"]);

describe("drizzle/meta/_journal.json bütünlüğü", () => {
  it("journal sıra numaraları 0'dan kesintisiz, etiketler numarayla başlar", () => {
    expect(entries.length).toBeGreaterThan(0);
    entries.forEach((e, i) => {
      expect(e.idx).toBe(i);
      expect(e.tag.startsWith(`${pad4(i)}_`)).toBe(true);
    });
  });

  it("when değerleri kesin artan", () => {
    for (let i = 1; i < entries.length; i++) {
      if (KNOWN_WHEN_INVERSIONS.has(entries[i]!.tag)) continue;
      expect(entries[i]!.when, `${entries[i]!.tag} when değeri öncekinden büyük olmalı`).toBeGreaterThan(entries[i - 1]!.when);
    }
    // En yeni migration her zaman en büyük damgayı taşır; yoksa güncel veritabanlarında atlanır.
    const last = entries[entries.length - 1]!;
    expect(last.when).toBe(Math.max(...entries.map((e) => e.when)));
  });

  it("her girdinin SQL dosyası, üretilmiş olanların snapshot dosyası var; snapshot zinciri kopuk değil", () => {
    let prev: Snapshot | undefined;
    entries.forEach((e, i) => {
      expect(existsSync(path.join(FOLDER, `${e.tag}.sql`)), `${e.tag}.sql yok`).toBe(true);
      if (HAND_WRITTEN.has(e.tag)) {
        expect(existsSync(snapshotPath(i)), `${e.tag} artık snapshot taşıyor; HAND_WRITTEN listesinden çıkarın`).toBe(false);
        return;
      }
      expect(existsSync(snapshotPath(i)), `${pad4(i)}_snapshot.json yok`).toBe(true);
      const snap: Snapshot = JSON.parse(readFileSync(snapshotPath(i), "utf8"));
      expect(snap.prevId, `${pad4(i)} snapshot zinciri`).toBe(prev ? prev.id : ZERO_UUID);
      prev = snap;
    });
  });

  it("klasörde journal'a girmemiş SQL dosyası yok", () => {
    const inJournal = new Set(entries.map((e) => `${e.tag}.sql`));
    const onDisk = readdirSync(FOLDER).filter((f) => f.endsWith(".sql"));
    expect(onDisk.filter((f) => !inJournal.has(f))).toEqual([]);
  });
});
