import { randomBytes } from "node:crypto";
import { and, asc, eq, ilike, isNull, or } from "drizzle-orm";
import { z } from "zod";
import { LIST_PAGE_SIZE } from "@/lib/pagination";
import { db } from "@/db";
import { auditEvents, staffProfiles } from "@/db/schema";
import { parseBody } from "@/lib/admin/master-data";
import { apiPage, apiError, apiSuccess, apiValidationError } from "@/lib/api-response";
import { requireAdmin } from "@/lib/auth/guards";
import { auth } from "@/lib/auth/server";
import { cashierAccountSchema } from "@/lib/admin/staff-contracts";

const querySchema = z.strictObject({
  page: z.coerce.number().int().min(1).max(100_000).default(1),
  pageSize: z.coerce.number().int().min(1).max(LIST_PAGE_SIZE).default(LIST_PAGE_SIZE),
  search: z.string().trim().max(120).optional(),
  role: z.enum(["ADMIN", "MANAGER", "CASHIER", "STAFF"]).optional(),
  status: z.enum(["ACTIVE", "REVOKED"]).optional(),
});

function staffData(profile: typeof staffProfiles.$inferSelect, email: string | null) {
  return {
    userId: profile.userId,
    displayName: profile.displayName,
    role: profile.role,
    isActive: profile.isActive,
    createdAt: profile.createdAt,
    email: email ?? profile.email ?? null,
    phone: profile.phone ?? null,
    address: profile.address ?? null,
    employmentStatus: profile.employmentStatus,
  };
}

export async function GET(request: Request) {
  const admin = await requireAdmin(request);
  if (admin instanceof Response) return admin;
  const parsed = querySchema.safeParse(Object.fromEntries(new URL(request.url).searchParams));
  if (!parsed.success) return apiValidationError(parsed.error);
  const { page, pageSize, search, role, status } = parsed.data;
  const conditions = [isNull(staffProfiles.deletedAt)];
  if (role) conditions.push(eq(staffProfiles.role, role));
  if (status) conditions.push(eq(staffProfiles.isActive, status === "ACTIVE"));
  if (search) {
    const escaped = search.replace(/[%_\\]/g, "\\$&");
    const pattern = `%${escaped}%`;
    const searchClause = or(
      ilike(staffProfiles.displayName, pattern),
      ilike(staffProfiles.email, pattern),
      ilike(staffProfiles.phone, pattern),
    );
    if (searchClause) conditions.push(searchClause);
  }
  const rows = await db.select().from(staffProfiles)
    .where(and(...conditions))
    .orderBy(asc(staffProfiles.createdAt), asc(staffProfiles.userId))
    .limit(pageSize + 1).offset((page - 1) * pageSize);
  if (!rows.length) return apiPage([], page, pageSize);
  let emails = new Map<string, string>();
  try {
    const users = await auth.admin.listUsers({ query: {
      filterField: "id", filterOperator: "in", filterValue: rows.map((row) => row.userId), limit: pageSize + 1,
    } });
    if (!users.error && users.data) {
      emails = new Map(users.data.users.map((user) => [user.id, user.email]));
    }
  } catch {
    // Fall back to email stored in staff_profiles when Neon Auth listUsers is unavailable.
  }
  return apiPage(rows.map((row) => staffData(row, emails.get(row.userId) ?? null)), page, pageSize);
}

export async function POST(request: Request) {
  const admin = await requireAdmin(request);
  if (admin instanceof Response) return admin;
  const body = await parseBody(request, cashierAccountSchema);
  if (body instanceof Response) return body;
  let created;
  try {
    created = await auth.admin.createUser({
      email: body.email, name: body.displayName,
      password: body.password ?? randomBytes(24).toString("hex"), role: "user",
    });
  } catch {
    return apiError(503, "AUTH_USER_CREATE_FAILED", "Akun tim tidak dapat dibuat.");
  }
  if (created.error || !created.data?.user?.id) {
    return apiError(created.error?.status === 422 ? 409 : 503,
      "AUTH_USER_CREATE_FAILED", "Akun tim tidak dapat dibuat.");
  }
  const userId = created.data.user.id;
  try {
    const profile = await db.transaction(async (tx) => {
      const [saved] = await tx.insert(staffProfiles).values({
        userId,
        displayName: body.displayName,
        email: body.email,
        phone: body.phone ?? null,
        address: body.address ?? null,
        role: body.role,
        employmentStatus: body.employmentStatus,
        isActive: body.isActive,
      }).returning();
      await tx.insert(auditEvents).values({
        actorUserId: admin.userId, actorType: "STAFF", action: "STAFF_CREATED",
        entityType: "STAFF_PROFILE", entityId: userId,
        details: { role: body.role },
      });
      return saved;
    });
    return apiSuccess(staffData(profile, body.email), 201);
  } catch {
    try {
      const removed = await auth.admin.removeUser({ userId });
      if (removed.error) throw new Error("Auth cleanup failed");
    } catch {
      return apiError(503, "AUTH_CLEANUP_FAILED",
        "Cashier setup failed; the unused Auth account needs administrator cleanup");
    }
    return apiError(503, "STAFF_SETUP_FAILED", "Penyiapan akun gagal. Periksa layanan autentikasi dan coba lagi.");
  }
}
