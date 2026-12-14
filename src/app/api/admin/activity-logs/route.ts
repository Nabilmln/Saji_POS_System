import { and, desc, eq, ilike, inArray, or, sql } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { auditEvents, diningTables, staffProfiles } from "@/db/schema";
import { apiPage, apiValidationError } from "@/lib/api-response";
import { requireAdmin } from "@/lib/auth/guards";
import { auth } from "@/lib/auth/server";
import { LIST_PAGE_SIZE } from "@/lib/pagination";

const querySchema = z.strictObject({
  page: z.coerce.number().int().min(1).max(100_000).default(1),
  pageSize: z.coerce.number().int().min(1).max(LIST_PAGE_SIZE).default(LIST_PAGE_SIZE),
  search: z.string().trim().max(120).optional(),
});

export async function GET(request: Request) {
  const admin = await requireAdmin(request);
  if (admin instanceof Response) return admin;

  const parsed = querySchema.safeParse(Object.fromEntries(new URL(request.url).searchParams));
  if (!parsed.success) return apiValidationError(parsed.error);
  const { page, pageSize, search } = parsed.data;

  const conditions = [];
  if (search) {
    const escaped = search.replace(/[%_\\]/g, "\\$&");
    const pattern = `%${escaped}%`;
    const searchClause = or(
      ilike(staffProfiles.displayName, pattern),
      ilike(staffProfiles.email, pattern),
      ilike(auditEvents.action, pattern),
      ilike(auditEvents.entityType, pattern),
      ilike(auditEvents.reason, pattern),
      ilike(diningTables.tableNumber, pattern),
      sql`${auditEvents.details}::text ILIKE ${pattern}`,
    );
    if (searchClause) conditions.push(searchClause);
  }

  const rows = await db
    .select({
      id: auditEvents.id,
      actorType: auditEvents.actorType,
      actorUserId: auditEvents.actorUserId,
      actorName: staffProfiles.displayName,
      actorEmail: staffProfiles.email,
      action: auditEvents.action,
      entityType: auditEvents.entityType,
      entityId: auditEvents.entityId,
      tableNumber: diningTables.tableNumber,
      reason: auditEvents.reason,
      details: auditEvents.details,
      createdAt: auditEvents.createdAt,
    })
    .from(auditEvents)
    .leftJoin(staffProfiles, eq(auditEvents.actorUserId, staffProfiles.userId))
    .leftJoin(diningTables, eq(auditEvents.tableId, diningTables.id))
    .where(conditions.length ? and(...conditions) : undefined)
    .orderBy(desc(auditEvents.createdAt), desc(auditEvents.id))
    .limit(pageSize + 1)
    .offset((page - 1) * pageSize);

  const missingEmailActorIds = [
    ...new Set(
      rows
        .filter((row) => row.actorUserId && !row.actorEmail)
        .map((row) => row.actorUserId as string),
    ),
  ];

  let authEmails = new Map<string, string>();
  if (missingEmailActorIds.length) {
    try {
      const users = await auth.admin.listUsers({
        query: {
          filterField: "id",
          filterOperator: "in",
          filterValue: missingEmailActorIds,
          limit: missingEmailActorIds.length,
        },
      });
      if (!users.error && users.data) {
        authEmails = new Map(users.data.users.map((user) => [user.id, user.email]));
      }
    } catch {
      // Fall back to email stored in staff_profiles when Neon Auth listUsers is unavailable.
    }
  }

  const targetStaffIds = [
    ...new Set(
      rows
        .filter((row) => row.entityType === "STAFF_PROFILE" && row.entityId)
        .map((row) => row.entityId as string),
    ),
  ];

  const targetStaffMap = new Map<string, string>();
  if (targetStaffIds.length) {
    const targets = await db
      .select({ userId: staffProfiles.userId, displayName: staffProfiles.displayName })
      .from(staffProfiles)
      .where(inArray(staffProfiles.userId, targetStaffIds));
    for (const target of targets) {
      targetStaffMap.set(target.userId, target.displayName);
    }
  }

  return apiPage(
    rows.map(({ actorUserId, ...row }) => ({
      ...row,
      actorEmail: row.actorEmail ?? (actorUserId ? authEmails.get(actorUserId) ?? null : null),
      targetName: row.entityId ? targetStaffMap.get(row.entityId) ?? null : null,
    })),
    page,
    pageSize,
  );
}
