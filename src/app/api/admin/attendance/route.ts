import { and, asc, desc, eq, gte, isNotNull, isNull, lte, ne, or } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { auditEvents, staffAttendance, staffProfiles } from "@/db/schema";
import { parseBody } from "@/lib/admin/master-data";
import { apiError, apiSuccess, apiValidationError } from "@/lib/api-response";
import { requireMenuAccess } from "@/lib/auth/guards";
import { summarizeAttendance } from "@/lib/admin/attendance";
import { restaurantDate } from "@/lib/time";

const querySchema = z.strictObject({
  shiftDate: z.iso.date().optional(),
  userId: z.uuid().optional(),
  month: z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/).optional(),
});

const postSchema = z.strictObject({
  userId: z.uuid(),
  shiftDate: z.iso.date(),
  status: z.enum(["PRESENT", "LATE", "ABSENT", "LEAVE"]),
  notes: z.string().trim().max(300).optional().nullable(),
});

const attendanceFields = {
  id: staffAttendance.id,
  shiftDate: staffAttendance.shiftDate,
  status: staffAttendance.status,
  notes: staffAttendance.notes,
  clockInAt: staffAttendance.clockInAt,
  clockOutAt: staffAttendance.clockOutAt,
};

function attendanceRecord<T extends { status: string; clockInAt: Date | null; clockOutAt: Date | null }>(row: T): T {
  return row.status === "ABSENT" || row.status === "LEAVE" ? { ...row, clockInAt: null, clockOutAt: null } : row;
}

async function monthlyAttendance(month: string, userId?: string) {
  const rows = await db.select({
    userId: staffProfiles.userId, displayName: staffProfiles.displayName, role: staffProfiles.role,
    deletedAt: staffProfiles.deletedAt, ...attendanceFields,
  }).from(staffProfiles)
    .leftJoin(staffAttendance, and(eq(staffAttendance.userId, staffProfiles.userId),
      gte(staffAttendance.shiftDate, `${month}-01`), lte(staffAttendance.shiftDate, `${month}-31`)))
    .where(and(
      userId ? eq(staffProfiles.userId, userId) : undefined,
      or(and(isNull(staffProfiles.deletedAt), ne(staffProfiles.role, "ADMIN")), isNotNull(staffAttendance.id)),
    ))
    .orderBy(asc(staffProfiles.displayName), asc(staffProfiles.userId), desc(staffAttendance.shiftDate), desc(staffAttendance.clockInAt));

  type RecordRow = {
    id: string; shiftDate: string; status: string; notes: string | null;
    clockInAt: Date | null; clockOutAt: Date | null;
  };
  const team = new Map<string, { userId: string; displayName: string; role: string; canRecord: boolean; records: RecordRow[] }>();
  for (const { userId, displayName, role, deletedAt, ...record } of rows) {
    let member = team.get(userId);
    if (!member) {
      member = { userId, displayName, role, canRecord: !deletedAt, records: [] };
      team.set(userId, member);
    }
    if (record.id && record.shiftDate && record.status) {
      member.records.push(attendanceRecord({ ...record, id: record.id, shiftDate: record.shiftDate, status: record.status }));
    }
  }
  return apiSuccess([...team.values()].map((member) => ({ ...member, ...summarizeAttendance(member.records) })));
}

export async function GET(request: Request) {
  const admin = await requireMenuAccess(request, "/admin/attendance");
  if (admin instanceof Response) return admin;
  const parsed = querySchema.safeParse(Object.fromEntries(new URL(request.url).searchParams));
  if (!parsed.success) return apiValidationError(parsed.error);
  if (parsed.data.month) return monthlyAttendance(parsed.data.month, parsed.data.userId);

  const conditions = [];
  if (parsed.data.shiftDate) conditions.push(eq(staffAttendance.shiftDate, parsed.data.shiftDate));
  if (parsed.data.userId) conditions.push(eq(staffAttendance.userId, parsed.data.userId));

  const rows = await db
    .select({
      userId: staffAttendance.userId,
      displayName: staffProfiles.displayName,
      role: staffProfiles.role,
      ...attendanceFields,
    })
    .from(staffAttendance)
    .innerJoin(staffProfiles, eq(staffAttendance.userId, staffProfiles.userId))
    .where(conditions.length ? and(...conditions) : undefined)
    .orderBy(desc(staffAttendance.shiftDate), desc(staffAttendance.clockInAt))
    .limit(100);

  return apiSuccess(rows.map(attendanceRecord));
}

export async function POST(request: Request) {
  const admin = await requireMenuAccess(request, "/admin/attendance");
  if (admin instanceof Response) return admin;
  const body = await parseBody(request, postSchema);
  if (body instanceof Response) return body;

  if (body.shiftDate > restaurantDate(new Date())) return apiError(422, "VALIDATION_ERROR", "Tanggal absensi tidak boleh di masa depan.");

  return db.transaction(async (tx) => {
    const [staff] = await tx.select().from(staffProfiles).where(eq(staffProfiles.userId, body.userId)).for("update");
    if (!staff || staff.deletedAt) return apiError(404, "STAFF_NOT_FOUND", "Staff account not found");
    const [existing] = await tx.select({ id: staffAttendance.id }).from(staffAttendance)
      .where(and(eq(staffAttendance.userId, body.userId), eq(staffAttendance.shiftDate, body.shiftDate))).limit(1);
    if (existing) return apiError(409, "ATTENDANCE_EXISTS", "Sudah ada catatan absensi pada tanggal ini.");
    const [row] = await tx
      .insert(staffAttendance)
      .values({
        userId: body.userId,
        shiftDate: body.shiftDate,
        clockInAt: null,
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
    return apiSuccess(row, 201);
  });
}
