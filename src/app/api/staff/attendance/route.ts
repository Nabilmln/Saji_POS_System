import { and, desc, eq, ilike, inArray, isNotNull, isNull, or } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { auditEvents, staffAttendance, staffProfiles } from "@/db/schema";
import { parseBody } from "@/lib/admin/master-data";
import { apiError, apiSuccess } from "@/lib/api-response";
import { requireMenuAccess } from "@/lib/auth/guards";
import { restaurantDate } from "@/lib/time";

const actionSchema = z.strictObject({
  action: z.enum(["CLOCK_IN", "CLOCK_OUT"]),
  employeeName: z.string().trim().min(1).max(120).optional(),
  notes: z.string().trim().max(300).optional(),
});

const workedShift = and(inArray(staffAttendance.status, ["PRESENT", "LATE"]), isNotNull(staffAttendance.clockInAt));

export async function GET(request: Request) {
  const staff = await requireMenuAccess(request, "/pos/attendance");
  if (staff instanceof Response) return staff;

  const shiftDate = restaurantDate(new Date());
  const [latest] = await db
    .select()
    .from(staffAttendance)
    .where(and(eq(staffAttendance.userId, staff.userId), workedShift,
      or(eq(staffAttendance.shiftDate, shiftDate), isNull(staffAttendance.clockOutAt))))
    .orderBy(desc(isNull(staffAttendance.clockOutAt)), desc(staffAttendance.clockInAt))
    .limit(1);

  return apiSuccess({ shiftDate: latest?.shiftDate ?? shiftDate, record: latest ?? null });
}

export async function POST(request: Request) {
  const staff = await requireMenuAccess(request, "/pos/attendance");
  if (staff instanceof Response) return staff;
  const body = await parseBody(request, actionSchema);
  if (body instanceof Response) return body;

  return db.transaction(async (tx) => {
    let targetUserId = staff.userId;
    let targetName: string | undefined;
    if (body.employeeName) {
      const matches = await tx.select({ userId: staffProfiles.userId, displayName: staffProfiles.displayName })
        .from(staffProfiles)
        .where(and(isNull(staffProfiles.deletedAt), ilike(staffProfiles.displayName, body.employeeName)));
      if (!matches.length) return apiError(404, "STAFF_NOT_FOUND", "Karyawan dengan nama tersebut tidak ditemukan.");
      if (matches.length > 1) return apiError(409, "AMBIGUOUS_STAFF_NAME", "Nama karyawan cocok dengan lebih dari satu akun. Gunakan nama lengkap.");
      targetUserId = matches[0].userId;
      targetName = matches[0].displayName;
    }

    await tx.select({ userId: staffProfiles.userId }).from(staffProfiles)
      .where(eq(staffProfiles.userId, targetUserId)).for("update");
    const now = new Date();
    const shiftDate = restaurantDate(now);
    const [openRecord] = await tx.select().from(staffAttendance)
      .where(and(eq(staffAttendance.userId, targetUserId), workedShift, isNull(staffAttendance.clockOutAt)))
      .orderBy(desc(staffAttendance.clockInAt)).limit(1);

    if (body.action === "CLOCK_IN") {
      if (openRecord) return apiError(409, "ALREADY_CLOCKED_IN", "Masih ada shift yang belum ditutup.");
      const [row] = await tx
        .insert(staffAttendance)
        .values({
          userId: targetUserId,
          shiftDate,
          clockInAt: now,
          status: "PRESENT",
          notes: body.notes ?? null,
        })
        .returning();
      await tx.insert(auditEvents).values({
        actorUserId: staff.userId,
        actorType: "STAFF",
        action: "STAFF_CLOCK_IN",
        entityType: "STAFF_ATTENDANCE",
        entityId: row.id,
        details: { shiftDate, ...(targetName ? { targetUserId, employeeName: targetName } : {}) },
      });
      return apiSuccess(row, 201);
    }

    if (!openRecord) return apiError(409, "NOT_CLOCKED_IN", "Belum ada catatan masuk yang aktif.");
    const [row] = await tx
      .update(staffAttendance)
      .set({ clockOutAt: now, updatedAt: now, notes: body.notes ?? openRecord.notes })
      .where(eq(staffAttendance.id, openRecord.id))
      .returning();
    await tx.insert(auditEvents).values({
      actorUserId: staff.userId,
      actorType: "STAFF",
      action: "STAFF_CLOCK_OUT",
      entityType: "STAFF_ATTENDANCE",
      entityId: row.id,
      details: { shiftDate: openRecord.shiftDate, ...(targetName ? { targetUserId, employeeName: targetName } : {}) },
    });
    return apiSuccess(row);
  });
}
