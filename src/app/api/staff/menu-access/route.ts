import { apiSuccess } from "@/lib/api-response";
import { requireAccount } from "@/lib/auth/guards";
import { readMenuOverrides } from "@/lib/auth/menu-overrides";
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
        "/admin/access",
        "/admin/attendance",
        "/admin/logs",
        ...MENU_DEFINITIONS.filter((menu) => menu.panel === "STAFF" && menu.key !== "/pos/attendance").map((menu) => menu.key),
      ],
    });
  }

  const role = account.role;
  const { byRole, byUser } = await readMenuOverrides(account.userId, role);
  const enabledMenus = MENU_DEFINITIONS
    .filter((def) => isMenuEnabled(def, role, byRole.get(def.key), byUser.get(def.key)))
    .map((def) => def.key);

  return apiSuccess({ role, displayName: account.displayName, enabledMenus, home: workspaceHome(role, enabledMenus) });
}
