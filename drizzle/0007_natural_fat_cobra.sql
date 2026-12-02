CREATE TABLE "role_menu_access" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"role" varchar(12) NOT NULL,
	"menu_key" varchar(64) NOT NULL,
	"enabled" boolean DEFAULT true NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "role_menu_access_role_check" CHECK ("role_menu_access"."role" IN ('ADMIN', 'MANAGER', 'CASHIER'))
);
--> statement-breakpoint
CREATE TABLE "staff_attendance" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"shift_date" varchar(10) NOT NULL,
	"clock_in_at" timestamp with time zone DEFAULT now() NOT NULL,
	"clock_out_at" timestamp with time zone,
	"status" varchar(16) DEFAULT 'PRESENT' NOT NULL,
	"notes" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "staff_attendance_status_check" CHECK ("staff_attendance"."status" IN ('PRESENT', 'LATE', 'ABSENT', 'LEAVE'))
);
--> statement-breakpoint
ALTER TABLE "staff_profiles" DROP CONSTRAINT "staff_profiles_role_check";--> statement-breakpoint
ALTER TABLE "staff_profiles" ADD COLUMN "email" varchar(180);--> statement-breakpoint
ALTER TABLE "staff_profiles" ADD COLUMN "phone" varchar(30);--> statement-breakpoint
ALTER TABLE "staff_profiles" ADD COLUMN "address" text;--> statement-breakpoint
ALTER TABLE "staff_profiles" ADD COLUMN "employment_status" varchar(20) DEFAULT 'ACTIVE' NOT NULL;--> statement-breakpoint
ALTER TABLE "staff_attendance" ADD CONSTRAINT "staff_attendance_user_id_staff_profiles_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."staff_profiles"("user_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "role_menu_access_role_key_uniq" ON "role_menu_access" USING btree ("role","menu_key");--> statement-breakpoint
CREATE INDEX "staff_attendance_user_date_idx" ON "staff_attendance" USING btree ("user_id","shift_date");--> statement-breakpoint
ALTER TABLE "staff_profiles" ADD CONSTRAINT "staff_profiles_role_check" CHECK ("staff_profiles"."role" IN ('ADMIN', 'MANAGER', 'CASHIER'));