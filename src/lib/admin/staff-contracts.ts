import { z } from "zod";
import { TEAM_ROLES } from "../rbac";

export const cashierAccountSchema = z.strictObject({
  email: z.email().max(254).transform((value) => value.toLowerCase()),
  displayName: z.string().trim().min(1).max(120),
  password: z.string().min(8).max(128),
  role: z.enum(TEAM_ROLES).default("CASHIER"),
  phone: z.string().trim().max(30).optional().nullable(),
  address: z.string().trim().max(500).optional().nullable(),
  employmentStatus: z.enum(["ACTIVE", "ON_LEAVE", "INACTIVE"]).default("ACTIVE"),
});
