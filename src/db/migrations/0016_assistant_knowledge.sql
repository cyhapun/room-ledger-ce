CREATE TABLE "knowledge_documents" (
	"key" text PRIMARY KEY NOT NULL,
	"kind" text NOT NULL,
	"status" text DEFAULT 'draft' NOT NULL,
	"active_revision" integer,
	"edit_version" integer DEFAULT 1 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "knowledge_key_format" CHECK ("knowledge_documents"."key" ~ '^[a-z][a-z0-9_-]{0,79}$'),
	CONSTRAINT "knowledge_kind" CHECK ("knowledge_documents"."kind" in ('guide', 'rule', 'evaluation')),
	CONSTRAINT "knowledge_status" CHECK ("knowledge_documents"."status" in ('draft', 'published', 'disabled', 'archived')),
	CONSTRAINT "knowledge_edit_version" CHECK ("knowledge_documents"."edit_version" > 0),
	CONSTRAINT "knowledge_publication" CHECK (("knowledge_documents"."status" = 'published') = ("knowledge_documents"."active_revision" is not null)
          and ("knowledge_documents"."kind" <> 'evaluation' or "knowledge_documents"."active_revision" is null))
);
--> statement-breakpoint
CREATE TABLE "knowledge_revisions" (
	"document_key" text NOT NULL,
	"revision" integer NOT NULL,
	"source_version" text NOT NULL,
	"digest" text NOT NULL,
	"envelope" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "knowledge_revisions_document_key_revision_pk" PRIMARY KEY("document_key","revision"),
	CONSTRAINT "knowledge_revision_source" UNIQUE("document_key","source_version"),
	CONSTRAINT "knowledge_revision_number" CHECK ("knowledge_revisions"."revision" > 0),
	CONSTRAINT "knowledge_revision_digest" CHECK ("knowledge_revisions"."digest" ~ '^[a-f0-9]{64}$'),
	CONSTRAINT "knowledge_revision_envelope" CHECK ("knowledge_revisions"."envelope" ~ '^v1[.][A-Za-z0-9_-]+$' and length("knowledge_revisions"."envelope") <= 250000)
);
--> statement-breakpoint
ALTER TABLE "knowledge_documents" ADD CONSTRAINT "knowledge_active_revision_fk" FOREIGN KEY ("key","active_revision") REFERENCES "public"."knowledge_revisions"("document_key","revision") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "knowledge_revisions" ADD CONSTRAINT "knowledge_revision_document_fk" FOREIGN KEY ("document_key") REFERENCES "public"."knowledge_documents"("key") ON DELETE no action ON UPDATE no action;