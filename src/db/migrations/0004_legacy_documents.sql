CREATE TABLE "legacy_documents" (
	"collection" text NOT NULL,
	"legacy_id" text NOT NULL,
	"encrypted_content" text NOT NULL,
	"imported_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "legacy_documents_collection_legacy_id_pk" PRIMARY KEY("collection","legacy_id")
);
