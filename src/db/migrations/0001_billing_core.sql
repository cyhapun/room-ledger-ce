CREATE TYPE "public"."audit_source" AS ENUM('ui', 'assistant', 'import', 'cli');--> statement-breakpoint
CREATE TYPE "public"."billing_kind" AS ENUM('monthly', 'settlement');--> statement-breakpoint
CREATE TYPE "public"."line_kind" AS ENUM('rent', 'electricity', 'water', 'other', 'debt', 'refund', 'deposit', 'adjustment');--> statement-breakpoint
CREATE TYPE "public"."payment_method" AS ENUM('cash', 'transfer', 'other', 'settlement');--> statement-breakpoint
CREATE TABLE "audit_log" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"at" timestamp with time zone DEFAULT now() NOT NULL,
	"actor_id" text,
	"source" "audit_source" NOT NULL,
	"action" text NOT NULL,
	"entity_id" uuid NOT NULL,
	"details" jsonb NOT NULL
);
--> statement-breakpoint
CREATE TABLE "contract_tenants" (
	"contract_id" uuid NOT NULL,
	"tenant_id" uuid NOT NULL,
	"is_primary" boolean DEFAULT false NOT NULL,
	CONSTRAINT "contract_tenants_contract_id_tenant_id_pk" PRIMARY KEY("contract_id","tenant_id")
);
--> statement-breakpoint
CREATE TABLE "contracts" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"room_id" uuid NOT NULL,
	"rent" integer NOT NULL,
	"deposit" integer DEFAULT 0 NOT NULL,
	"start_date" date NOT NULL,
	"planned_end_date" date,
	"ended_on" date,
	"start_meter_index" integer NOT NULL,
	"needs_review" boolean DEFAULT false NOT NULL,
	"legacy_id" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "contracts_legacyId_unique" UNIQUE("legacy_id"),
	CONSTRAINT "contracts_amounts_check" CHECK ("contracts"."rent" >= 0 AND "contracts"."deposit" >= 0 AND "contracts"."start_meter_index" >= 0),
	CONSTRAINT "contracts_dates_check" CHECK ("contracts"."ended_on" >= "contracts"."start_date")
);
--> statement-breakpoint
CREATE TABLE "invoice_lines" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"invoice_id" uuid NOT NULL,
	"position" integer NOT NULL,
	"kind" "line_kind" NOT NULL,
	"description" text NOT NULL,
	"quantity" integer NOT NULL,
	"unit_price" integer NOT NULL,
	"amount" integer NOT NULL,
	CONSTRAINT "invoice_lines_invoice_position_unique" UNIQUE("invoice_id","position"),
	CONSTRAINT "invoice_lines_amount_check" CHECK ("invoice_lines"."amount" = "invoice_lines"."quantity" * "invoice_lines"."unit_price")
);
--> statement-breakpoint
CREATE TABLE "invoices" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"contract_id" uuid NOT NULL,
	"period" text NOT NULL,
	"kind" "billing_kind" NOT NULL,
	"reading_id" uuid,
	"issued_at" timestamp with time zone DEFAULT now() NOT NULL,
	"voided_at" timestamp with time zone,
	"void_reason" text,
	"note" text,
	"needs_review" boolean DEFAULT false NOT NULL,
	"legacy_id" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "invoices_legacyId_unique" UNIQUE("legacy_id"),
	CONSTRAINT "invoices_period_check" CHECK ("invoices"."period" ~ '^[0-9]{4}-(0[1-9]|1[0-2])$'),
	CONSTRAINT "invoices_void_reason_check" CHECK (("invoices"."voided_at" IS NULL) = ("invoices"."void_reason" IS NULL))
);
--> statement-breakpoint
CREATE TABLE "meter_readings" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"room_id" uuid NOT NULL,
	"contract_id" uuid,
	"period" text NOT NULL,
	"kind" "billing_kind" DEFAULT 'monthly' NOT NULL,
	"previous_index" integer NOT NULL,
	"current_index" integer NOT NULL,
	"replaced_meter_usage" integer DEFAULT 0 NOT NULL,
	"unit_price" integer NOT NULL,
	"voided_at" timestamp with time zone,
	"needs_review" boolean DEFAULT false NOT NULL,
	"legacy_id" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "meter_readings_legacyId_unique" UNIQUE("legacy_id"),
	CONSTRAINT "meter_readings_period_check" CHECK ("meter_readings"."period" ~ '^[0-9]{4}-(0[1-9]|1[0-2])$'),
	CONSTRAINT "meter_readings_index_check" CHECK ("meter_readings"."needs_review" OR ("meter_readings"."previous_index" >= 0 AND "meter_readings"."current_index" >= "meter_readings"."previous_index" AND "meter_readings"."replaced_meter_usage" >= 0 AND "meter_readings"."unit_price" >= 0))
);
--> statement-breakpoint
CREATE TABLE "payments" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"invoice_id" uuid NOT NULL,
	"amount" integer NOT NULL,
	"method" "payment_method" NOT NULL,
	"paid_at" timestamp with time zone NOT NULL,
	"note" text,
	"reverses_payment_id" uuid,
	"settlement_invoice_id" uuid,
	"idempotency_key" uuid,
	"legacy_id" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "payments_reversesPaymentId_unique" UNIQUE("reverses_payment_id"),
	CONSTRAINT "payments_idempotencyKey_unique" UNIQUE("idempotency_key"),
	CONSTRAINT "payments_legacyId_unique" UNIQUE("legacy_id"),
	CONSTRAINT "payments_amount_check" CHECK ("payments"."amount" <> 0),
	CONSTRAINT "payments_settlement_check" CHECK (("payments"."method" = 'settlement') = ("payments"."settlement_invoice_id" IS NOT NULL))
);
--> statement-breakpoint
CREATE TABLE "rooms" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"number" text NOT NULL,
	"list_price" integer NOT NULL,
	"archived_at" timestamp with time zone,
	"legacy_id" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "rooms_number_unique" UNIQUE("number"),
	CONSTRAINT "rooms_legacyId_unique" UNIQUE("legacy_id"),
	CONSTRAINT "rooms_list_price_check" CHECK ("rooms"."list_price" >= 0)
);
--> statement-breakpoint
CREATE TABLE "tariffs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"room_id" uuid,
	"electricity_price" integer NOT NULL,
	"water_fee" integer NOT NULL,
	"effective_from" date NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "tariffs_room_effective_from_unique" UNIQUE NULLS NOT DISTINCT("room_id","effective_from"),
	CONSTRAINT "tariffs_prices_check" CHECK ("tariffs"."electricity_price" >= 0 AND "tariffs"."water_fee" >= 0)
);
--> statement-breakpoint
CREATE TABLE "tenants" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"full_name" text NOT NULL,
	"national_id_encrypted" text,
	"national_id_digest" text,
	"phone_encrypted" text,
	"gender" text,
	"birth_year" integer,
	"needs_review" boolean DEFAULT false NOT NULL,
	"archived_at" timestamp with time zone,
	"legacy_id" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "tenants_legacyId_unique" UNIQUE("legacy_id")
);
--> statement-breakpoint
ALTER TABLE "audit_log" ADD CONSTRAINT "audit_log_actor_id_users_id_fk" FOREIGN KEY ("actor_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "contract_tenants" ADD CONSTRAINT "contract_tenants_contract_id_contracts_id_fk" FOREIGN KEY ("contract_id") REFERENCES "public"."contracts"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "contract_tenants" ADD CONSTRAINT "contract_tenants_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "contracts" ADD CONSTRAINT "contracts_room_id_rooms_id_fk" FOREIGN KEY ("room_id") REFERENCES "public"."rooms"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "invoice_lines" ADD CONSTRAINT "invoice_lines_invoice_id_invoices_id_fk" FOREIGN KEY ("invoice_id") REFERENCES "public"."invoices"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "invoices" ADD CONSTRAINT "invoices_contract_id_contracts_id_fk" FOREIGN KEY ("contract_id") REFERENCES "public"."contracts"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "invoices" ADD CONSTRAINT "invoices_reading_id_meter_readings_id_fk" FOREIGN KEY ("reading_id") REFERENCES "public"."meter_readings"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "meter_readings" ADD CONSTRAINT "meter_readings_room_id_rooms_id_fk" FOREIGN KEY ("room_id") REFERENCES "public"."rooms"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "meter_readings" ADD CONSTRAINT "meter_readings_contract_id_contracts_id_fk" FOREIGN KEY ("contract_id") REFERENCES "public"."contracts"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "payments" ADD CONSTRAINT "payments_invoice_id_invoices_id_fk" FOREIGN KEY ("invoice_id") REFERENCES "public"."invoices"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "payments" ADD CONSTRAINT "payments_reverses_payment_id_payments_id_fk" FOREIGN KEY ("reverses_payment_id") REFERENCES "public"."payments"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "payments" ADD CONSTRAINT "payments_settlement_invoice_id_invoices_id_fk" FOREIGN KEY ("settlement_invoice_id") REFERENCES "public"."invoices"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tariffs" ADD CONSTRAINT "tariffs_room_id_rooms_id_fk" FOREIGN KEY ("room_id") REFERENCES "public"."rooms"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "audit_log_entity_id_index" ON "audit_log" USING btree ("entity_id");--> statement-breakpoint
CREATE UNIQUE INDEX "contract_tenants_primary_unique" ON "contract_tenants" USING btree ("contract_id") WHERE "contract_tenants"."is_primary";--> statement-breakpoint
CREATE INDEX "contract_tenants_tenant_id_index" ON "contract_tenants" USING btree ("tenant_id");--> statement-breakpoint
CREATE INDEX "contracts_room_id_index" ON "contracts" USING btree ("room_id");--> statement-breakpoint
CREATE UNIQUE INDEX "invoices_contract_period_kind_unique" ON "invoices" USING btree ("contract_id","period","kind") WHERE "invoices"."voided_at" IS NULL AND NOT "invoices"."needs_review";--> statement-breakpoint
CREATE UNIQUE INDEX "meter_readings_contract_period_kind_unique" ON "meter_readings" USING btree ("contract_id","period","kind") WHERE "meter_readings"."voided_at" IS NULL AND NOT "meter_readings"."needs_review";--> statement-breakpoint
CREATE INDEX "meter_readings_room_id_period_index" ON "meter_readings" USING btree ("room_id","period");--> statement-breakpoint
CREATE INDEX "payments_invoice_id_index" ON "payments" USING btree ("invoice_id");--> statement-breakpoint
CREATE UNIQUE INDEX "tenants_national_id_digest_unique" ON "tenants" USING btree ("national_id_digest") WHERE NOT "tenants"."needs_review";