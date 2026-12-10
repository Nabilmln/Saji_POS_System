import { and, asc, eq, ilike, inArray, isNull, or } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { roleMenuAccess, staffProfiles, userMenuAccess } from "@/db/schema";
import { userMenuSettings, type MenuAccessPerson } from "@/lib/admin/user-menu-access";
import { apiPage, apiValidationError } from "@/lib/api-response";
import { requireAdmin } from "@/lib/auth/guards";
import { LIST_PAGE_SIZE } from "@/lib/pagination";
import type { StaffRole } from "@/lib/rbac";

const querySchema = z.strictObject({
  page: z.coerce.number().int().min(1).max(100_000).default(1),
  pageSize: z.coerce.number().int().min(1).max(LIST_PAGE_SIZE).default(LIST_PAGE_SIZE),
  search: z.string().trim().max(254).default(""),
  role: z.enum(["ADMIN", "MANAGER", "CASHIER", "STAFF"]).optional(),
});

export async function GET(request: Request) {
  const admin = await requireAdmin(request);
  if (admin instanceof Response) return admin;

  const parsed = querySchema.safeParse(Object.fromEntries(new URL(request.url).searchParams));
  if (!parsed.success) return apiValidationError(parsed.error);
  const { page, pageSize, search, role } = parsed.data;
  const pattern = `%${search.replace(/[\\%_]/g, "\\$&")}%`;
  const people = await db.select({
    userId: staffProfiles.userId,
    displayName: staffProfiles.displayName,
    email: staffProfiles.email,
    phone: staffProfiles.phone,
    role: staffProfiles.role,
    isActive: staffProfiles.isActive,
  }).from(staffProfiles).where(and(
    isNull(staffProfiles.deletedAt),
    role ? eq(staffProfiles.role, role) : undefined,
    search ? or(
      ilike(staffProfiles.displayName, pattern), ilike(staffProfiles.email, pattern), ilike(staffProfiles.phone, pattern),
    ) : undefined,
  ))
    .orderBy(asc(staffProfiles.displayName), asc(staffProfiles.userId))
    .limit(pageSize + 1).offset((page - 1) * pageSize);

  if (!people.length) return apiPage([], page, pageSize);
  const [roleSettings, userSettings] = await Promise.all([
    db.select().from(roleMenuAccess),
    db.select().from(userMenuAccess).where(inArray(userMenuAccess.userId, people.map((person) => person.userId))),
  ]);
  const byRole = new Map<string, Map<string, boolean>>();
  const byUser = new Map<string, Map<string, boolean>>();
  for (const { role, menuKey, enabled } of roleSettings) {
    if (!byRole.has(role)) byRole.set(role, new Map());
    byRole.get(role)!.set(menuKey, enabled);
  }
  for (const { userId, menuKey, enabled } of userSettings) {
    if (!byUser.has(userId)) byUser.set(userId, new Map());
    byUser.get(userId)!.set(menuKey, enabled);
  }
  return apiPage(people.map((person): MenuAccessPerson => {
    const role = person.role as StaffRole;
    return { ...person, role, menus: role === "ADMIN" ? [] :
      userMenuSettings(role, byRole.get(role), byUser.get(person.userId)).menus };
  }), page, pageSize);
}
