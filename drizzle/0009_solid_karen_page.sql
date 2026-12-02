CREATE TABLE "user_menu_access" (
	"user_id" uuid NOT NULL,
	"menu_key" varchar(64) NOT NULL,
	"enabled" boolean NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "user_menu_access_user_id_menu_key_pk" PRIMARY KEY("user_id","menu_key")
);
--> statement-breakpoint
ALTER TABLE "user_menu_access" ADD CONSTRAINT "user_menu_access_user_id_staff_profiles_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."staff_profiles"("user_id") ON DELETE cascade ON UPDATE no action;