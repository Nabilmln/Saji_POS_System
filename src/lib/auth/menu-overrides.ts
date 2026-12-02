import "server-only";
import { eq, sql } from "drizzle-orm";
import { db } from "@/db";
import { roleMenuAccess, userMenuAccess } from "@/db/schema";
import type { ToggleableRole } from "@/lib/rbac";

export async function readMenuOverrides(userId: string, role: ToggleableRole) {
  const rows = await db.select({
    menuKey: roleMenuAccess.menuKey,
    enabled: roleMenuAccess.enabled,
    individual: sql<boolean>`false`,
  }).from(roleMenuAccess).where(eq(roleMenuAccess.role, role)).unionAll(
    db.select({
      menuKey: userMenuAccess.menuKey,
      enabled: userMenuAccess.enabled,
      individual: sql<boolean>`true`,
    }).from(userMenuAccess).where(eq(userMenuAccess.userId, userId)),
  );

  const byRole = new Map<string, boolean>();
  const byUser = new Map<string, boolean>();
  for (const row of rows) {
    (row.individual ? byUser : byRole).set(row.menuKey, row.enabled);
  }
  return { byRole, byUser };
}
