import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { auditEvents, roleMenuAccess } from "@/db/schema";
import { parseBody } from "@/lib/admin/master-data";
import { apiError, apiSuccess } from "@/lib/api-response";
import { requireAdmin } from "@/lib/auth/guards";
import { getDefaultMenuEnabled, MENU_DEFINITIONS } from "@/lib/rbac";

const patchSchema = z.strictObject({
  role: z.enum(["CASHIER", "MANAGER"]),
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
    lockedForCashier: Boolean(def.lockedForCashier),
    CASHIER: def.lockedForCashier ? true : (map.get(`CASHIER:${def.key}`) ?? getDefaultMenuEnabled(def.key, "CASHIER")),
    MANAGER: map.get(`MANAGER:${def.key}`) ?? getDefaultMenuEnabled(def.key, "MANAGER"),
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
  if (def.lockedForCashier && body.role === "CASHIER" && !body.enabled) {
    return apiError(409, "CASHIER_DEFAULT_REQUIRED", "Halaman kasir utama wajib aktif untuk Kasir");
  }

  await db.transaction(async (tx) => {
    const [existing] = await tx
      .select()
      .from(roleMenuAccess)
      .where(and(eq(roleMenuAccess.role, body.role), eq(roleMenuAccess.menuKey, body.menuKey)));

    if (existing) {
      await tx
        .update(roleMenuAccess)
        .set({ enabled: body.enabled, updatedAt: new Date() })
        .where(eq(roleMenuAccess.id, existing.id));
    } else {
      await tx.insert(roleMenuAccess).values({
        role: body.role,
        menuKey: body.menuKey,
        enabled: body.enabled,
      });
    }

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
