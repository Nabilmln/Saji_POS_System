import { expect, it } from "vitest";
import { summarizeAttendance } from "./attendance";

it("counts real punches and distinct recorded absences, excluding leave and days worked", () => {
  const clockInAt = "2026-12-02T02:00:00.000Z";
  const clockOutAt = "2026-12-02T10:00:00.000Z";
  expect(summarizeAttendance([
    { shiftDate: "2026-12-02", status: "PRESENT", clockInAt, clockOutAt },
    { shiftDate: "2026-12-02", status: "ABSENT", clockInAt, clockOutAt: null },
    { shiftDate: "2026-12-03", status: "LATE", clockInAt, clockOutAt: null },
    { shiftDate: "2026-12-04", status: "ABSENT", clockInAt: null, clockOutAt: null },
    { shiftDate: "2026-12-04", status: "ABSENT", clockInAt: null, clockOutAt: null },
    { shiftDate: "2026-12-05", status: "LEAVE", clockInAt: null, clockOutAt: null },
  ])).toEqual({ clockIns: 2, clockOuts: 1, absentDays: 1 });
  expect(summarizeAttendance([])).toEqual({ clockIns: 0, clockOuts: 0, absentDays: 0 });
});
