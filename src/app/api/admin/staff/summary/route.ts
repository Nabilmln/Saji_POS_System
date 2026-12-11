import { isNull, sql } from "drizzle-orm";
import { db } from "@/db";
import { staffProfiles } from "@/db/schema";
import { apiSuccess } from "@/lib/api-response";
import { requireAdmin } from "@/lib/auth/guards";

export async function GET(request: Request) {
  const admin = await requireAdmin(request);
  if (admin instanceof Response) return admin;

  const [summary] = await db
    .select({
      staff: sql<number>`count(*) filter (where ${staffProfiles.role} = 'STAFF')::int`,
      manager: sql<number>`count(*) filter (where ${staffProfiles.role} = 'MANAGER')::int`,
      cashier: sql<number>`count(*) filter (where ${staffProfiles.role} = 'CASHIER')::int`,
      active: sql<number>`count(*) filter (where ${staffProfiles.isActive} = true)::int`,
      inactive: sql<number>`count(*) filter (where ${staffProfiles.isActive} = false)::int`,
    })
    .from(staffProfiles)
    .where(isNull(staffProfiles.deletedAt));

  return apiSuccess(summary ?? { staff: 0, manager: 0, cashier: 0, active: 0, inactive: 0 });
}
