ALTER TABLE "event_finance_items" ADD COLUMN "basis" text DEFAULT 'fixed' NOT NULL;--> statement-breakpoint
ALTER TABLE "event_finance_items" ADD COLUMN "unit_amount" numeric(12, 2);--> statement-breakpoint
ALTER TABLE "event_finance_items" ADD COLUMN "source" text DEFAULT 'entertainment' NOT NULL;--> statement-breakpoint
ALTER TABLE "event_finance_items" ADD COLUMN "vendor" text;--> statement-breakpoint
ALTER TABLE "event_finance_items" ADD COLUMN "due_date" date;--> statement-breakpoint
ALTER TABLE "event_finance_items" ADD COLUMN "paid_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "event_finance_items" ADD CONSTRAINT "event_finance_items_basis_valid" CHECK ("event_finance_items"."basis" IN ('fixed', 'per_guest'));--> statement-breakpoint
ALTER TABLE "event_finance_items" ADD CONSTRAINT "event_finance_items_source_valid" CHECK ("event_finance_items"."source" IN ('entertainment', 'fnb'));--> statement-breakpoint
ALTER TABLE "event_finance_items" ADD CONSTRAINT "event_finance_items_unit_amount_valid" CHECK (("event_finance_items"."basis" = 'fixed' AND "event_finance_items"."unit_amount" IS NULL) OR ("event_finance_items"."basis" = 'per_guest' AND "event_finance_items"."unit_amount" IS NOT NULL AND "event_finance_items"."unit_amount" >= 0));