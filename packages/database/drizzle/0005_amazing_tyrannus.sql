CREATE EXTENSION IF NOT EXISTS vector;--> statement-breakpoint
CREATE TABLE "semantic_documents" (
	"id" text PRIMARY KEY NOT NULL,
	"type" text NOT NULL,
	"record_id" uuid NOT NULL,
	"slug" text NOT NULL,
	"title" text NOT NULL,
	"subtitle" text NOT NULL,
	"summary" text NOT NULL,
	"href" text NOT NULL,
	"embedding" vector(1536) NOT NULL,
	"content_hash" text NOT NULL,
	"embedding_model" text NOT NULL,
	"embedded_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "semantic_documents_type_valid" CHECK ("semantic_documents"."type" IN ('hardware', 'aiModel', 'benchmark', 'technology', 'article', 'marketObservation')),
	CONSTRAINT "semantic_documents_title_non_empty" CHECK (length(btrim("semantic_documents"."title")) > 0),
	CONSTRAINT "semantic_documents_content_hash_format" CHECK ("semantic_documents"."content_hash" ~ '^[0-9a-f]{64}$'),
	CONSTRAINT "semantic_documents_embedding_model_non_empty" CHECK (length(btrim("semantic_documents"."embedding_model")) > 0)
);
--> statement-breakpoint
CREATE INDEX "semantic_documents_type_idx" ON "semantic_documents" USING btree ("type");--> statement-breakpoint
CREATE INDEX "semantic_documents_record_id_idx" ON "semantic_documents" USING btree ("record_id");
--> statement-breakpoint
CREATE INDEX "semantic_documents_embedding_hnsw_idx" ON "semantic_documents" USING hnsw ("embedding" vector_cosine_ops);
