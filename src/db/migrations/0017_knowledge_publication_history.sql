ALTER TABLE "knowledge_documents" ADD COLUMN "last_published_revision" integer;--> statement-breakpoint
ALTER TABLE "knowledge_documents" ADD CONSTRAINT "knowledge_last_publication_fk" FOREIGN KEY ("key","last_published_revision") REFERENCES "public"."knowledge_revisions"("document_key","revision") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "knowledge_documents" ADD CONSTRAINT "knowledge_evaluation_never_published" CHECK ("knowledge_documents"."kind" <> 'evaluation' or "knowledge_documents"."last_published_revision" is null);
--> statement-breakpoint
UPDATE "knowledge_documents" SET "last_published_revision" = "active_revision" WHERE "status" = 'published';
