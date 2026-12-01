import { desc, eq } from "drizzle-orm";
import { db } from "@/db";
import { auditEvents, staffProfiles } from "@/db/schema";
import { apiSuccess } from "@/lib/api-response";
import { requireAdmin } from "@/lib/auth/guards";

export async function GET(request: Request) {
  const admin = await requireAdmin(request);
  if (admin instanceof Response) return admin;

  const rows = await db
    .select({
      id: auditEvents.id,
      actorType: auditEvents.actorType,
      actorName: staffProfiles.displayName,
      action: auditEvents.action,
      entityType: auditEvents.entityType,
      entityId: auditEvents.entityId,
      reason: auditEvents.reason,
      details: auditEvents.details,
      createdAt: auditEvents.createdAt,
    })
    .from(auditEvents)
    .leftJoin(staffProfiles, eq(auditEvents.actorUserId, staffProfiles.userId))
    .orderBy(desc(auditEvents.createdAt))
    .limit(100);

  return apiSuccess(rows);
}
