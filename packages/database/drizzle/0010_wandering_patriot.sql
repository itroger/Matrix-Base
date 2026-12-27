DROP INDEX IF EXISTS "semantic_documents_embedding_hnsw_idx";--> statement-breakpoint
TRUNCATE TABLE "semantic_documents";--> statement-breakpoint
ALTER TABLE "semantic_documents" ALTER COLUMN "embedding" SET DATA TYPE vector(768);--> statement-breakpoint
CREATE INDEX "semantic_documents_embedding_hnsw_idx" ON "semantic_documents" USING hnsw ("embedding" vector_cosine_ops);
