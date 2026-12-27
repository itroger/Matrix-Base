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
ALTER TABLE "data_revisions" DROP CONSTRAINT "data_revisions_field_mutable";--> statement-breakpoint
ALTER TABLE "data_revisions" DROP CONSTRAINT "data_revisions_supersedes_same_field_fk";--> statement-breakpoint
CREATE TYPE "public"."domain_entity_new" AS ENUM('manufacturer', 'architecture', 'hardware', 'gpuSpecs', 'aiModel', 'modelVariant', 'benchmark', 'benchmarkResult', 'technology', 'marketObservation');--> statement-breakpoint
ALTER TABLE "data_revisions" ALTER COLUMN "entity" SET DATA TYPE "public"."domain_entity_new" USING "entity"::text::"public"."domain_entity_new";--> statement-breakpoint
DROP TYPE "public"."domain_entity";--> statement-breakpoint
ALTER TYPE "public"."domain_entity_new" RENAME TO "domain_entity";--> statement-breakpoint
ALTER TABLE "data_revisions" ADD CONSTRAINT "data_revisions_field_mutable" CHECK (length(btrim("data_revisions"."field")) > 0
        AND "data_revisions"."field" <> 'id'
        AND NOT ("data_revisions"."entity" = 'gpuSpecs' AND "data_revisions"."field" = 'hardwareId'));--> statement-breakpoint
ALTER TABLE "data_revisions" ADD CONSTRAINT "data_revisions_supersedes_same_field_fk" FOREIGN KEY ("supersedes_id","entity","record_id","field") REFERENCES "public"."data_revisions"("id","entity","record_id","field") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "semantic_documents" ADD CONSTRAINT "semantic_documents_type_valid" CHECK ("semantic_documents"."type" IN ('hardware', 'aiModel', 'benchmark', 'technology', 'marketObservation'));--> statement-breakpoint
DROP TABLE IF EXISTS "motherboards" CASCADE;
