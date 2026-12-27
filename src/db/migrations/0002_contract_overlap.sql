CREATE EXTENSION IF NOT EXISTS btree_gist;--> statement-breakpoint
ALTER TABLE "contracts" ADD CONSTRAINT "contracts_no_overlap" EXCLUDE USING gist (
  "room_id" WITH =,
  daterange("start_date", "ended_on", '[]') WITH &&
) WHERE (NOT "needs_review");
