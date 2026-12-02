ALTER TABLE "orders" DROP CONSTRAINT "orders_status_valid";--> statement-breakpoint
ALTER TABLE "tickets" DROP CONSTRAINT "tickets_status_valid";--> statement-breakpoint
ALTER TABLE "orders" ADD CONSTRAINT "orders_status_valid" CHECK ("orders"."status" IN ('pending', 'paid', 'expired', 'cancelled'));--> statement-breakpoint
ALTER TABLE "tickets" ADD CONSTRAINT "tickets_status_valid" CHECK ("tickets"."status" IN ('held', 'issued', 'expired', 'open', 'cancelled'));