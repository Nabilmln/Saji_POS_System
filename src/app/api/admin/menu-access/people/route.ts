import { and, asc, isNull, ne } from "drizzle-orm";
import { db } from "@/db";
import { staffProfiles } from "@/db/schema";
import { apiSuccess } from "@/lib/api-response";
import { requireAdmin } from "@/lib/auth/guards";

export async function GET(request: Request) {
  const admin = await requireAdmin(request);
  if (admin instanceof Response) return admin;

  const people = await db.select({
    userId: staffProfiles.userId,
    displayName: staffProfiles.displayName,
    email: staffProfiles.email,
    role: staffProfiles.role,
  }).from(staffProfiles).where(and(isNull(staffProfiles.deletedAt), ne(staffProfiles.role, "ADMIN")))
    .orderBy(asc(staffProfiles.displayName), asc(staffProfiles.userId));
  return apiSuccess(people);
}
