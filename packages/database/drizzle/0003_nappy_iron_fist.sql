CREATE TABLE "evidence_artifacts" (
	"id" uuid PRIMARY KEY NOT NULL,
	"revision_id" uuid NOT NULL,
	"storage_key" text NOT NULL,
	"sha256" text NOT NULL,
	"byte_size" bigint NOT NULL,
	"media_type" text NOT NULL,
	"original_filename" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "evidence_artifacts_storage_key_unique" UNIQUE("storage_key"),
	CONSTRAINT "evidence_artifacts_storage_key_non_empty" CHECK (length(btrim("evidence_artifacts"."storage_key")) > 0),
	CONSTRAINT "evidence_artifacts_sha256_format" CHECK ("evidence_artifacts"."sha256" ~ '^[0-9a-f]{64}$'),
	CONSTRAINT "evidence_artifacts_byte_size_positive" CHECK ("evidence_artifacts"."byte_size" > 0),
	CONSTRAINT "evidence_artifacts_media_type_non_empty" CHECK (length(btrim("evidence_artifacts"."media_type")) > 0),
	CONSTRAINT "evidence_artifacts_filename_non_empty" CHECK ("evidence_artifacts"."original_filename" IS NULL OR length(btrim("evidence_artifacts"."original_filename")) > 0)
);
--> statement-breakpoint
CREATE TABLE "job_runs" (
	"id" uuid PRIMARY KEY NOT NULL,
	"queue" text NOT NULL,
	"job_id" text NOT NULL,
	"status" text DEFAULT 'running' NOT NULL,
	"attempt" integer DEFAULT 1 NOT NULL,
	"payload" jsonb NOT NULL,
	"result" jsonb,
	"error" text,
	"started_at" timestamp with time zone DEFAULT now() NOT NULL,
	"finished_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "job_runs_queue_non_empty" CHECK (length(btrim("job_runs"."queue")) > 0),
	CONSTRAINT "job_runs_job_id_non_empty" CHECK (length(btrim("job_runs"."job_id")) > 0),
	CONSTRAINT "job_runs_status_valid" CHECK ("job_runs"."status" IN ('running', 'succeeded', 'failed')),
	CONSTRAINT "job_runs_attempt_positive" CHECK ("job_runs"."attempt" > 0),
	CONSTRAINT "job_runs_failed_requires_error" CHECK ("job_runs"."status" <> 'failed' OR ("job_runs"."error" IS NOT NULL AND length(btrim("job_runs"."error")) > 0)),
	CONSTRAINT "job_runs_completed_requires_finished_at" CHECK ("job_runs"."status" = 'running' OR "job_runs"."finished_at" IS NOT NULL)
);
--> statement-breakpoint
ALTER TABLE "evidence_artifacts" ADD CONSTRAINT "evidence_artifacts_revision_id_data_revisions_id_fk" FOREIGN KEY ("revision_id") REFERENCES "public"."data_revisions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "evidence_artifacts_revision_id_idx" ON "evidence_artifacts" USING btree ("revision_id");--> statement-breakpoint
CREATE INDEX "job_runs_queue_idx" ON "job_runs" USING btree ("queue");--> statement-breakpoint
CREATE INDEX "job_runs_status_idx" ON "job_runs" USING btree ("status");--> statement-breakpoint
CREATE INDEX "job_runs_started_at_idx" ON "job_runs" USING btree ("started_at");