import { and, eq, isNull } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { auditEvents, roleMenuAccess, staffProfiles, userMenuAccess } from "@/db/schema";
import { parseBody } from "@/lib/admin/master-data";
import { userMenuSettings } from "@/lib/admin/user-menu-access";
import { apiError, apiSuccess } from "@/lib/api-response";
import { requireAdmin } from "@/lib/auth/guards";
import { readMenuOverrides } from "@/lib/auth/menu-overrides";
import { canAssignMenu, isMenuEnabled, isMenuLocked, MENU_DEFINITIONS, TEAM_ROLES } from "@/lib/rbac";

const roleSchema = z.enum(TEAM_ROLES);
const patchSchema = z.strictObject({
  role: roleSchema,
  menuKey: z.string().min(1).max(64),
  enabled: z.boolean().nullable(),
});

const userNotFound = () => apiError(404, "STAFF_NOT_FOUND", "Staff account not found");
type UserRoute = { params: Promise<{ userId: string }> };

export async function GET(request: Request, { params }: UserRoute) {
  const admin = await requireAdmin(request);
  if (admin instanceof Response) return admin;
  const { userId } = await params;
  if (!z.uuid().safeParse(userId).success) return userNotFound();
  const [profile] = await db.select({ role: staffProfiles.role }).from(staffProfiles)
    .where(and(eq(staffProfiles.userId, userId), isNull(staffProfiles.deletedAt)));
  const parsed = roleSchema.safeParse(profile?.role);
  if (!parsed.success) return userNotFound();

  const role = parsed.data;
  const { byRole, byUser } = await readMenuOverrides(userId, role);
  return apiSuccess(userMenuSettings(role, byRole, byUser));
}

export async function PATCH(request: Request, { params }: UserRoute) {
  const admin = await requireAdmin(request);
  if (admin instanceof Response) return admin;
  const { userId } = await params;
  if (!z.uuid().safeParse(userId).success) return userNotFound();
  const body = await parseBody(request, patchSchema);
  if (body instanceof Response) return body;
  const menu = MENU_DEFINITIONS.find((entry) => entry.key === body.menuKey);
  if (!menu) return apiError(404, "MENU_NOT_FOUND", "Menu definition not found");

  return db.transaction(async (tx) => {
    const [profile] = await tx.select({ role: staffProfiles.role, deletedAt: staffProfiles.deletedAt })
      .from(staffProfiles).where(eq(staffProfiles.userId, userId)).for("update");
    if (!profile || profile.deletedAt || profile.role === "ADMIN") return userNotFound();
    if (profile.role !== body.role) return apiError(409, "STAFF_ROLE_CHANGED", "Peran pengguna telah berubah. Muat ulang pengaturan akses.");
    if (!canAssignMenu(menu, body.role)) return apiError(403, "ROLE_MENU_FORBIDDEN", "This menu is unavailable to the selected role");
    if (isMenuLocked(menu.key, body.role)) return apiError(409, "ROLE_MENU_REQUIRED", "This menu is required for the selected role");

    let enabled: boolean;
    if (body.enabled === null) {
      await tx.delete(userMenuAccess).where(and(eq(userMenuAccess.userId, userId), eq(userMenuAccess.menuKey, menu.key)));
      const [roleSetting] = await tx.select({ enabled: roleMenuAccess.enabled }).from(roleMenuAccess)
        .where(and(eq(roleMenuAccess.role, body.role), eq(roleMenuAccess.menuKey, menu.key)));
      enabled = isMenuEnabled(menu, body.role, roleSetting?.enabled);
    } else {
      await tx.insert(userMenuAccess).values({ userId, menuKey: menu.key, enabled: body.enabled }).onConflictDoUpdate({
        target: [userMenuAccess.userId, userMenuAccess.menuKey],
        set: { enabled: body.enabled, updatedAt: new Date() },
      });
      enabled = body.enabled;
    }
    await tx.insert(auditEvents).values({
      actorUserId: admin.userId,
      actorType: "STAFF",
      action: "USER_MENU_ACCESS_UPDATED",
      entityType: "STAFF_PROFILE",
      entityId: userId,
      details: { role: body.role, menuKey: menu.key, enabled: body.enabled },
    });
    return apiSuccess({ menuKey: menu.key, override: body.enabled, enabled });
  });
}
