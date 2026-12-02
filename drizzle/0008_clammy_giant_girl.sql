ALTER TABLE "role_menu_access" DROP CONSTRAINT "role_menu_access_role_check";--> statement-breakpoint
ALTER TABLE "staff_profiles" DROP CONSTRAINT "staff_profiles_role_check";--> statement-breakpoint
ALTER TABLE "staff_profiles" ALTER COLUMN "email" SET DATA TYPE varchar(254);--> statement-breakpoint
ALTER TABLE "staff_attendance" ALTER COLUMN "clock_in_at" DROP DEFAULT;--> statement-breakpoint
ALTER TABLE "staff_attendance" ALTER COLUMN "clock_in_at" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "role_menu_access" ADD CONSTRAINT "role_menu_access_role_check" CHECK ("role_menu_access"."role" IN ('ADMIN', 'MANAGER', 'CASHIER', 'STAFF'));--> statement-breakpoint
ALTER TABLE "staff_profiles" ADD CONSTRAINT "staff_profiles_role_check" CHECK ("staff_profiles"."role" IN ('ADMIN', 'MANAGER', 'CASHIER', 'STAFF'));
