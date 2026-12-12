import "server-only";
import { and, eq, isNull } from "drizzle-orm";
import { connection } from "next/server";
import { apiError } from "@/lib/api-response";
import { db } from "@/db";
import { staffProfiles } from "@/db/schema";
import { canAssignMenu, isMenuEnabled, isMenuLocked, MENU_DEFINITIONS } from "@/lib/rbac";
import { hasValidMutationOrigin, authorizeStaff, type StaffIdentity, type StaffRole } from "./access";
import { auth } from "./server";
import { readMenuOverrides } from "./menu-overrides";

async function requireRole(request: Request, role: StaffRole | null): Promise<StaffIdentity | Response> {
  await connection();
  if (!hasValidMutationOrigin(request)) {
    return apiError(403, "INVALID_ORIGIN", "Same-origin request required");
  }

  // The SDK bypasses its signed-cookie cache only when this query value is the string "true".
  const { data: session, error } = await auth.getSession({ query: { disableCookieCache: "true" } });
  if (error) return apiError(503, "AUTH_UNAVAILABLE", "Authentication service unavailable");
  const userId = session?.user?.id;
  if (!userId) return authorizeStaff(undefined, undefined, role);

  const profile = await db.query.staffProfiles.findFirst({
    where: and(eq(staffProfiles.userId, userId), isNull(staffProfiles.deletedAt)),
    columns: { userId: true, displayName: true, role: true, isActive: true, employmentStatus: true },
  });
  const identity = profile
    ? {
        userId: profile.userId,
        displayName: profile.displayName,
        role: profile.role as StaffRole,
        isActive: profile.isActive && profile.employmentStatus !== "INACTIVE",
      }
    : undefined;
  return authorizeStaff(userId, identity, role);
}

export function requireAccount(request: Request) {
  return requireRole(request, null);
}

export function requireAdmin(request: Request) {
  return requireRole(request, "ADMIN");
}

export async function requireMenuAccess(request: Request, menuKey: string, alternateMenuKey?: string): Promise<StaffIdentity | Response> {
  const account = await requireRole(request, null);
  if (account instanceof Response) return account;
  if (account.role === "ADMIN") return account;

  const role = account.role;
  const menus = MENU_DEFINITIONS.filter((menu) =>
    (menu.key === menuKey || menu.key === alternateMenuKey) && canAssignMenu(menu, role));
  if (!menus.length) return apiError(403, "FORBIDDEN", "Menu access required");
  if (menus.some((menu) => isMenuLocked(menu.key, role))) return account;

  const { byRole, byUser } = await readMenuOverrides(account.userId, role);
  const allowed = menus.some((menu) =>
    isMenuEnabled(menu, role, byRole.get(menu.key), byUser.get(menu.key)));
  if (!allowed) {
    return apiError(403, "FORBIDDEN", "Menu access required");
  }
  return account;
}
