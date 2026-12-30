ALTER TABLE "contracts" ADD COLUMN "handover" jsonb;--> statement-breakpoint
ALTER TABLE "invoices" ADD COLUMN "previous_invoice_id" uuid;--> statement-breakpoint
ALTER TABLE "invoices" ADD COLUMN "checkout" jsonb;