import { and, desc, eq, isNull } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { auditEvents, staffAttendance } from "@/db/schema";
import { parseBody } from "@/lib/admin/master-data";
import { apiError, apiSuccess } from "@/lib/api-response";
import { requireStaff } from "@/lib/auth/guards";

const actionSchema = z.strictObject({
  action: z.enum(["CLOCK_IN", "CLOCK_OUT"]),
  notes: z.string().trim().max(300).optional(),
});

function todayDateString() {
  return new Date().toISOString().slice(0, 10);
}

export async function GET(request: Request) {
  const staff = await requireStaff(request);
  if (staff instanceof Response) return staff;

  const shiftDate = todayDateString();
  const [latest] = await db
    .select()
    .from(staffAttendance)
    .where(and(eq(staffAttendance.userId, staff.userId), eq(staffAttendance.shiftDate, shiftDate)))
    .orderBy(desc(staffAttendance.clockInAt))
    .limit(1);

  return apiSuccess({ shiftDate, record: latest ?? null });
}

export async function POST(request: Request) {
  const staff = await requireStaff(request);
  if (staff instanceof Response) return staff;
  const body = await parseBody(request, actionSchema);
  if (body instanceof Response) return body;

  const shiftDate = todayDateString();

  if (body.action === "CLOCK_IN") {
    const [existingOpen] = await db
      .select()
      .from(staffAttendance)
      .where(and(
        eq(staffAttendance.userId, staff.userId),
        eq(staffAttendance.shiftDate, shiftDate),
        isNull(staffAttendance.clockOutAt),
      ))
      .limit(1);

    if (existingOpen) {
      return apiError(409, "ALREADY_CLOCKED_IN", "Anda sudah melakukan clock-in hari ini");
    }

    const [created] = await db.transaction(async (tx) => {
      const [row] = await tx
        .insert(staffAttendance)
        .values({
          userId: staff.userId,
          shiftDate,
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
        details: { shiftDate },
      });
      return [row];
    });

    return apiSuccess(created, 201);
  }

  const [openRecord] = await db
    .select()
    .from(staffAttendance)
    .where(and(
      eq(staffAttendance.userId, staff.userId),
      eq(staffAttendance.shiftDate, shiftDate),
      isNull(staffAttendance.clockOutAt),
    ))
    .orderBy(desc(staffAttendance.clockInAt))
    .limit(1);

  if (!openRecord) {
    return apiError(409, "NOT_CLOCKED_IN", "Belum ada sesi clock-in aktif hari ini");
  }

  const now = new Date();
  const [updated] = await db.transaction(async (tx) => {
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
      details: { shiftDate },
    });
    return [row];
  });

  return apiSuccess(updated);
}
