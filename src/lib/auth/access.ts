import { apiError } from "../api-response";
import type { StaffRole } from "../rbac";

export type { StaffRole } from "../rbac";

export type StaffIdentity = {
  userId: string;
  displayName: string;
  role: StaffRole;
  isActive: boolean;
};

export function authorizeStaff(
  sessionUserId: string | undefined,
  profile: StaffIdentity | undefined,
  requiredRole: StaffRole | null = "CASHIER",
): StaffIdentity | Response {
  if (!sessionUserId) return apiError(401, "UNAUTHORIZED", "Sign in required");
  if (!profile || profile.userId !== sessionUserId || !profile.isActive) {
    return apiError(403, "STAFF_ACCESS_DENIED", "Active staff account required");
  }
  if (requiredRole === "ADMIN" && profile.role !== "ADMIN") {
    return apiError(403, "FORBIDDEN", "Owner access required");
  }
  if (requiredRole === "CASHIER" && !["ADMIN", "CASHIER", "MANAGER"].includes(profile.role)) {
    return apiError(403, "FORBIDDEN", "Cashier access required");
  }
  if (requiredRole === "MANAGER" && profile.role !== "MANAGER" && profile.role !== "ADMIN") {
    return apiError(403, "FORBIDDEN", "Manager access required");
  }
  if (requiredRole === "STAFF" && profile.role !== "STAFF" && profile.role !== "ADMIN") {
    return apiError(403, "FORBIDDEN", "Staff access required");
  }
  return profile;
}

export function hasValidMutationOrigin(request: Request): boolean {
  if (["GET", "HEAD", "OPTIONS"].includes(request.method)) return true;
  const origin = request.headers.get("origin");
  const site = request.headers.get("sec-fetch-site");
  return Boolean(origin && origin === new URL(request.url).origin && (!site || site === "same-origin"));
}
