import { beforeEach, describe, expect, it } from "vitest";
import { db } from "@/db/client";
import { listSameDayDuties } from "@/features/staffing/same-day-duties";
import { truncateAll } from "../../helpers/db";
import * as f from "../../helpers/factories";

beforeEach(truncateAll);

describe("listSameDayDuties", () => {
  it("aynı gündeki başka etkinliklerin saatli görevlerini döner; iptal, başka gün ve saatsiz görev sayılmaz", async () => {
    // Kıbrıs saatiyle 10 Ocak 2027 akşamı.
    const event = await f.createEvent(db, { name: "Gala", startsAt: new Date("2027-01-10T18:00:00Z") });
    const sameDay = await f.createEvent(db, { name: "Öğle Daveti", startsAt: new Date("2027-01-10T09:00:00Z") });
    const cancelled = await f.createEvent(db, { status: "cancelled", startsAt: new Date("2027-01-10T10:00:00Z") });
    const nextDay = await f.createEvent(db, { startsAt: new Date("2027-01-11T18:00:00Z") });
    const staff = await f.createStaff(db);
    const other = await f.createStaff(db);
    const shift = await f.createShift(db, { startTime: "10:00", endTime: "16:00" });

    await f.createAssignment(db, { eventId: event.id, staffId: staff.id, shiftId: shift.id });
    await f.createAssignment(db, { eventId: sameDay.id, staffId: staff.id, shiftId: shift.id });
    await f.createAssignment(db, { eventId: sameDay.id, staffId: other.id, shiftId: shift.id, shiftStart: "11:00", shiftEnd: "13:00" });
    await f.createAssignment(db, { eventId: sameDay.id, staffId: other.id });
    await f.createAssignment(db, { eventId: cancelled.id, staffId: staff.id, shiftId: shift.id });
    await f.createAssignment(db, { eventId: nextDay.id, staffId: staff.id, shiftId: shift.id });

    const duties = await listSameDayDuties(db, event);
    expect(duties).toEqual([
      { staffId: staff.id, eventName: "Öğle Daveti", start: "10:00:00", end: "16:00:00" },
      { staffId: other.id, eventName: "Öğle Daveti", start: "11:00:00", end: "13:00:00" },
    ]);
  });
});
