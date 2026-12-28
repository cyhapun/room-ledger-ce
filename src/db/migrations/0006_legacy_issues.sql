CREATE TABLE "legacy_issues" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"code" text NOT NULL,
	"collection" text NOT NULL,
	"legacy_id" text NOT NULL,
	"room" text,
	"period" text,
	"detail" text,
	"resolved_at" timestamp with time zone
);
--> statement-breakpoint
CREATE INDEX "legacy_issues_collection_legacy_id_index" ON "legacy_issues" USING btree ("collection","legacy_id");