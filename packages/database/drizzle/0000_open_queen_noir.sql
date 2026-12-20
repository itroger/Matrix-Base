CREATE TYPE "public"."data_source_kind" AS ENUM('official', 'independent', 'aggregator', 'community');--> statement-breakpoint
CREATE TYPE "public"."domain_entity" AS ENUM('manufacturer', 'architecture', 'hardware', 'gpuSpecs', 'aiModel', 'modelVariant', 'benchmark', 'benchmarkResult');--> statement-breakpoint
CREATE TYPE "public"."hardware_kind" AS ENUM('gpu', 'cpu', 'npu');--> statement-breakpoint
CREATE TYPE "public"."review_status" AS ENUM('pending', 'verified', 'rejected');--> statement-breakpoint
CREATE TABLE "ai_models" (
	"id" uuid PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"slug" text NOT NULL,
	"developer" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "ai_models_slug_unique" UNIQUE("slug"),
	CONSTRAINT "ai_models_name_non_empty" CHECK (length(btrim("ai_models"."name")) > 0),
	CONSTRAINT "ai_models_developer_non_empty" CHECK (length(btrim("ai_models"."developer")) > 0),
	CONSTRAINT "ai_models_slug_format" CHECK ("ai_models"."slug" ~ '^[a-z0-9]+(-[a-z0-9]+)*$')
);
--> statement-breakpoint
CREATE TABLE "architectures" (
	"id" uuid PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"slug" text NOT NULL,
	"manufacturer_id" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "architectures_slug_unique" UNIQUE("slug"),
	CONSTRAINT "architectures_name_non_empty" CHECK (length(btrim("architectures"."name")) > 0),
	CONSTRAINT "architectures_slug_format" CHECK ("architectures"."slug" ~ '^[a-z0-9]+(-[a-z0-9]+)*$')
);
--> statement-breakpoint
CREATE TABLE "benchmark_results" (
	"id" uuid PRIMARY KEY NOT NULL,
	"benchmark_id" uuid NOT NULL,
	"hardware_id" uuid NOT NULL,
	"variant_id" uuid,
	"value" double precision NOT NULL,
	"scope" text NOT NULL,
	"environment" jsonb NOT NULL,
	"observed_at" timestamp with time zone NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "benchmark_results_value_finite" CHECK ("benchmark_results"."value" <> 'Infinity'::double precision AND "benchmark_results"."value" <> '-Infinity'::double precision AND "benchmark_results"."value" <> 'NaN'::double precision),
	CONSTRAINT "benchmark_results_scope_non_empty" CHECK (length(btrim("benchmark_results"."scope")) > 0),
	CONSTRAINT "benchmark_results_environment_valid" CHECK (jsonb_typeof("benchmark_results"."environment") = 'object'
        AND coalesce(jsonb_typeof("benchmark_results"."environment" -> 'os') = 'string' AND length(btrim("benchmark_results"."environment" ->> 'os')) > 0, false)
        AND coalesce(jsonb_typeof("benchmark_results"."environment" -> 'driver') = 'string' AND length(btrim("benchmark_results"."environment" ->> 'driver')) > 0, false)
        AND coalesce(jsonb_typeof("benchmark_results"."environment" -> 'runtime') = 'string' AND length(btrim("benchmark_results"."environment" ->> 'runtime')) > 0, false)
        AND coalesce(jsonb_typeof("benchmark_results"."environment" -> 'configuration') = 'string' AND length(btrim("benchmark_results"."environment" ->> 'configuration')) > 0, false))
);
--> statement-breakpoint
CREATE TABLE "benchmarks" (
	"id" uuid PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"slug" text NOT NULL,
	"version" text NOT NULL,
	"metric" text NOT NULL,
	"unit" text NOT NULL,
	"higher_is_better" boolean NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "benchmarks_slug_unique" UNIQUE("slug"),
	CONSTRAINT "benchmarks_name_non_empty" CHECK (length(btrim("benchmarks"."name")) > 0),
	CONSTRAINT "benchmarks_slug_format" CHECK ("benchmarks"."slug" ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
	CONSTRAINT "benchmarks_version_non_empty" CHECK (length(btrim("benchmarks"."version")) > 0),
	CONSTRAINT "benchmarks_metric_non_empty" CHECK (length(btrim("benchmarks"."metric")) > 0),
	CONSTRAINT "benchmarks_unit_non_empty" CHECK (length(btrim("benchmarks"."unit")) > 0)
);
--> statement-breakpoint
CREATE TABLE "data_revisions" (
	"id" uuid PRIMARY KEY NOT NULL,
	"entity" "domain_entity" NOT NULL,
	"record_id" uuid NOT NULL,
	"field" text NOT NULL,
	"value" jsonb NOT NULL,
	"source_id" uuid NOT NULL,
	"raw_value" text NOT NULL,
	"raw_unit" text,
	"status" "review_status" DEFAULT 'pending' NOT NULL,
	"reviewer_id" uuid,
	"reviewed_at" timestamp with time zone,
	"rejection_reason" text,
	"supersedes_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "data_revisions_id_target_unique" UNIQUE("id","entity","record_id","field"),
	CONSTRAINT "data_revisions_field_mutable" CHECK (length(btrim("data_revisions"."field")) > 0
        AND "data_revisions"."field" <> 'id'
        AND NOT ("data_revisions"."entity" = 'gpuSpecs' AND "data_revisions"."field" = 'hardwareId')),
	CONSTRAINT "data_revisions_raw_value_non_empty" CHECK (length(btrim("data_revisions"."raw_value")) > 0),
	CONSTRAINT "data_revisions_raw_unit_non_empty" CHECK ("data_revisions"."raw_unit" IS NULL OR length(btrim("data_revisions"."raw_unit")) > 0),
	CONSTRAINT "data_revisions_no_self_supersede" CHECK ("data_revisions"."supersedes_id" IS NULL OR "data_revisions"."supersedes_id" <> "data_revisions"."id"),
	CONSTRAINT "data_revisions_review_state_valid" CHECK ((
        "data_revisions"."status" = 'pending'
        AND "data_revisions"."reviewer_id" IS NULL
        AND "data_revisions"."reviewed_at" IS NULL
        AND "data_revisions"."rejection_reason" IS NULL
      ) OR (
        "data_revisions"."status" = 'verified'
        AND "data_revisions"."reviewer_id" IS NOT NULL
        AND "data_revisions"."reviewed_at" IS NOT NULL
        AND "data_revisions"."rejection_reason" IS NULL
      ) OR (
        "data_revisions"."status" = 'rejected'
        AND "data_revisions"."reviewer_id" IS NOT NULL
        AND "data_revisions"."reviewed_at" IS NOT NULL
        AND "data_revisions"."rejection_reason" IS NOT NULL
        AND length(btrim("data_revisions"."rejection_reason")) > 0
      ))
);
--> statement-breakpoint
CREATE TABLE "data_sources" (
	"id" uuid PRIMARY KEY NOT NULL,
	"kind" "data_source_kind" NOT NULL,
	"publisher" text NOT NULL,
	"url" text NOT NULL,
	"retrieved_at" timestamp with time zone NOT NULL,
	"locator" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "data_sources_publisher_non_empty" CHECK (length(btrim("data_sources"."publisher")) > 0),
	CONSTRAINT "data_sources_url_http" CHECK ("data_sources"."url" ~* '^https?://'),
	CONSTRAINT "data_sources_locator_non_empty" CHECK (length(btrim("data_sources"."locator")) > 0)
);
--> statement-breakpoint
CREATE TABLE "gpu_specs" (
	"hardware_id" uuid PRIMARY KEY NOT NULL,
	"hardware_kind" "hardware_kind" DEFAULT 'gpu' NOT NULL,
	"architecture_id" uuid NOT NULL,
	"memory_bytes" bigint NOT NULL,
	"memory_type" text NOT NULL,
	"bus_width_bits" integer,
	"bandwidth_gbps" double precision,
	"base_clock_mhz" double precision,
	"boost_clock_mhz" double precision,
	"board_power_w" double precision,
	"shader_cores" integer,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "gpu_specs_hardware_kind_is_gpu" CHECK ("gpu_specs"."hardware_kind" = 'gpu'),
	CONSTRAINT "gpu_specs_memory_bytes_positive" CHECK ("gpu_specs"."memory_bytes" > 0),
	CONSTRAINT "gpu_specs_memory_type_non_empty" CHECK (length(btrim("gpu_specs"."memory_type")) > 0),
	CONSTRAINT "gpu_specs_bus_width_bits_positive" CHECK ("gpu_specs"."bus_width_bits" IS NULL OR "gpu_specs"."bus_width_bits" > 0),
	CONSTRAINT "gpu_specs_bandwidth_gbps_positive" CHECK ("gpu_specs"."bandwidth_gbps" IS NULL OR ("gpu_specs"."bandwidth_gbps" > 0 AND "gpu_specs"."bandwidth_gbps" <> 'Infinity'::double precision AND "gpu_specs"."bandwidth_gbps" <> 'NaN'::double precision)),
	CONSTRAINT "gpu_specs_base_clock_mhz_positive" CHECK ("gpu_specs"."base_clock_mhz" IS NULL OR ("gpu_specs"."base_clock_mhz" > 0 AND "gpu_specs"."base_clock_mhz" <> 'Infinity'::double precision AND "gpu_specs"."base_clock_mhz" <> 'NaN'::double precision)),
	CONSTRAINT "gpu_specs_boost_clock_mhz_positive" CHECK ("gpu_specs"."boost_clock_mhz" IS NULL OR ("gpu_specs"."boost_clock_mhz" > 0 AND "gpu_specs"."boost_clock_mhz" <> 'Infinity'::double precision AND "gpu_specs"."boost_clock_mhz" <> 'NaN'::double precision)),
	CONSTRAINT "gpu_specs_board_power_w_positive" CHECK ("gpu_specs"."board_power_w" IS NULL OR ("gpu_specs"."board_power_w" > 0 AND "gpu_specs"."board_power_w" <> 'Infinity'::double precision AND "gpu_specs"."board_power_w" <> 'NaN'::double precision)),
	CONSTRAINT "gpu_specs_shader_cores_positive" CHECK ("gpu_specs"."shader_cores" IS NULL OR "gpu_specs"."shader_cores" > 0)
);
--> statement-breakpoint
CREATE TABLE "hardware" (
	"id" uuid PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"slug" text NOT NULL,
	"manufacturer_id" uuid NOT NULL,
	"kind" "hardware_kind" NOT NULL,
	"released_on" date,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "hardware_slug_unique" UNIQUE("slug"),
	CONSTRAINT "hardware_id_kind_unique" UNIQUE("id","kind"),
	CONSTRAINT "hardware_name_non_empty" CHECK (length(btrim("hardware"."name")) > 0),
	CONSTRAINT "hardware_slug_format" CHECK ("hardware"."slug" ~ '^[a-z0-9]+(-[a-z0-9]+)*$')
);
--> statement-breakpoint
CREATE TABLE "manufacturers" (
	"id" uuid PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"slug" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "manufacturers_slug_unique" UNIQUE("slug"),
	CONSTRAINT "manufacturers_name_non_empty" CHECK (length(btrim("manufacturers"."name")) > 0),
	CONSTRAINT "manufacturers_slug_format" CHECK ("manufacturers"."slug" ~ '^[a-z0-9]+(-[a-z0-9]+)*$')
);
--> statement-breakpoint
CREATE TABLE "model_variants" (
	"id" uuid PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"slug" text NOT NULL,
	"model_id" uuid NOT NULL,
	"parameters" bigint,
	"precision" text,
	"context_tokens" bigint,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "model_variants_slug_unique" UNIQUE("slug"),
	CONSTRAINT "model_variants_name_non_empty" CHECK (length(btrim("model_variants"."name")) > 0),
	CONSTRAINT "model_variants_slug_format" CHECK ("model_variants"."slug" ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
	CONSTRAINT "model_variants_parameters_positive" CHECK ("model_variants"."parameters" IS NULL OR "model_variants"."parameters" > 0),
	CONSTRAINT "model_variants_precision_non_empty" CHECK ("model_variants"."precision" IS NULL OR length(btrim("model_variants"."precision")) > 0),
	CONSTRAINT "model_variants_context_tokens_positive" CHECK ("model_variants"."context_tokens" IS NULL OR "model_variants"."context_tokens" > 0)
);
--> statement-breakpoint
ALTER TABLE "architectures" ADD CONSTRAINT "architectures_manufacturer_id_manufacturers_id_fk" FOREIGN KEY ("manufacturer_id") REFERENCES "public"."manufacturers"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "benchmark_results" ADD CONSTRAINT "benchmark_results_benchmark_id_benchmarks_id_fk" FOREIGN KEY ("benchmark_id") REFERENCES "public"."benchmarks"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "benchmark_results" ADD CONSTRAINT "benchmark_results_hardware_id_hardware_id_fk" FOREIGN KEY ("hardware_id") REFERENCES "public"."hardware"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "benchmark_results" ADD CONSTRAINT "benchmark_results_variant_id_model_variants_id_fk" FOREIGN KEY ("variant_id") REFERENCES "public"."model_variants"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "data_revisions" ADD CONSTRAINT "data_revisions_source_id_data_sources_id_fk" FOREIGN KEY ("source_id") REFERENCES "public"."data_sources"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "data_revisions" ADD CONSTRAINT "data_revisions_supersedes_same_field_fk" FOREIGN KEY ("supersedes_id","entity","record_id","field") REFERENCES "public"."data_revisions"("id","entity","record_id","field") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "gpu_specs" ADD CONSTRAINT "gpu_specs_architecture_id_architectures_id_fk" FOREIGN KEY ("architecture_id") REFERENCES "public"."architectures"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "gpu_specs" ADD CONSTRAINT "gpu_specs_hardware_gpu_fk" FOREIGN KEY ("hardware_id","hardware_kind") REFERENCES "public"."hardware"("id","kind") ON DELETE cascade ON UPDATE restrict;--> statement-breakpoint
ALTER TABLE "hardware" ADD CONSTRAINT "hardware_manufacturer_id_manufacturers_id_fk" FOREIGN KEY ("manufacturer_id") REFERENCES "public"."manufacturers"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "model_variants" ADD CONSTRAINT "model_variants_model_id_ai_models_id_fk" FOREIGN KEY ("model_id") REFERENCES "public"."ai_models"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "architectures_manufacturer_id_idx" ON "architectures" USING btree ("manufacturer_id");--> statement-breakpoint
CREATE INDEX "benchmark_results_benchmark_id_idx" ON "benchmark_results" USING btree ("benchmark_id");--> statement-breakpoint
CREATE INDEX "benchmark_results_hardware_id_idx" ON "benchmark_results" USING btree ("hardware_id");--> statement-breakpoint
CREATE INDEX "benchmark_results_variant_id_idx" ON "benchmark_results" USING btree ("variant_id");--> statement-breakpoint
CREATE INDEX "benchmark_results_observed_at_idx" ON "benchmark_results" USING btree ("observed_at");--> statement-breakpoint
CREATE INDEX "data_revisions_target_idx" ON "data_revisions" USING btree ("entity","record_id","field");--> statement-breakpoint
CREATE INDEX "data_revisions_source_id_idx" ON "data_revisions" USING btree ("source_id");--> statement-breakpoint
CREATE INDEX "data_revisions_status_idx" ON "data_revisions" USING btree ("status");--> statement-breakpoint
CREATE UNIQUE INDEX "data_revisions_verified_root_unique" ON "data_revisions" USING btree ("entity","record_id","field") WHERE "data_revisions"."status" = 'verified' AND "data_revisions"."supersedes_id" IS NULL;--> statement-breakpoint
CREATE UNIQUE INDEX "data_revisions_verified_supersedes_unique" ON "data_revisions" USING btree ("supersedes_id") WHERE "data_revisions"."status" = 'verified' AND "data_revisions"."supersedes_id" IS NOT NULL;--> statement-breakpoint
CREATE INDEX "data_sources_kind_idx" ON "data_sources" USING btree ("kind");--> statement-breakpoint
CREATE INDEX "data_sources_retrieved_at_idx" ON "data_sources" USING btree ("retrieved_at");--> statement-breakpoint
CREATE INDEX "gpu_specs_architecture_id_idx" ON "gpu_specs" USING btree ("architecture_id");--> statement-breakpoint
CREATE INDEX "hardware_manufacturer_id_idx" ON "hardware" USING btree ("manufacturer_id");--> statement-breakpoint
CREATE INDEX "hardware_kind_idx" ON "hardware" USING btree ("kind");--> statement-breakpoint
CREATE INDEX "model_variants_model_id_idx" ON "model_variants" USING btree ("model_id");