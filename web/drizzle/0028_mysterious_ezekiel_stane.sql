-- Elle düzenlendi (drizzle/README.md Kural 2): yeni 'checkin' değerlerini aynı işlemde veri göçünde
-- kullanabilmek için türler ADD VALUE yerine baştan yaratılır; sütunlar text üzerinden çevrilir.
ALTER TABLE "department_memberships" ALTER COLUMN "department" SET DATA TYPE text USING "department"::text;--> statement-breakpoint
DROP TYPE "public"."app_department";--> statement-breakpoint
CREATE TYPE "public"."app_department" AS ENUM('entertainment', 'fnb', 'casino', 'checkin');--> statement-breakpoint
ALTER TABLE "department_memberships" ALTER COLUMN "department" SET DATA TYPE "public"."app_department" USING "department"::"public"."app_department";--> statement-breakpoint
ALTER TABLE "notifications" ALTER COLUMN "audience" DROP DEFAULT;--> statement-breakpoint
ALTER TABLE "notifications" ALTER COLUMN "audience" SET DATA TYPE text USING "audience"::text;--> statement-breakpoint
DROP TYPE "public"."notification_audience";--> statement-breakpoint
CREATE TYPE "public"."notification_audience" AS ENUM('all', 'admin', 'entertainment', 'fnb', 'casino', 'checkin');--> statement-breakpoint
ALTER TABLE "notifications" ALTER COLUMN "audience" SET DATA TYPE "public"."notification_audience" USING "audience"::"public"."notification_audience";--> statement-breakpoint
ALTER TABLE "notifications" ALTER COLUMN "audience" SET DEFAULT 'all';--> statement-breakpoint
-- Veri göçü: check_in izni açık kullanıcılar yeni departmana member olarak taşınır.
INSERT INTO "department_memberships" ("user_id", "department", "level")
SELECT DISTINCT up."user_id", 'checkin'::"public"."app_department", 'member'::"public"."department_level"
FROM "user_permissions" up
WHERE up."module" = 'check_in' AND up."can_view" = true
ON CONFLICT DO NOTHING;
