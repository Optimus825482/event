CREATE TABLE "site_analytics_events" (
	"id" bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "site_analytics_events_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1),
	"occurred_at" timestamp with time zone DEFAULT now() NOT NULL,
	"visitor_hash" text NOT NULL,
	"session_hash" text NOT NULL,
	"kind" text NOT NULL,
	"event_id" uuid,
	"path" text NOT NULL,
	"device" text NOT NULL,
	"referrer_host" text,
	CONSTRAINT "site_analytics_events_kind_valid" CHECK ("site_analytics_events"."kind" IN ('page_view', 'event_view', 'plan_open', 'seat_select', 'checkout_start')),
	CONSTRAINT "site_analytics_events_device_valid" CHECK ("site_analytics_events"."device" IN ('mobile', 'tablet', 'desktop'))
);
--> statement-breakpoint
ALTER TABLE "visual_designs" DROP CONSTRAINT "visual_designs_kind_valid";--> statement-breakpoint
ALTER TABLE "event_media" ALTER COLUMN "event_id" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "site_analytics_events" ADD CONSTRAINT "site_analytics_events_event_id_events_id_fk" FOREIGN KEY ("event_id") REFERENCES "public"."events"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "site_analytics_events_occurred_at_idx" ON "site_analytics_events" USING btree ("occurred_at");--> statement-breakpoint
CREATE INDEX "site_analytics_events_event_kind_idx" ON "site_analytics_events" USING btree ("event_id","kind","occurred_at");--> statement-breakpoint
ALTER TABLE "visual_designs" ADD CONSTRAINT "visual_designs_kind_valid" CHECK ("visual_designs"."kind" IN ('hero','cover','poster','social','artist'));