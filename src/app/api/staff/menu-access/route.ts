import { eq } from "drizzle-orm";
import { db } from "@/db";
import { roleMenuAccess } from "@/db/schema";
import { apiSuccess } from "@/lib/api-response";
import { requireAccount } from "@/lib/auth/guards";
import { isMenuEnabled, MENU_DEFINITIONS, workspaceHome } from "@/lib/rbac";

export async function GET(request: Request) {
  const account = await requireAccount(request);
  if (account instanceof Response) return account;

  if (account.role === "ADMIN") {
    return apiSuccess({
      role: account.role,
      displayName: account.displayName,
      home: workspaceHome(account.role),
      enabledMenus: [
        "/admin/reports",
        "/admin/settings",
        "/admin/menus",
        "/admin/tables",
        "/admin/staff",
        "/admin/attendance",
        "/admin/access",
        "/admin/logs",
        ...MENU_DEFINITIONS.filter((menu) => menu.panel === "STAFF").map((menu) => menu.key),
      ],
    });
  }

  const saved = await db
    .select()
    .from(roleMenuAccess)
    .where(eq(roleMenuAccess.role, account.role));

  const map = new Map(saved.map((row) => [row.menuKey, row.enabled]));
  const role = account.role;
  const enabledMenus = MENU_DEFINITIONS
    .filter((def) => isMenuEnabled(def, role, map.get(def.key)))
    .map((def) => def.key);

  return apiSuccess({ role, displayName: account.displayName, enabledMenus, home: workspaceHome(role, enabledMenus) });
}
