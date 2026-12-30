CREATE TABLE "assistant_rehearsals" (
	"id" uuid PRIMARY KEY NOT NULL,
	"owner" text NOT NULL,
	"revision" integer NOT NULL,
	"envelope" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "bounded_revision" CHECK ("assistant_rehearsals"."revision" between 1 and 40),
	CONSTRAINT "encrypted_rehearsal" CHECK ("assistant_rehearsals"."envelope" like 'v1.%' and length("assistant_rehearsals"."envelope") <= 100000)
);
--> statement-breakpoint
ALTER TABLE "assistant_rehearsals" ADD CONSTRAINT "assistant_rehearsals_owner_users_id_fk" FOREIGN KEY ("owner") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "rehearsal_owner" ON "assistant_rehearsals" USING btree ("owner","created_at");--> statement-breakpoint
CREATE INDEX "rehearsal_expiry" ON "assistant_rehearsals" USING btree ("created_at");