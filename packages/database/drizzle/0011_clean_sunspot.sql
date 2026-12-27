ALTER TABLE "articles" DISABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "audit_events" DISABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "content_submissions" DISABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "evidence_artifacts" DISABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "revision_comments" DISABLE ROW LEVEL SECURITY;--> statement-breakpoint
DROP TABLE "articles" CASCADE;--> statement-breakpoint
DROP TABLE "audit_events" CASCADE;--> statement-breakpoint
DROP TABLE "content_submissions" CASCADE;--> statement-breakpoint
DROP TABLE "evidence_artifacts" CASCADE;--> statement-breakpoint
DROP TABLE "revision_comments" CASCADE;--> statement-breakpoint
ALTER TABLE "semantic_documents" DROP CONSTRAINT "semantic_documents_type_valid";--> statement-breakpoint
ALTER TABLE "data_revisions" ALTER COLUMN "entity" SET DATA TYPE text;--> statement-breakpoint
DROP TYPE "public"."domain_entity";--> statement-breakpoint
CREATE TYPE "public"."domain_entity" AS ENUM('manufacturer', 'architecture', 'hardware', 'gpuSpecs', 'aiModel', 'modelVariant', 'benchmark', 'benchmarkResult', 'technology', 'marketObservation');--> statement-breakpoint
ALTER TABLE "data_revisions" ALTER COLUMN "entity" SET DATA TYPE "public"."domain_entity" USING "entity"::"public"."domain_entity";--> statement-breakpoint
ALTER TABLE "semantic_documents" ADD CONSTRAINT "semantic_documents_type_valid" CHECK ("semantic_documents"."type" IN ('hardware', 'aiModel', 'benchmark', 'technology', 'marketObservation'));--> statement-breakpoint
DROP TABLE IF EXISTS "motherboards" CASCADE;