CREATE TABLE "content_submissions" (
	"id" uuid PRIMARY KEY NOT NULL,
	"idempotency_key" text NOT NULL,
	"entity" "domain_entity" NOT NULL,
	"record_id" uuid NOT NULL,
	"source_id" uuid NOT NULL,
	"request_hash" text NOT NULL,
	"revision_ids" jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "content_submissions_idempotency_key_non_empty" CHECK (length(btrim("content_submissions"."idempotency_key")) > 0),
	CONSTRAINT "content_submissions_request_hash_sha256" CHECK ("content_submissions"."request_hash" ~ '^[0-9a-f]{64}$'),
	CONSTRAINT "content_submissions_revision_ids_non_empty" CHECK (jsonb_array_length("content_submissions"."revision_ids") > 0)
);
--> statement-breakpoint
ALTER TABLE "content_submissions" ADD CONSTRAINT "content_submissions_source_id_data_sources_id_fk" FOREIGN KEY ("source_id") REFERENCES "public"."data_sources"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "content_submissions_idempotency_key_unique" ON "content_submissions" USING btree ("idempotency_key");--> statement-breakpoint
CREATE INDEX "content_submissions_record_idx" ON "content_submissions" USING btree ("entity","record_id");--> statement-breakpoint
CREATE INDEX "content_submissions_source_id_idx" ON "content_submissions" USING btree ("source_id");