import { and, desc, eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { auditEvents, staffAttendance, staffProfiles } from "@/db/schema";
import { parseBody } from "@/lib/admin/master-data";
import { apiError, apiSuccess, apiValidationError } from "@/lib/api-response";
import { requireMenuAccess } from "@/lib/auth/guards";

const querySchema = z.strictObject({
  shiftDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  userId: z.uuid().optional(),
});

const postSchema = z.strictObject({
  userId: z.uuid(),
  shiftDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  status: z.enum(["PRESENT", "LATE", "ABSENT", "LEAVE"]),
  notes: z.string().trim().max(300).optional().nullable(),
});

export async function GET(request: Request) {
  const admin = await requireMenuAccess(request, "/admin/attendance");
  if (admin instanceof Response) return admin;
  const parsed = querySchema.safeParse(Object.fromEntries(new URL(request.url).searchParams));
  if (!parsed.success) return apiValidationError(parsed.error);

  const conditions = [];
  if (parsed.data.shiftDate) conditions.push(eq(staffAttendance.shiftDate, parsed.data.shiftDate));
  if (parsed.data.userId) conditions.push(eq(staffAttendance.userId, parsed.data.userId));

  const rows = await db
    .select({
      id: staffAttendance.id,
      userId: staffAttendance.userId,
      displayName: staffProfiles.displayName,
      role: staffProfiles.role,
      shiftDate: staffAttendance.shiftDate,
      clockInAt: staffAttendance.clockInAt,
      clockOutAt: staffAttendance.clockOutAt,
      status: staffAttendance.status,
      notes: staffAttendance.notes,
    })
    .from(staffAttendance)
    .innerJoin(staffProfiles, eq(staffAttendance.userId, staffProfiles.userId))
    .where(conditions.length ? and(...conditions) : undefined)
    .orderBy(desc(staffAttendance.shiftDate), desc(staffAttendance.clockInAt))
    .limit(100);

  return apiSuccess(rows);
}

export async function POST(request: Request) {
  const admin = await requireMenuAccess(request, "/admin/attendance");
  if (admin instanceof Response) return admin;
  const body = await parseBody(request, postSchema);
  if (body instanceof Response) return body;

  const [staff] = await db.select().from(staffProfiles).where(eq(staffProfiles.userId, body.userId));
  if (!staff || staff.deletedAt) return apiError(404, "STAFF_NOT_FOUND", "Staff account not found");

  const [created] = await db.transaction(async (tx) => {
    const [row] = await tx
      .insert(staffAttendance)
      .values({
        userId: body.userId,
        shiftDate: body.shiftDate,
        status: body.status,
        notes: body.notes ?? null,
      })
      .returning();
    await tx.insert(auditEvents).values({
      actorUserId: admin.userId,
      actorType: "STAFF",
      action: "ATTENDANCE_RECORDED",
      entityType: "STAFF_ATTENDANCE",
      entityId: row.id,
      details: { targetUserId: body.userId, shiftDate: body.shiftDate, status: body.status },
    });
    return [row];
  });

  return apiSuccess(created, 201);
}
