export const ATTENDANCE_STATUS_LABELS = {
  PRESENT: "Hadir",
  LATE: "Terlambat",
  ABSENT: "Tidak hadir",
  LEAVE: "Cuti",
} as const;

type Shift = {
  shiftDate: string;
  status: string;
  clockInAt: Date | string | null;
  clockOutAt: Date | string | null;
};

export function summarizeAttendance(shifts: Shift[]) {
  const workedDays = new Set<string>();
  const absences = new Set<string>();
  let clockIns = 0;
  let clockOuts = 0;
  for (const shift of shifts) {
    if (shift.status === "ABSENT") absences.add(shift.shiftDate);
    if (shift.status !== "PRESENT" && shift.status !== "LATE") continue;
    if (shift.clockInAt) {
      clockIns++;
      workedDays.add(shift.shiftDate);
    }
    if (shift.clockOutAt) clockOuts++;
  }
  return {
    clockIns,
    clockOuts,
    absentDays: [...absences].filter((day) => !workedDays.has(day)).length,
  };
}
