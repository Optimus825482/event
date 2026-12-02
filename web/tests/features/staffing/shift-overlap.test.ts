import { describe, expect, it } from "vitest";
import { effectiveRange, findShiftOverlaps, overlapMessage, rangesOverlap, type TimedAssignment } from "@/features/staffing/shift-overlap";

const duty = (o: Partial<TimedAssignment> & { staffId: string }): TimedAssignment => ({
  shiftId: null,
  assignmentType: "table",
  shiftStart: null,
  shiftEnd: null,
  specialTaskStartTime: null,
  specialTaskEndTime: null,
  ...o,
});

const SHIFTS = [
  { id: "aksam", startTime: "18:00:00", endTime: "02:00:00" },
  { id: "gece", startTime: "02:00:00", endTime: "06:00:00" },
  { id: "gunduz", startTime: "10:00:00", endTime: "16:00:00" },
];

describe("rangesOverlap", () => {
  it.each([
    ["18:00", "22:00", "20:00", "23:00", true],
    ["18:00", "22:00", "22:00", "02:00", false],
    ["18:00", "02:00", "01:00", "03:00", true],
    ["18:00", "02:00", "02:00", "06:00", false],
    ["22:00", "04:00", "23:00", "01:00", true],
    ["10:00", "16:00", "18:00", "02:00", false],
    ["bozuk", "16:00", "10:00", "12:00", false],
  ])("%s–%s ile %s–%s → %s", (as, ae, bs, be, expected) => {
    expect(rangesOverlap({ start: as, end: ae }, { start: bs, end: be })).toBe(expected);
    expect(rangesOverlap({ start: bs, end: be }, { start: as, end: ae })).toBe(expected);
  });
});

describe("effectiveRange", () => {
  const shifts = new Map(SHIFTS.map((s) => [s.id, s]));

  it("özel görev saati > kişiye özel saat > vardiya saati; saati yoksa null", () => {
    expect(
      effectiveRange(
        duty({ staffId: "p", shiftId: "aksam", assignmentType: "special_task", specialTaskStartTime: "19:00", specialTaskEndTime: "20:00" }),
        shifts,
      ),
    ).toEqual({ start: "19:00", end: "20:00" });
    expect(effectiveRange(duty({ staffId: "p", shiftId: "aksam", shiftStart: "20:00", shiftEnd: "23:00" }), shifts)).toEqual({
      start: "20:00",
      end: "23:00",
    });
    expect(effectiveRange(duty({ staffId: "p", shiftId: "aksam" }), shifts)).toEqual({ start: "18:00:00", end: "02:00:00" });
    expect(effectiveRange(duty({ staffId: "p" }), shifts)).toBeNull();
  });
});

describe("findShiftOverlaps", () => {
  it("aynı personelin çakışan iki görevini bir kez bildirir; farklı personel ve uç uca vardiya sayılmaz", () => {
    const overlaps = findShiftOverlaps(
      [
        duty({ staffId: "ayse", shiftId: "aksam" }),
        duty({ staffId: "ayse", shiftId: "gece" }),
        duty({ staffId: "ayse", assignmentType: "special_task", specialTaskStartTime: "21:00", specialTaskEndTime: "22:00" }),
        duty({ staffId: "can", shiftId: "aksam" }),
        duty({ staffId: "can" }),
      ],
      SHIFTS,
    );
    expect(overlaps).toEqual([
      { staffId: "ayse", first: { start: "18:00:00", end: "02:00:00" }, second: { start: "21:00", end: "22:00" }, otherEventName: null },
    ]);
    expect(overlapMessage(overlaps[0]!, "Ayşe Yılmaz")).toBe("Ayşe Yılmaz: saatleri çakışan iki görev var (18:00–02:00 ve 21:00–22:00)");
  });

  it("aynı gündeki başka etkinlikteki görevle çakışmayı etkinlik adıyla bildirir", () => {
    const overlaps = findShiftOverlaps([duty({ staffId: "ayse", shiftId: "aksam" })], SHIFTS, [
      { staffId: "ayse", eventName: "Öğle Daveti", start: "10:00:00", end: "16:00:00" },
      { staffId: "ayse", eventName: "Gala", start: "20:00:00", end: "23:00:00" },
      { staffId: "can", eventName: "Gala", start: "20:00:00", end: "23:00:00" },
    ]);
    expect(overlaps).toHaveLength(1);
    expect(overlapMessage(overlaps[0]!, "Ayşe Yılmaz")).toBe(
      "Ayşe Yılmaz: saatleri çakışan iki görev var (18:00–02:00 ve 20:00–23:00 (Gala))",
    );
  });
});
