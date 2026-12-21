CREATE TABLE "cpu_specs" (
	"hardware_id" uuid PRIMARY KEY NOT NULL,
	"hardware_kind" "hardware_kind" DEFAULT 'cpu' NOT NULL,
	"architecture_id" uuid NOT NULL,
	"series" text NOT NULL,
	"socket" text NOT NULL,
	"process_node" text NOT NULL,
	"memory_support" text NOT NULL,
	"total_cores" integer NOT NULL,
	"p_cores" integer NOT NULL,
	"e_cores" integer NOT NULL,
	"threads" integer NOT NULL,
	"base_clock_ghz" double precision NOT NULL,
	"max_turbo_ghz" double precision NOT NULL,
	"l3_cache_mb" integer NOT NULL,
	"integrated_gpu" text,
	"npu_tops" double precision NOT NULL,
	"base_power_w" integer NOT NULL,
	"max_turbo_power_w" integer NOT NULL,
	"launch_price_usd" integer,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "cpu_specs_hardware_kind_is_cpu" CHECK ("cpu_specs"."hardware_kind" = 'cpu'),
	CONSTRAINT "cpu_specs_series_non_empty" CHECK (length(btrim("cpu_specs"."series")) > 0),
	CONSTRAINT "cpu_specs_socket_non_empty" CHECK (length(btrim("cpu_specs"."socket")) > 0),
	CONSTRAINT "cpu_specs_process_node_non_empty" CHECK (length(btrim("cpu_specs"."process_node")) > 0),
	CONSTRAINT "cpu_specs_memory_support_non_empty" CHECK (length(btrim("cpu_specs"."memory_support")) > 0),
	CONSTRAINT "cpu_specs_total_cores_positive" CHECK ("cpu_specs"."total_cores" > 0),
	CONSTRAINT "cpu_specs_p_cores_non_negative" CHECK ("cpu_specs"."p_cores" >= 0),
	CONSTRAINT "cpu_specs_e_cores_non_negative" CHECK ("cpu_specs"."e_cores" >= 0),
	CONSTRAINT "cpu_specs_threads_positive" CHECK ("cpu_specs"."threads" > 0),
	CONSTRAINT "cpu_specs_base_clock_ghz_positive" CHECK ("cpu_specs"."base_clock_ghz" > 0),
	CONSTRAINT "cpu_specs_max_turbo_ghz_positive" CHECK ("cpu_specs"."max_turbo_ghz" > 0),
	CONSTRAINT "cpu_specs_l3_cache_mb_positive" CHECK ("cpu_specs"."l3_cache_mb" > 0),
	CONSTRAINT "cpu_specs_npu_tops_non_negative" CHECK ("cpu_specs"."npu_tops" >= 0),
	CONSTRAINT "cpu_specs_base_power_w_positive" CHECK ("cpu_specs"."base_power_w" > 0),
	CONSTRAINT "cpu_specs_max_turbo_power_w_positive" CHECK ("cpu_specs"."max_turbo_power_w" > 0),
	CONSTRAINT "cpu_specs_launch_price_usd_positive" CHECK ("cpu_specs"."launch_price_usd" IS NULL OR "cpu_specs"."launch_price_usd" > 0)
);
--> statement-breakpoint
CREATE TABLE "hardware_partner_variants" (
	"id" uuid PRIMARY KEY NOT NULL,
	"hardware_id" uuid NOT NULL,
	"brand" text NOT NULL,
	"slug" text NOT NULL,
	"series" text NOT NULL,
	"chinese_name" text,
	"product_name" text NOT NULL,
	"dimensions" text NOT NULL,
	"slot_width" double precision NOT NULL,
	"fan_count" integer NOT NULL,
	"interfaces" text NOT NULL,
	"url" text NOT NULL,
	"sort_order" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "hardware_partner_variants_slug_unique" UNIQUE("slug"),
	CONSTRAINT "hardware_partner_variants_brand_non_empty" CHECK (length(btrim("hardware_partner_variants"."brand")) > 0),
	CONSTRAINT "hardware_partner_variants_slug_format" CHECK ("hardware_partner_variants"."slug" ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
	CONSTRAINT "hardware_partner_variants_series_non_empty" CHECK (length(btrim("hardware_partner_variants"."series")) > 0),
	CONSTRAINT "hardware_partner_variants_product_name_non_empty" CHECK (length(btrim("hardware_partner_variants"."product_name")) > 0),
	CONSTRAINT "hardware_partner_variants_dimensions_non_empty" CHECK (length(btrim("hardware_partner_variants"."dimensions")) > 0),
	CONSTRAINT "hardware_partner_variants_slot_width_positive" CHECK ("hardware_partner_variants"."slot_width" > 0),
	CONSTRAINT "hardware_partner_variants_fan_count_non_negative" CHECK ("hardware_partner_variants"."fan_count" >= 0),
	CONSTRAINT "hardware_partner_variants_interfaces_non_empty" CHECK (length(btrim("hardware_partner_variants"."interfaces")) > 0),
	CONSTRAINT "hardware_partner_variants_url_http" CHECK ("hardware_partner_variants"."url" ~* '^https?://')
);
--> statement-breakpoint
ALTER TABLE "gpu_specs" ADD COLUMN "cpu_cores" integer;--> statement-breakpoint
ALTER TABLE "gpu_specs" ADD COLUMN "fp4_dense_pflops" double precision;--> statement-breakpoint
ALTER TABLE "hardware" ADD COLUMN "display_name" text;--> statement-breakpoint
ALTER TABLE "hardware" ADD COLUMN "official_url" text;--> statement-breakpoint
ALTER TABLE "hardware" ADD COLUMN "launch_price" text;--> statement-breakpoint
ALTER TABLE "hardware" ADD COLUMN "sort_order" integer;--> statement-breakpoint
ALTER TABLE "cpu_specs" ADD CONSTRAINT "cpu_specs_architecture_id_architectures_id_fk" FOREIGN KEY ("architecture_id") REFERENCES "public"."architectures"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "cpu_specs" ADD CONSTRAINT "cpu_specs_hardware_cpu_fk" FOREIGN KEY ("hardware_id","hardware_kind") REFERENCES "public"."hardware"("id","kind") ON DELETE cascade ON UPDATE restrict;--> statement-breakpoint
ALTER TABLE "hardware_partner_variants" ADD CONSTRAINT "hardware_partner_variants_hardware_id_hardware_id_fk" FOREIGN KEY ("hardware_id") REFERENCES "public"."hardware"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "cpu_specs_architecture_id_idx" ON "cpu_specs" USING btree ("architecture_id");--> statement-breakpoint
CREATE INDEX "hardware_partner_variants_hardware_id_idx" ON "hardware_partner_variants" USING btree ("hardware_id");--> statement-breakpoint
ALTER TABLE "gpu_specs" ADD CONSTRAINT "gpu_specs_cpu_cores_positive" CHECK ("gpu_specs"."cpu_cores" IS NULL OR "gpu_specs"."cpu_cores" > 0);--> statement-breakpoint
ALTER TABLE "gpu_specs" ADD CONSTRAINT "gpu_specs_fp4_dense_pflops_positive" CHECK ("gpu_specs"."fp4_dense_pflops" IS NULL OR ("gpu_specs"."fp4_dense_pflops" > 0 AND "gpu_specs"."fp4_dense_pflops" <> 'Infinity'::double precision AND "gpu_specs"."fp4_dense_pflops" <> 'NaN'::double precision));--> statement-breakpoint
ALTER TABLE "hardware" ADD CONSTRAINT "hardware_display_name_non_empty" CHECK ("hardware"."display_name" IS NULL OR length(btrim("hardware"."display_name")) > 0);--> statement-breakpoint
ALTER TABLE "hardware" ADD CONSTRAINT "hardware_official_url_http" CHECK ("hardware"."official_url" IS NULL OR "hardware"."official_url" ~* '^https?://');--> statement-breakpoint
ALTER TABLE "hardware" ADD CONSTRAINT "hardware_launch_price_non_empty" CHECK ("hardware"."launch_price" IS NULL OR length(btrim("hardware"."launch_price")) > 0);