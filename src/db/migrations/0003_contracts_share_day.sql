-- A tenant may move in on the day the previous one leaves.
ALTER TABLE "contracts" DROP CONSTRAINT "contracts_no_overlap";--> statement-breakpoint
ALTER TABLE "contracts" ADD CONSTRAINT "contracts_no_overlap" EXCLUDE USING gist (
  "room_id" WITH =,
  daterange("start_date", "ended_on", '[)') WITH &&
) WHERE (NOT "needs_review");
