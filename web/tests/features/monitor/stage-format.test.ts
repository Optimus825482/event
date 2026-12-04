import { describe, expect, it } from "vitest";
import { formatStageDuration, formatStageMoment } from "@/features/monitor/stage-format";

describe("formatStageDuration", () => {
  it.each([
    [null, "—"],
    [-5, "—"],
    [Number.NaN, "—"],
    [0, "1 dk'dan az"],
    [20, "20 dk"],
    [60, "1 sa"],
    [260, "4 sa 20 dk"],
    [1440, "1 gün"],
    [3 * 1440 + 4 * 60 + 30, "3 gün 4 sa"],
    [400 * 1440, "400 gün"],
  ])("%s dakika → %s", (minutes, text) => {
    expect(formatStageDuration(minutes)).toBe(text);
  });
});

describe("formatStageMoment", () => {
  it("Asia/Famagusta saatiyle tarih ve saat yazar", () => {
    expect(formatStageMoment("2026-12-04T12:05:00Z")).toBe("4 Ara 2026 14:05");
  });
  it("geçersiz girişte boş dizge", () => {
    expect(formatStageMoment("bozuk")).toBe("");
  });
});
