import { z } from "zod";
import { db } from "@/db";
import { auditEvents, roleMenuAccess } from "@/db/schema";
import { parseBody } from "@/lib/admin/master-data";
import { apiError, apiSuccess } from "@/lib/api-response";
import { requireAdmin } from "@/lib/auth/guards";
import { canAssignMenu, isMenuEnabled, isMenuLocked, MENU_DEFINITIONS, TEAM_ROLES } from "@/lib/rbac";

const patchSchema = z.strictObject({
  role: z.enum(TEAM_ROLES),
  menuKey: z.string().min(1).max(64),
  enabled: z.boolean(),
});

export async function GET(request: Request) {
  const admin = await requireAdmin(request);
  if (admin instanceof Response) return admin;

  const saved = await db.select().from(roleMenuAccess);
  const map = new Map(saved.map((row) => [`${row.role}:${row.menuKey}`, row.enabled]));

  const items = MENU_DEFINITIONS.map((def) => ({
    menuKey: def.key,
    label: def.label,
    panel: def.panel,
    access: Object.fromEntries(TEAM_ROLES.map((role) => [
      role, canAssignMenu(def, role) ? isMenuEnabled(def, role, map.get(`${role}:${def.key}`)) : null,
    ])),
  }));

  return apiSuccess(items);
}

export async function PATCH(request: Request) {
  const admin = await requireAdmin(request);
  if (admin instanceof Response) return admin;
  const body = await parseBody(request, patchSchema);
  if (body instanceof Response) return body;

  const def = MENU_DEFINITIONS.find((item) => item.key === body.menuKey);
  if (!def) return apiError(404, "MENU_NOT_FOUND", "Menu definition not found");
  if (!canAssignMenu(def, body.role)) {
    return apiError(403, "ROLE_MENU_FORBIDDEN", "This menu is unavailable to the selected role");
  }
  if (isMenuLocked(def.key, body.role) && !body.enabled) {
    return apiError(409, "ROLE_MENU_REQUIRED", "This menu is required for the selected role");
  }

  await db.transaction(async (tx) => {
    await tx.insert(roleMenuAccess).values(body).onConflictDoUpdate({
      target: [roleMenuAccess.role, roleMenuAccess.menuKey],
      set: { enabled: body.enabled, updatedAt: new Date() },
    });

    await tx.insert(auditEvents).values({
      actorUserId: admin.userId,
      actorType: "STAFF",
      action: "MENU_ACCESS_UPDATED",
      entityType: "ROLE_MENU_ACCESS",
      details: { role: body.role, menuKey: body.menuKey, enabled: body.enabled },
    });
  });

  return apiSuccess(body);
}
