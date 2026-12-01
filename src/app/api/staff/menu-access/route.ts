import { eq } from "drizzle-orm";
import { db } from "@/db";
import { roleMenuAccess } from "@/db/schema";
import { apiSuccess } from "@/lib/api-response";
import { requireAccount } from "@/lib/auth/guards";
import { getDefaultMenuEnabled, MENU_DEFINITIONS } from "@/lib/rbac";

export async function GET(request: Request) {
  const account = await requireAccount(request);
  if (account instanceof Response) return account;

  if (account.role === "ADMIN") {
    return apiSuccess({
      role: account.role,
      enabledMenus: [
        "/admin/reports",
        "/admin/settings",
        "/admin/menus",
        "/admin/tables",
        "/admin/staff",
        "/admin/attendance",
        "/admin/access",
        "/admin/logs",
      ],
    });
  }

  const saved = await db
    .select()
    .from(roleMenuAccess)
    .where(eq(roleMenuAccess.role, account.role));

  const map = new Map(saved.map((row) => [row.menuKey, row.enabled]));
  const enabledMenus = MENU_DEFINITIONS
    .filter((def) => {
      if (def.lockedForCashier && account.role === "CASHIER") return true;
      return map.get(def.key) ?? getDefaultMenuEnabled(def.key, account.role as "CASHIER" | "MANAGER");
    })
    .map((def) => def.key);

  return apiSuccess({ role: account.role, enabledMenus });
}
