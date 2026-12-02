CREATE TABLE "ticket_transfer_requests" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"source_order_id" uuid NOT NULL,
	"target_order_id" uuid NOT NULL,
	"target_event_id" uuid NOT NULL,
	"status" text DEFAULT 'pending' NOT NULL,
	"ticket_count" smallint NOT NULL,
	"source_amount" numeric(12, 2) NOT NULL,
	"target_amount" numeric(12, 2) NOT NULL,
	"currency" char(3) NOT NULL,
	"note" text,
	"requested_by" uuid,
	"decided_by" uuid,
	"decided_at" timestamp with time zone,
	"decision_note" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "ticket_transfer_target_order_uq" UNIQUE("target_order_id"),
	CONSTRAINT "ticket_transfer_status_valid" CHECK ("ticket_transfer_requests"."status" IN ('pending', 'approved', 'rejected')),
	CONSTRAINT "ticket_transfer_count_positive" CHECK ("ticket_transfer_requests"."ticket_count" > 0)
);
--> statement-breakpoint
ALTER TABLE "tickets" DROP CONSTRAINT "tickets_status_valid";--> statement-breakpoint
ALTER TABLE "ticket_transfer_requests" ADD CONSTRAINT "ticket_transfer_requests_source_order_id_orders_id_fk" FOREIGN KEY ("source_order_id") REFERENCES "public"."orders"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ticket_transfer_requests" ADD CONSTRAINT "ticket_transfer_requests_target_order_id_orders_id_fk" FOREIGN KEY ("target_order_id") REFERENCES "public"."orders"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ticket_transfer_requests" ADD CONSTRAINT "ticket_transfer_requests_target_event_id_events_id_fk" FOREIGN KEY ("target_event_id") REFERENCES "public"."events"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ticket_transfer_requests" ADD CONSTRAINT "ticket_transfer_requests_requested_by_users_id_fk" FOREIGN KEY ("requested_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ticket_transfer_requests" ADD CONSTRAINT "ticket_transfer_requests_decided_by_users_id_fk" FOREIGN KEY ("decided_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "ticket_transfer_pending_source_uq" ON "ticket_transfer_requests" USING btree ("source_order_id") WHERE status = 'pending';--> statement-breakpoint
CREATE INDEX "ticket_transfer_status_idx" ON "ticket_transfer_requests" USING btree ("status","created_at");--> statement-breakpoint
ALTER TABLE "tickets" ADD CONSTRAINT "tickets_status_valid" CHECK ("tickets"."status" IN ('held', 'issued', 'expired', 'open', 'cancelled', 'transferred'));