import { eq, and } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { auditEvents, roleMenuAccess } from "@/db/schema";
import { parseBody } from "@/lib/admin/master-data";
import { apiSuccess } from "@/lib/api-response";
import { requireAdmin } from "@/lib/auth/guards";

export const MENU_DEFINITIONS = [
  { key: "/pos", label: "Meja & Pesanan", defaultRoles: ["CASHIER", "ADMIN"] },
  { key: "/pos/reservations", label: "Reservasi", defaultRoles: ["CASHIER", "ADMIN"] },
  { key: "/pos/transactions", label: "Riwayat Transaksi", defaultRoles: ["CASHIER", "ADMIN"] },
  { key: "/admin/reports", label: "Dashboard", defaultRoles: ["ADMIN"] },
  { key: "/admin/settings", label: "Diskon & Pajak", defaultRoles: ["ADMIN"] },
  { key: "/admin/menus", label: "Menu & Kategori", defaultRoles: ["ADMIN"] },
  { key: "/admin/tables", label: "Meja & QR", defaultRoles: ["ADMIN"] },
  { key: "/admin/staff", label: "Manajemen Pengguna", defaultRoles: ["ADMIN"] },
];

const patchSchema = z.strictObject({
  role: z.enum(["ADMIN", "CASHIER"]),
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
    CASHIER: map.get(`CASHIER:${def.key}`) ?? def.defaultRoles.includes("CASHIER"),
    ADMIN: map.get(`ADMIN:${def.key}`) ?? def.defaultRoles.includes("ADMIN"),
  }));

  return apiSuccess(items);
}

export async function PATCH(request: Request) {
  const admin = await requireAdmin(request);
  if (admin instanceof Response) return admin;
  const body = await parseBody(request, patchSchema);
  if (body instanceof Response) return body;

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
