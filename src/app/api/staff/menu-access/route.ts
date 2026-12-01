import { eq } from "drizzle-orm";
import { db } from "@/db";
import { roleMenuAccess } from "@/db/schema";
import { apiSuccess } from "@/lib/api-response";
import { requireStaff } from "@/lib/auth/guards";
import { MENU_DEFINITIONS } from "@/app/api/admin/menu-access/route";

export async function GET(request: Request) {
  const staff = await requireStaff(request);
  if (staff instanceof Response) return staff;

  const saved = await db
    .select()
    .from(roleMenuAccess)
    .where(eq(roleMenuAccess.role, staff.role));

  const map = new Map(saved.map((row) => [row.menuKey, row.enabled]));
  const enabledMenus = MENU_DEFINITIONS
    .filter((def) => map.get(def.key) ?? def.defaultRoles.includes(staff.role))
    .map((def) => def.key);

  return apiSuccess({ role: staff.role, enabledMenus });
}
