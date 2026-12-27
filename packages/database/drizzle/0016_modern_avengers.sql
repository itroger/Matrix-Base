CREATE TABLE "revision_evidence" (
	"claim_id" uuid PRIMARY KEY NOT NULL,
	"revision_id" uuid NOT NULL,
	"source_id" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "revision_evidence" ADD CONSTRAINT "revision_evidence_revision_id_data_revisions_id_fk" FOREIGN KEY ("revision_id") REFERENCES "public"."data_revisions"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "revision_evidence" ADD CONSTRAINT "revision_evidence_source_id_data_sources_id_fk" FOREIGN KEY ("source_id") REFERENCES "public"."data_sources"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "revision_evidence_revision_idx" ON "revision_evidence" USING btree ("revision_id");