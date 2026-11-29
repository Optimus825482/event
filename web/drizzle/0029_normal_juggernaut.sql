ALTER TYPE "public"."notification_type" ADD VALUE 'event_started';--> statement-breakpoint
ALTER TYPE "public"."notification_type" ADD VALUE 'event_completed';--> statement-breakpoint
ALTER TABLE "system_settings" ADD COLUMN "event_start_lead_minutes" integer DEFAULT 180 NOT NULL;--> statement-breakpoint
ALTER TABLE "system_settings" ADD COLUMN "event_complete_delay_minutes" integer DEFAULT 60 NOT NULL;