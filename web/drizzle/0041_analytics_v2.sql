CREATE TABLE "site_analytics_visitors" (
	"visitor_hash" text PRIMARY KEY NOT NULL,
	"first_seen_at" timestamp with time zone DEFAULT now() NOT NULL,
	"last_seen_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "site_analytics_events" DROP CONSTRAINT "site_analytics_events_kind_valid";--> statement-breakpoint
ALTER TABLE "site_analytics_events" ADD COLUMN "client_event_id" text;--> statement-breakpoint
ALTER TABLE "site_analytics_events" ADD COLUMN "pageview_id" text;--> statement-breakpoint
ALTER TABLE "site_analytics_events" ADD COLUMN "table_id" uuid;--> statement-breakpoint
ALTER TABLE "site_analytics_events" ADD COLUMN "table_label" text;--> statement-breakpoint
ALTER TABLE "site_analytics_events" ADD COLUMN "zone" text;--> statement-breakpoint
ALTER TABLE "site_analytics_events" ADD COLUMN "rel_x" smallint;--> statement-breakpoint
ALTER TABLE "site_analytics_events" ADD COLUMN "rel_y" smallint;--> statement-breakpoint
ALTER TABLE "site_analytics_events" ADD COLUMN "flag" text;--> statement-breakpoint
ALTER TABLE "site_analytics_events" ADD COLUMN "engaged_ms" integer;--> statement-breakpoint
ALTER TABLE "site_analytics_events" ADD COLUMN "scroll_pct" smallint;--> statement-breakpoint
ALTER TABLE "site_analytics_events" ADD COLUMN "interacted" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "site_analytics_events" ADD COLUMN "bot_score" smallint DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "site_analytics_events" ADD COLUMN "bot_reasons" text[] DEFAULT '{}'::text[] NOT NULL;--> statement-breakpoint
CREATE INDEX "site_analytics_visitors_last_seen_idx" ON "site_analytics_visitors" USING btree ("last_seen_at");--> statement-breakpoint
CREATE UNIQUE INDEX "site_analytics_events_client_event_id_uq" ON "site_analytics_events" USING btree ("client_event_id") WHERE "site_analytics_events"."client_event_id" IS NOT NULL;--> statement-breakpoint
CREATE INDEX "site_analytics_events_visitor_occurred_idx" ON "site_analytics_events" USING btree ("visitor_hash","occurred_at");--> statement-breakpoint
CREATE INDEX "site_analytics_events_session_occurred_idx" ON "site_analytics_events" USING btree ("session_hash","occurred_at");--> statement-breakpoint
CREATE INDEX "site_analytics_events_path_occurred_idx" ON "site_analytics_events" USING btree ("path","occurred_at");--> statement-breakpoint
CREATE INDEX "site_analytics_events_event_table_idx" ON "site_analytics_events" USING btree ("event_id","table_id") WHERE "site_analytics_events"."table_id" IS NOT NULL;--> statement-breakpoint
CREATE INDEX "site_analytics_events_pageview_idx" ON "site_analytics_events" USING btree ("pageview_id") WHERE "site_analytics_events"."pageview_id" IS NOT NULL;--> statement-breakpoint
ALTER TABLE "site_analytics_events" ADD CONSTRAINT "site_analytics_events_flag_valid" CHECK ("site_analytics_events"."flag" IN ('dead', 'rage'));--> statement-breakpoint
ALTER TABLE "site_analytics_events" ADD CONSTRAINT "site_analytics_events_rel_x_range" CHECK ("site_analytics_events"."rel_x" BETWEEN 0 AND 1000);--> statement-breakpoint
ALTER TABLE "site_analytics_events" ADD CONSTRAINT "site_analytics_events_rel_y_range" CHECK ("site_analytics_events"."rel_y" BETWEEN 0 AND 1000);--> statement-breakpoint
ALTER TABLE "site_analytics_events" ADD CONSTRAINT "site_analytics_events_scroll_pct_range" CHECK ("site_analytics_events"."scroll_pct" BETWEEN 0 AND 100);--> statement-breakpoint
ALTER TABLE "site_analytics_events" ADD CONSTRAINT "site_analytics_events_bot_score_range" CHECK ("site_analytics_events"."bot_score" BETWEEN 0 AND 100);--> statement-breakpoint
ALTER TABLE "site_analytics_events" ADD CONSTRAINT "site_analytics_events_kind_valid" CHECK ("site_analytics_events"."kind" IN ('page_view', 'event_view', 'plan_open', 'seat_select', 'checkout_start', 'zone_click', 'table_view', 'table_select', 'table_deselect', 'purchase'));