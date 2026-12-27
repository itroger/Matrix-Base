ALTER TYPE "public"."domain_entity" ADD VALUE 'cpuSpecs' BEFORE 'aiModel';--> statement-breakpoint
ALTER TYPE "public"."domain_entity" ADD VALUE 'hardwarePartnerVariant' BEFORE 'aiModel';--> statement-breakpoint
ALTER TYPE "public"."domain_entity" ADD VALUE 'motherboardSpecs' BEFORE 'aiModel';--> statement-breakpoint
ALTER TYPE "public"."domain_entity" ADD VALUE 'hardwareDevice' BEFORE 'aiModel';--> statement-breakpoint
ALTER TYPE "public"."hardware_kind" ADD VALUE 'motherboard';--> statement-breakpoint
CREATE TABLE "hardware_devices" (
	"id" uuid PRIMARY KEY NOT NULL,
	"hardware_id" uuid NOT NULL,
	"name" text NOT NULL,
	"slug" text NOT NULL,
	"category" text NOT NULL,
	"sort_order" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "hardware_devices_slug_unique" UNIQUE("slug"),
	CONSTRAINT "hardware_devices_hardware_name_unique" UNIQUE("hardware_id","name"),
	CONSTRAINT "hardware_devices_name_non_empty" CHECK (length(btrim("hardware_devices"."name")) > 0),
	CONSTRAINT "hardware_devices_slug_format" CHECK ("hardware_devices"."slug" ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
	CONSTRAINT "hardware_devices_category_non_empty" CHECK (length(btrim("hardware_devices"."category")) > 0)
);
--> statement-breakpoint
CREATE TABLE "motherboard_specs" (
	"hardware_id" uuid PRIMARY KEY NOT NULL,
	"hardware_kind" "hardware_kind" NOT NULL,
	"platform" text NOT NULL,
	"series" text NOT NULL,
	"chipset" text NOT NULL,
	"socket" text NOT NULL,
	"form_factor" text NOT NULL,
	"memory" text NOT NULL,
	"m2_slots" integer NOT NULL,
	"networking" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "motherboard_specs_platform_valid" CHECK ("motherboard_specs"."platform" IN ('Intel', 'AMD')),
	CONSTRAINT "motherboard_specs_series_non_empty" CHECK (length(btrim("motherboard_specs"."series")) > 0),
	CONSTRAINT "motherboard_specs_chipset_non_empty" CHECK (length(btrim("motherboard_specs"."chipset")) > 0),
	CONSTRAINT "motherboard_specs_socket_non_empty" CHECK (length(btrim("motherboard_specs"."socket")) > 0),
	CONSTRAINT "motherboard_specs_form_factor_non_empty" CHECK (length(btrim("motherboard_specs"."form_factor")) > 0),
	CONSTRAINT "motherboard_specs_memory_non_empty" CHECK (length(btrim("motherboard_specs"."memory")) > 0),
	CONSTRAINT "motherboard_specs_m2_slots_positive" CHECK ("motherboard_specs"."m2_slots" > 0),
	CONSTRAINT "motherboard_specs_networking_non_empty" CHECK (length(btrim("motherboard_specs"."networking")) > 0)
);
--> statement-breakpoint
ALTER TABLE "gpu_specs" ADD COLUMN "cpu_core_breakdown" text;--> statement-breakpoint
ALTER TABLE "model_variants" ADD COLUMN "released_at" date;--> statement-breakpoint
ALTER TABLE "model_variants" ADD COLUMN "open_source" boolean;--> statement-breakpoint
ALTER TABLE "model_variants" ADD COLUMN "architecture" text;--> statement-breakpoint
ALTER TABLE "model_variants" ADD COLUMN "input_modalities" text[];--> statement-breakpoint
ALTER TABLE "model_variants" ADD COLUMN "output_modalities" text[];--> statement-breakpoint
ALTER TABLE "hardware_devices" ADD CONSTRAINT "hardware_devices_hardware_id_hardware_id_fk" FOREIGN KEY ("hardware_id") REFERENCES "public"."hardware"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "motherboard_specs" ADD CONSTRAINT "motherboard_specs_hardware_motherboard_fk" FOREIGN KEY ("hardware_id","hardware_kind") REFERENCES "public"."hardware"("id","kind") ON DELETE cascade ON UPDATE restrict;--> statement-breakpoint
CREATE INDEX "hardware_devices_hardware_id_idx" ON "hardware_devices" USING btree ("hardware_id");--> statement-breakpoint
ALTER TABLE "gpu_specs" ADD CONSTRAINT "gpu_specs_cpu_core_breakdown_non_empty" CHECK ("gpu_specs"."cpu_core_breakdown" IS NULL OR length(btrim("gpu_specs"."cpu_core_breakdown")) > 0);--> statement-breakpoint
ALTER TABLE "model_variants" ADD CONSTRAINT "model_variants_architecture_valid" CHECK ("model_variants"."architecture" IS NULL OR "model_variants"."architecture" IN ('MoE', 'Dense'));--> statement-breakpoint
ALTER TABLE "model_variants" ADD CONSTRAINT "model_variants_input_modalities_valid" CHECK ("model_variants"."input_modalities" IS NULL OR (cardinality("model_variants"."input_modalities") > 0 AND "model_variants"."input_modalities" <@ ARRAY['text', 'image', 'audio', 'video', '3d']::text[]));--> statement-breakpoint
ALTER TABLE "model_variants" ADD CONSTRAINT "model_variants_output_modalities_valid" CHECK ("model_variants"."output_modalities" IS NULL OR (cardinality("model_variants"."output_modalities") > 0 AND "model_variants"."output_modalities" <@ ARRAY['text', 'image', 'audio', 'video', '3d']::text[]));