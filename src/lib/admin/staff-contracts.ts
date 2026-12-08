import { z } from "zod";
import { TEAM_ROLES } from "../rbac";

export const staffPasswordSchema = z.string().min(8).max(128);

export const cashierAccountSchema = z.strictObject({
  email: z.email().max(254).transform((value) => value.toLowerCase()),
  displayName: z.string().trim().min(1).max(120),
  password: staffPasswordSchema.optional(),
  role: z.enum(TEAM_ROLES).default("CASHIER"),
  phone: z.string().trim().max(30).optional().nullable(),
  address: z.string().trim().max(500).optional().nullable(),
  employmentStatus: z.enum(["ACTIVE", "ON_LEAVE", "INACTIVE"]).default("ACTIVE"),
  isActive: z.boolean().default(true),
}).refine((value) => !value.isActive || Boolean(value.password), {
  message: "Password is required when system access is enabled",
  path: ["password"],
});
