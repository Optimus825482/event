import { describe, expect, it } from "vitest";
import { GATE_FALLBACK_HOURS, GATE_LEAD_MINUTES, gateWindow } from "@/features/monitor/gate-flow";

const startsAt = new Date("2027-01-10T18:00:00Z");

describe("gateWindow", () => {
  it("sabitler", () => {
    expect(GATE_LEAD_MINUTES).toBe(60);
    expect(GATE_FALLBACK_HOURS).toBe(6);
  });

  it("başlangıçtan 60 dk önce açılır; bitiş saati varsa ve şimdi ondan önceyse şimdide kapanır", () => {
    const w = gateWindow(startsAt, new Date("2027-01-10T23:00:00Z"), new Date("2027-01-10T19:30:00Z"));
    expect(w.from.toISOString()).toBe("2027-01-10T17:00:00.000Z");
    expect(w.to.toISOString()).toBe("2027-01-10T19:30:00.000Z");
  });

  it("şimdi bitişi geçtiyse bitişte kapanır", () => {
    const w = gateWindow(startsAt, new Date("2027-01-10T23:00:00Z"), new Date("2027-01-11T05:00:00Z"));
    expect(w.to.toISOString()).toBe("2027-01-10T23:00:00.000Z");
  });

  it("bitiş yoksa başlangıçtan 6 saat sonra kapanır", () => {
    const w = gateWindow(startsAt, null, new Date("2027-01-12T00:00:00Z"));
    expect(w.to.toISOString()).toBe("2027-01-11T00:00:00.000Z");
  });

  it("şimdi başlangıçtan önceyse pencere ters kalır (boş dilim listesi çağıranda)", () => {
    const w = gateWindow(startsAt, null, new Date("2027-01-01T00:00:00Z"));
    expect(w.to.getTime()).toBeLessThan(w.from.getTime());
  });
});
