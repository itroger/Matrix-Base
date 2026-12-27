import { sql } from "drizzle-orm";
import {
  bigint,
  boolean,
  check,
  customType,
  date,
  doublePrecision,
  foreignKey,
  index,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  text,
  timestamp,
  unique,
  uniqueIndex,
  uuid,
  vector,
} from "drizzle-orm/pg-core";

export const SEMANTIC_EMBEDDING_DIMENSIONS = 768;

// Bun.SQL natively decodes PostgreSQL jsonb columns into JS values. Using
// Drizzle's default PgJsonb causes JSON.parse to run a second time on strings
// such as "5.0", corrupting them into numbers.
const bunJsonb = customType<{ data: unknown; driverData: unknown }>({
  dataType() {
    return "jsonb";
  },
  toDriver(value) {
    return JSON.stringify(value);
  },
  fromDriver(value) {
    return value;
  },
});

export interface BenchmarkEnvironment {
  os: string;
  driver: string;
  runtime: string;
  configuration: string;
}

export const hardwareKindEnum = pgEnum("hardware_kind", ["gpu", "cpu", "npu"]);

export const dataSourceKindEnum = pgEnum("data_source_kind", [
  "official",
  "independent",
  "aggregator",
  "community",
]);

export const domainEntityEnum = pgEnum("domain_entity", [
  "manufacturer",
  "architecture",
  "hardware",
  "gpuSpecs",
  "aiModel",
  "modelVariant",
  "benchmark",
  "benchmarkResult",
  "technology",
  "article",
  "marketObservation",
]);

export const reviewStatusEnum = pgEnum("review_status", [
  "pending",
  "verified",
  "rejected",
]);

export const actorRoleEnum = pgEnum("actor_role", [
  "submitter",
  "reviewer",
  "admin",
]);

const slugPattern = "^[a-z0-9]+(-[a-z0-9]+)*$";
const httpUrlPattern = "^https?://";

export const manufacturers = pgTable(
  "manufacturers",
  {
    id: uuid("id").primaryKey(),
    name: text("name").notNull(),
    slug: text("slug").notNull().unique(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    check(
      "manufacturers_name_non_empty",
      sql`length(btrim(${table.name})) > 0`,
    ),
    check(
      "manufacturers_slug_format",
      sql`${table.slug} ~ ${sql.raw(`'${slugPattern}'`)}`,
    ),
  ],
);

export const architectures = pgTable(
  "architectures",
  {
    id: uuid("id").primaryKey(),
    name: text("name").notNull(),
    slug: text("slug").notNull().unique(),
    manufacturerId: uuid("manufacturer_id")
      .notNull()
      .references(() => manufacturers.id, { onDelete: "restrict" }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index("architectures_manufacturer_id_idx").on(table.manufacturerId),
    check(
      "architectures_name_non_empty",
      sql`length(btrim(${table.name})) > 0`,
    ),
    check(
      "architectures_slug_format",
      sql`${table.slug} ~ ${sql.raw(`'${slugPattern}'`)}`,
    ),
  ],
);

export const hardware = pgTable(
  "hardware",
  {
    id: uuid("id").primaryKey(),
    name: text("name").notNull(),
    slug: text("slug").notNull().unique(),
    manufacturerId: uuid("manufacturer_id")
      .notNull()
      .references(() => manufacturers.id, { onDelete: "restrict" }),
    kind: hardwareKindEnum("kind").notNull(),
    releasedOn: date("released_on", { mode: "string" }),
    displayName: text("display_name"),
    officialUrl: text("official_url"),
    launchPrice: text("launch_price"),
    sortOrder: integer("sort_order"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    unique("hardware_id_kind_unique").on(table.id, table.kind),
    index("hardware_manufacturer_id_idx").on(table.manufacturerId),
    index("hardware_kind_idx").on(table.kind),
    check("hardware_name_non_empty", sql`length(btrim(${table.name})) > 0`),
    check(
      "hardware_slug_format",
      sql`${table.slug} ~ ${sql.raw(`'${slugPattern}'`)}`,
    ),
    check(
      "hardware_display_name_non_empty",
      sql`${table.displayName} IS NULL OR length(btrim(${table.displayName})) > 0`,
    ),
    check(
      "hardware_official_url_http",
      sql`${table.officialUrl} IS NULL OR ${table.officialUrl} ~* ${sql.raw(`'${httpUrlPattern}'`)}`,
    ),
    check(
      "hardware_launch_price_non_empty",
      sql`${table.launchPrice} IS NULL OR length(btrim(${table.launchPrice})) > 0`,
    ),
  ],
);

export const gpuSpecs = pgTable(
  "gpu_specs",
  {
    hardwareId: uuid("hardware_id").primaryKey(),
    hardwareKind: hardwareKindEnum("hardware_kind").notNull().default("gpu"),
    architectureId: uuid("architecture_id")
      .notNull()
      .references(() => architectures.id, { onDelete: "restrict" }),
    memoryBytes: bigint("memory_bytes", { mode: "number" }).notNull(),
    memoryType: text("memory_type").notNull(),
    busWidthBits: integer("bus_width_bits"),
    bandwidthGBps: doublePrecision("bandwidth_gbps"),
    baseClockMHz: doublePrecision("base_clock_mhz"),
    boostClockMHz: doublePrecision("boost_clock_mhz"),
    boardPowerW: doublePrecision("board_power_w"),
    shaderCores: integer("shader_cores"),
    aiTops: doublePrecision("ai_tops"),
    rayTracingCores: integer("ray_tracing_cores"),
    cpuCores: integer("cpu_cores"),
    fp4DensePflops: doublePrecision("fp4_dense_pflops"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    foreignKey({
      name: "gpu_specs_hardware_gpu_fk",
      columns: [table.hardwareId, table.hardwareKind],
      foreignColumns: [hardware.id, hardware.kind],
    })
      .onDelete("cascade")
      .onUpdate("restrict"),
    index("gpu_specs_architecture_id_idx").on(table.architectureId),
    check("gpu_specs_hardware_kind_is_gpu", sql`${table.hardwareKind} = 'gpu'`),
    check("gpu_specs_memory_bytes_positive", sql`${table.memoryBytes} > 0`),
    check(
      "gpu_specs_memory_type_non_empty",
      sql`length(btrim(${table.memoryType})) > 0`,
    ),
    check(
      "gpu_specs_bus_width_bits_positive",
      sql`${table.busWidthBits} IS NULL OR ${table.busWidthBits} > 0`,
    ),
    check(
      "gpu_specs_bandwidth_gbps_positive",
      sql`${table.bandwidthGBps} IS NULL OR (${table.bandwidthGBps} > 0 AND ${table.bandwidthGBps} <> 'Infinity'::double precision AND ${table.bandwidthGBps} <> 'NaN'::double precision)`,
    ),
    check(
      "gpu_specs_base_clock_mhz_positive",
      sql`${table.baseClockMHz} IS NULL OR (${table.baseClockMHz} > 0 AND ${table.baseClockMHz} <> 'Infinity'::double precision AND ${table.baseClockMHz} <> 'NaN'::double precision)`,
    ),
    check(
      "gpu_specs_boost_clock_mhz_positive",
      sql`${table.boostClockMHz} IS NULL OR (${table.boostClockMHz} > 0 AND ${table.boostClockMHz} <> 'Infinity'::double precision AND ${table.boostClockMHz} <> 'NaN'::double precision)`,
    ),
    check(
      "gpu_specs_board_power_w_positive",
      sql`${table.boardPowerW} IS NULL OR (${table.boardPowerW} > 0 AND ${table.boardPowerW} <> 'Infinity'::double precision AND ${table.boardPowerW} <> 'NaN'::double precision)`,
    ),
    check(
      "gpu_specs_shader_cores_positive",
      sql`${table.shaderCores} IS NULL OR ${table.shaderCores} > 0`,
    ),
    check(
      "gpu_specs_ai_tops_positive",
      sql`${table.aiTops} IS NULL OR (${table.aiTops} > 0 AND ${table.aiTops} <> 'Infinity'::double precision AND ${table.aiTops} <> 'NaN'::double precision)`,
    ),
    check(
      "gpu_specs_ray_tracing_cores_positive",
      sql`${table.rayTracingCores} IS NULL OR ${table.rayTracingCores} > 0`,
    ),
    check(
      "gpu_specs_cpu_cores_positive",
      sql`${table.cpuCores} IS NULL OR ${table.cpuCores} > 0`,
    ),
    check(
      "gpu_specs_fp4_dense_pflops_positive",
      sql`${table.fp4DensePflops} IS NULL OR (${table.fp4DensePflops} > 0 AND ${table.fp4DensePflops} <> 'Infinity'::double precision AND ${table.fp4DensePflops} <> 'NaN'::double precision)`,
    ),
  ],
);

export const cpuSpecs = pgTable(
  "cpu_specs",
  {
    hardwareId: uuid("hardware_id").primaryKey(),
    hardwareKind: hardwareKindEnum("hardware_kind").notNull().default("cpu"),
    architectureId: uuid("architecture_id")
      .notNull()
      .references(() => architectures.id, { onDelete: "restrict" }),
    series: text("series").notNull(),
    socket: text("socket").notNull(),
    processNode: text("process_node").notNull(),
    memorySupport: text("memory_support").notNull(),
    totalCores: integer("total_cores").notNull(),
    pCores: integer("p_cores").notNull(),
    eCores: integer("e_cores").notNull(),
    threads: integer("threads").notNull(),
    baseClockGhz: doublePrecision("base_clock_ghz").notNull(),
    maxTurboGhz: doublePrecision("max_turbo_ghz").notNull(),
    l3CacheMb: integer("l3_cache_mb").notNull(),
    integratedGpu: text("integrated_gpu"),
    npuTops: doublePrecision("npu_tops").notNull(),
    basePowerW: integer("base_power_w").notNull(),
    maxTurboPowerW: integer("max_turbo_power_w").notNull(),
    launchPriceUsd: integer("launch_price_usd"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    foreignKey({
      name: "cpu_specs_hardware_cpu_fk",
      columns: [table.hardwareId, table.hardwareKind],
      foreignColumns: [hardware.id, hardware.kind],
    })
      .onDelete("cascade")
      .onUpdate("restrict"),
    index("cpu_specs_architecture_id_idx").on(table.architectureId),
    check("cpu_specs_hardware_kind_is_cpu", sql`${table.hardwareKind} = 'cpu'`),
    check(
      "cpu_specs_series_non_empty",
      sql`length(btrim(${table.series})) > 0`,
    ),
    check(
      "cpu_specs_socket_non_empty",
      sql`length(btrim(${table.socket})) > 0`,
    ),
    check(
      "cpu_specs_process_node_non_empty",
      sql`length(btrim(${table.processNode})) > 0`,
    ),
    check(
      "cpu_specs_memory_support_non_empty",
      sql`length(btrim(${table.memorySupport})) > 0`,
    ),
    check("cpu_specs_total_cores_positive", sql`${table.totalCores} > 0`),
    check("cpu_specs_p_cores_non_negative", sql`${table.pCores} >= 0`),
    check("cpu_specs_e_cores_non_negative", sql`${table.eCores} >= 0`),
    check("cpu_specs_threads_positive", sql`${table.threads} > 0`),
    check("cpu_specs_base_clock_ghz_positive", sql`${table.baseClockGhz} > 0`),
    check("cpu_specs_max_turbo_ghz_positive", sql`${table.maxTurboGhz} > 0`),
    check("cpu_specs_l3_cache_mb_positive", sql`${table.l3CacheMb} > 0`),
    check("cpu_specs_npu_tops_non_negative", sql`${table.npuTops} >= 0`),
    check("cpu_specs_base_power_w_positive", sql`${table.basePowerW} > 0`),
    check(
      "cpu_specs_max_turbo_power_w_positive",
      sql`${table.maxTurboPowerW} > 0`,
    ),
    check(
      "cpu_specs_launch_price_usd_positive",
      sql`${table.launchPriceUsd} IS NULL OR ${table.launchPriceUsd} > 0`,
    ),
  ],
);

export const hardwarePartnerVariants = pgTable(
  "hardware_partner_variants",
  {
    id: uuid("id").primaryKey(),
    hardwareId: uuid("hardware_id")
      .notNull()
      .references(() => hardware.id, { onDelete: "cascade" }),
    brand: text("brand").notNull(),
    slug: text("slug").notNull().unique(),
    series: text("series").notNull(),
    chineseName: text("chinese_name"),
    productName: text("product_name").notNull(),
    dimensions: text("dimensions").notNull(),
    slotWidth: doublePrecision("slot_width").notNull(),
    fanCount: integer("fan_count").notNull(),
    interfaces: text("interfaces").notNull(),
    url: text("url").notNull(),
    sortOrder: integer("sort_order").notNull().default(0),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index("hardware_partner_variants_hardware_id_idx").on(table.hardwareId),
    check(
      "hardware_partner_variants_brand_non_empty",
      sql`length(btrim(${table.brand})) > 0`,
    ),
    check(
      "hardware_partner_variants_slug_format",
      sql`${table.slug} ~ ${sql.raw(`'${slugPattern}'`)}`,
    ),
    check(
      "hardware_partner_variants_series_non_empty",
      sql`length(btrim(${table.series})) > 0`,
    ),
    check(
      "hardware_partner_variants_product_name_non_empty",
      sql`length(btrim(${table.productName})) > 0`,
    ),
    check(
      "hardware_partner_variants_dimensions_non_empty",
      sql`length(btrim(${table.dimensions})) > 0`,
    ),
    check(
      "hardware_partner_variants_slot_width_positive",
      sql`${table.slotWidth} > 0`,
    ),
    check(
      "hardware_partner_variants_fan_count_non_negative",
      sql`${table.fanCount} >= 0`,
    ),
    check(
      "hardware_partner_variants_interfaces_non_empty",
      sql`length(btrim(${table.interfaces})) > 0`,
    ),
    check(
      "hardware_partner_variants_url_http",
      sql`${table.url} ~* ${sql.raw(`'${httpUrlPattern}'`)}`,
    ),
  ],
);

export const aiModels = pgTable(
  "ai_models",
  {
    id: uuid("id").primaryKey(),
    name: text("name").notNull(),
    slug: text("slug").notNull().unique(),
    developer: text("developer").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    check("ai_models_name_non_empty", sql`length(btrim(${table.name})) > 0`),
    check(
      "ai_models_developer_non_empty",
      sql`length(btrim(${table.developer})) > 0`,
    ),
    check(
      "ai_models_slug_format",
      sql`${table.slug} ~ ${sql.raw(`'${slugPattern}'`)}`,
    ),
  ],
);

export const modelVariants = pgTable(
  "model_variants",
  {
    id: uuid("id").primaryKey(),
    name: text("name").notNull(),
    slug: text("slug").notNull().unique(),
    modelId: uuid("model_id")
      .notNull()
      .references(() => aiModels.id, { onDelete: "restrict" }),
    parameters: bigint("parameters", { mode: "number" }),
    precision: text("precision"),
    contextTokens: bigint("context_tokens", { mode: "number" }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index("model_variants_model_id_idx").on(table.modelId),
    check(
      "model_variants_name_non_empty",
      sql`length(btrim(${table.name})) > 0`,
    ),
    check(
      "model_variants_slug_format",
      sql`${table.slug} ~ ${sql.raw(`'${slugPattern}'`)}`,
    ),
    check(
      "model_variants_parameters_positive",
      sql`${table.parameters} IS NULL OR ${table.parameters} > 0`,
    ),
    check(
      "model_variants_precision_non_empty",
      sql`${table.precision} IS NULL OR length(btrim(${table.precision})) > 0`,
    ),
    check(
      "model_variants_context_tokens_positive",
      sql`${table.contextTokens} IS NULL OR ${table.contextTokens} > 0`,
    ),
  ],
);

export const benchmarks = pgTable(
  "benchmarks",
  {
    id: uuid("id").primaryKey(),
    name: text("name").notNull(),
    slug: text("slug").notNull().unique(),
    version: text("version").notNull(),
    metric: text("metric").notNull(),
    unit: text("unit").notNull(),
    higherIsBetter: boolean("higher_is_better").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    check("benchmarks_name_non_empty", sql`length(btrim(${table.name})) > 0`),
    check(
      "benchmarks_slug_format",
      sql`${table.slug} ~ ${sql.raw(`'${slugPattern}'`)}`,
    ),
    check(
      "benchmarks_version_non_empty",
      sql`length(btrim(${table.version})) > 0`,
    ),
    check(
      "benchmarks_metric_non_empty",
      sql`length(btrim(${table.metric})) > 0`,
    ),
    check("benchmarks_unit_non_empty", sql`length(btrim(${table.unit})) > 0`),
  ],
);

export const benchmarkResults = pgTable(
  "benchmark_results",
  {
    id: uuid("id").primaryKey(),
    benchmarkId: uuid("benchmark_id")
      .notNull()
      .references(() => benchmarks.id, { onDelete: "restrict" }),
    hardwareId: uuid("hardware_id")
      .notNull()
      .references(() => hardware.id, { onDelete: "restrict" }),
    variantId: uuid("variant_id").references(() => modelVariants.id, {
      onDelete: "restrict",
    }),
    value: doublePrecision("value").notNull(),
    scope: text("scope").notNull(),
    environment: jsonb("environment").$type<BenchmarkEnvironment>().notNull(),
    observedAt: timestamp("observed_at", { withTimezone: true }).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index("benchmark_results_benchmark_id_idx").on(table.benchmarkId),
    index("benchmark_results_hardware_id_idx").on(table.hardwareId),
    index("benchmark_results_variant_id_idx").on(table.variantId),
    index("benchmark_results_observed_at_idx").on(table.observedAt),
    check(
      "benchmark_results_value_finite",
      sql`${table.value} <> 'Infinity'::double precision AND ${table.value} <> '-Infinity'::double precision AND ${table.value} <> 'NaN'::double precision`,
    ),
    check(
      "benchmark_results_scope_non_empty",
      sql`length(btrim(${table.scope})) > 0`,
    ),
    check(
      "benchmark_results_environment_valid",
      sql`jsonb_typeof(${table.environment}) = 'object'
        AND coalesce(jsonb_typeof(${table.environment} -> 'os') = 'string' AND length(btrim(${table.environment} ->> 'os')) > 0, false)
        AND coalesce(jsonb_typeof(${table.environment} -> 'driver') = 'string' AND length(btrim(${table.environment} ->> 'driver')) > 0, false)
        AND coalesce(jsonb_typeof(${table.environment} -> 'runtime') = 'string' AND length(btrim(${table.environment} ->> 'runtime')) > 0, false)
        AND coalesce(jsonb_typeof(${table.environment} -> 'configuration') = 'string' AND length(btrim(${table.environment} ->> 'configuration')) > 0, false)`,
    ),
  ],
);

export const technologies = pgTable(
  "technologies",
  {
    id: uuid("id").primaryKey(),
    name: text("name").notNull(),
    slug: text("slug").notNull().unique(),
    category: text("category").notNull(),
    summary: text("summary").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    check("technologies_name_non_empty", sql`length(btrim(${table.name})) > 0`),
    check(
      "technologies_slug_format",
      sql`${table.slug} ~ ${sql.raw(`'${slugPattern}'`)}`,
    ),
    check(
      "technologies_category_non_empty",
      sql`length(btrim(${table.category})) > 0`,
    ),
    check(
      "technologies_summary_non_empty",
      sql`length(btrim(${table.summary})) > 0`,
    ),
  ],
);

export const articles = pgTable(
  "articles",
  {
    id: uuid("id").primaryKey(),
    title: text("title").notNull(),
    slug: text("slug").notNull().unique(),
    summary: text("summary").notNull(),
    body: text("body").notNull(),
    author: text("author").notNull(),
    publishedOn: date("published_on", { mode: "string" }).notNull(),
    technologyId: uuid("technology_id").references(() => technologies.id, {
      onDelete: "restrict",
    }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index("articles_technology_id_idx").on(table.technologyId),
    check("articles_title_non_empty", sql`length(btrim(${table.title})) > 0`),
    check(
      "articles_slug_format",
      sql`${table.slug} ~ ${sql.raw(`'${slugPattern}'`)}`,
    ),
    check(
      "articles_summary_non_empty",
      sql`length(btrim(${table.summary})) > 0`,
    ),
    check("articles_body_non_empty", sql`length(btrim(${table.body})) > 0`),
    check("articles_author_non_empty", sql`length(btrim(${table.author})) > 0`),
  ],
);

export const marketObservations = pgTable(
  "market_observations",
  {
    id: uuid("id").primaryKey(),
    title: text("title").notNull(),
    slug: text("slug").notNull().unique(),
    topic: text("topic").notNull(),
    summary: text("summary").notNull(),
    body: text("body").notNull(),
    analyst: text("analyst").notNull(),
    observedOn: date("observed_on", { mode: "string" }).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    check(
      "market_observations_title_non_empty",
      sql`length(btrim(${table.title})) > 0`,
    ),
    check(
      "market_observations_slug_format",
      sql`${table.slug} ~ ${sql.raw(`'${slugPattern}'`)}`,
    ),
    check(
      "market_observations_topic_non_empty",
      sql`length(btrim(${table.topic})) > 0`,
    ),
    check(
      "market_observations_summary_non_empty",
      sql`length(btrim(${table.summary})) > 0`,
    ),
    check(
      "market_observations_body_non_empty",
      sql`length(btrim(${table.body})) > 0`,
    ),
    check(
      "market_observations_analyst_non_empty",
      sql`length(btrim(${table.analyst})) > 0`,
    ),
  ],
);

export const dataSources = pgTable(
  "data_sources",
  {
    id: uuid("id").primaryKey(),
    kind: dataSourceKindEnum("kind").notNull(),
    publisher: text("publisher").notNull(),
    url: text("url").notNull(),
    retrievedAt: timestamp("retrieved_at", { withTimezone: true }).notNull(),
    locator: text("locator").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index("data_sources_kind_idx").on(table.kind),
    index("data_sources_retrieved_at_idx").on(table.retrievedAt),
    check(
      "data_sources_publisher_non_empty",
      sql`length(btrim(${table.publisher})) > 0`,
    ),
    check(
      "data_sources_url_http",
      sql`${table.url} ~* ${sql.raw(`'${httpUrlPattern}'`)}`,
    ),
    check(
      "data_sources_locator_non_empty",
      sql`length(btrim(${table.locator})) > 0`,
    ),
  ],
);

export const dataRevisions = pgTable(
  "data_revisions",
  {
    id: uuid("id").primaryKey(),
    entity: domainEntityEnum("entity").notNull(),
    recordId: uuid("record_id").notNull(),
    field: text("field").notNull(),
    value: bunJsonb("value").notNull(),
    sourceId: uuid("source_id")
      .notNull()
      .references(() => dataSources.id, { onDelete: "restrict" }),
    rawValue: text("raw_value").notNull(),
    rawUnit: text("raw_unit"),
    status: reviewStatusEnum("status").notNull().default("pending"),
    reviewerId: uuid("reviewer_id"),
    reviewedAt: timestamp("reviewed_at", { withTimezone: true }),
    rejectionReason: text("rejection_reason"),
    supersedesId: uuid("supersedes_id"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    unique("data_revisions_id_target_unique").on(
      table.id,
      table.entity,
      table.recordId,
      table.field,
    ),
    foreignKey({
      name: "data_revisions_supersedes_same_field_fk",
      columns: [table.supersedesId, table.entity, table.recordId, table.field],
      foreignColumns: [table.id, table.entity, table.recordId, table.field],
    }).onDelete("restrict"),
    index("data_revisions_target_idx").on(
      table.entity,
      table.recordId,
      table.field,
    ),
    index("data_revisions_source_id_idx").on(table.sourceId),
    index("data_revisions_status_idx").on(table.status),
    uniqueIndex("data_revisions_verified_root_unique")
      .on(table.entity, table.recordId, table.field)
      .where(
        sql`${table.status} = 'verified' AND ${table.supersedesId} IS NULL`,
      ),
    uniqueIndex("data_revisions_verified_supersedes_unique")
      .on(table.supersedesId)
      .where(
        sql`${table.status} = 'verified' AND ${table.supersedesId} IS NOT NULL`,
      ),
    check(
      "data_revisions_field_mutable",
      sql`length(btrim(${table.field})) > 0
        AND ${table.field} <> 'id'
        AND NOT (${table.entity} = 'gpuSpecs' AND ${table.field} = 'hardwareId')`,
    ),
    check(
      "data_revisions_raw_value_non_empty",
      sql`length(btrim(${table.rawValue})) > 0`,
    ),
    check(
      "data_revisions_raw_unit_non_empty",
      sql`${table.rawUnit} IS NULL OR length(btrim(${table.rawUnit})) > 0`,
    ),
    check(
      "data_revisions_no_self_supersede",
      sql`${table.supersedesId} IS NULL OR ${table.supersedesId} <> ${table.id}`,
    ),
    check(
      "data_revisions_review_state_valid",
      sql`(
        ${table.status} = 'pending'
        AND ${table.reviewerId} IS NULL
        AND ${table.reviewedAt} IS NULL
        AND ${table.rejectionReason} IS NULL
      ) OR (
        ${table.status} = 'verified'
        AND ${table.reviewerId} IS NOT NULL
        AND ${table.reviewedAt} IS NOT NULL
        AND ${table.rejectionReason} IS NULL
      ) OR (
        ${table.status} = 'rejected'
        AND ${table.reviewerId} IS NOT NULL
        AND ${table.reviewedAt} IS NOT NULL
        AND ${table.rejectionReason} IS NOT NULL
        AND length(btrim(${table.rejectionReason})) > 0
      )`,
    ),
  ],
);

export const contentSubmissions = pgTable(
  "content_submissions",
  {
    id: uuid("id").primaryKey(),
    idempotencyKey: text("idempotency_key").notNull(),
    entity: domainEntityEnum("entity").notNull(),
    recordId: uuid("record_id").notNull(),
    sourceId: uuid("source_id")
      .notNull()
      .references(() => dataSources.id, { onDelete: "restrict" }),
    requestHash: text("request_hash").notNull(),
    revisionIds: jsonb("revision_ids").$type<string[]>().notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    uniqueIndex("content_submissions_idempotency_key_unique").on(
      table.idempotencyKey,
    ),
    index("content_submissions_record_idx").on(table.entity, table.recordId),
    index("content_submissions_source_id_idx").on(table.sourceId),
    check(
      "content_submissions_idempotency_key_non_empty",
      sql`length(btrim(${table.idempotencyKey})) > 0`,
    ),
    check(
      "content_submissions_request_hash_sha256",
      sql`${table.requestHash} ~ '^[0-9a-f]{64}$'`,
    ),
    check(
      "content_submissions_revision_ids_non_empty",
      sql`jsonb_array_length(${table.revisionIds}) > 0`,
    ),
  ],
);

export const evidenceArtifacts = pgTable(
  "evidence_artifacts",
  {
    id: uuid("id").primaryKey(),
    revisionId: uuid("revision_id")
      .notNull()
      .references(() => dataRevisions.id, { onDelete: "cascade" }),
    storageKey: text("storage_key").notNull().unique(),
    sha256: text("sha256").notNull(),
    byteSize: bigint("byte_size", { mode: "number" }).notNull(),
    mediaType: text("media_type").notNull(),
    originalFilename: text("original_filename"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index("evidence_artifacts_revision_id_idx").on(table.revisionId),
    check(
      "evidence_artifacts_storage_key_non_empty",
      sql`length(btrim(${table.storageKey})) > 0`,
    ),
    check(
      "evidence_artifacts_sha256_format",
      sql`${table.sha256} ~ '^[0-9a-f]{64}$'`,
    ),
    check("evidence_artifacts_byte_size_positive", sql`${table.byteSize} > 0`),
    check(
      "evidence_artifacts_media_type_non_empty",
      sql`length(btrim(${table.mediaType})) > 0`,
    ),
    check(
      "evidence_artifacts_filename_non_empty",
      sql`${table.originalFilename} IS NULL OR length(btrim(${table.originalFilename})) > 0`,
    ),
  ],
);

export const jobRuns = pgTable(
  "job_runs",
  {
    id: uuid("id").primaryKey(),
    queue: text("queue").notNull(),
    jobId: text("job_id").notNull(),
    status: text("status").notNull().default("running"),
    attempt: integer("attempt").notNull().default(1),
    payload: jsonb("payload").$type<Record<string, unknown>>().notNull(),
    result: bunJsonb("result"),
    error: text("error"),
    startedAt: timestamp("started_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    finishedAt: timestamp("finished_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index("job_runs_queue_idx").on(table.queue),
    index("job_runs_status_idx").on(table.status),
    index("job_runs_started_at_idx").on(table.startedAt),
    check("job_runs_queue_non_empty", sql`length(btrim(${table.queue})) > 0`),
    check("job_runs_job_id_non_empty", sql`length(btrim(${table.jobId})) > 0`),
    check(
      "job_runs_status_valid",
      sql`${table.status} IN ('running', 'succeeded', 'failed')`,
    ),
    check("job_runs_attempt_positive", sql`${table.attempt} > 0`),
    check(
      "job_runs_failed_requires_error",
      sql`${table.status} <> 'failed' OR (${table.error} IS NOT NULL AND length(btrim(${table.error})) > 0)`,
    ),
    check(
      "job_runs_completed_requires_finished_at",
      sql`${table.status} = 'running' OR ${table.finishedAt} IS NOT NULL`,
    ),
  ],
);

export const revisionComments = pgTable(
  "revision_comments",
  {
    id: uuid("id").primaryKey(),
    revisionId: uuid("revision_id")
      .notNull()
      .references(() => dataRevisions.id, { onDelete: "cascade" }),
    authorId: uuid("author_id").notNull(),
    authorRole: text("author_role").notNull(),
    body: text("body").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index("revision_comments_revision_id_idx").on(table.revisionId),
    index("revision_comments_created_at_idx").on(table.createdAt),
    check(
      "revision_comments_author_role_valid",
      sql`${table.authorRole} IN ('submitter', 'reviewer', 'admin')`,
    ),
    check(
      "revision_comments_body_non_empty",
      sql`length(btrim(${table.body})) > 0 AND char_length(${table.body}) <= 4000`,
    ),
  ],
);

export const auditEvents = pgTable(
  "audit_events",
  {
    id: uuid("id").primaryKey(),
    actorId: uuid("actor_id").notNull(),
    actorRole: text("actor_role").notNull(),
    action: text("action").notNull(),
    targetType: text("target_type").notNull(),
    targetId: text("target_id").notNull(),
    summary: text("summary").notNull(),
    details: jsonb("details"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index("audit_events_created_at_idx").on(table.createdAt),
    index("audit_events_action_idx").on(table.action),
    index("audit_events_target_id_idx").on(table.targetId),
    check(
      "audit_events_actor_role_valid",
      sql`${table.actorRole} IN ('submitter', 'reviewer', 'admin')`,
    ),
    check(
      "audit_events_action_non_empty",
      sql`length(btrim(${table.action})) > 0`,
    ),
    check(
      "audit_events_target_type_non_empty",
      sql`length(btrim(${table.targetType})) > 0`,
    ),
    check(
      "audit_events_target_id_non_empty",
      sql`length(btrim(${table.targetId})) > 0`,
    ),
    check(
      "audit_events_summary_non_empty",
      sql`length(btrim(${table.summary})) > 0`,
    ),
  ],
);

export const semanticDocuments = pgTable(
  "semantic_documents",
  {
    id: text("id").primaryKey(),
    type: text("type").notNull(),
    recordId: uuid("record_id").notNull(),
    slug: text("slug").notNull(),
    title: text("title").notNull(),
    subtitle: text("subtitle").notNull(),
    summary: text("summary").notNull(),
    href: text("href").notNull(),
    embedding: vector("embedding", {
      dimensions: SEMANTIC_EMBEDDING_DIMENSIONS,
    }).notNull(),
    contentHash: text("content_hash").notNull(),
    embeddingModel: text("embedding_model").notNull(),
    embeddedAt: timestamp("embedded_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index("semantic_documents_type_idx").on(table.type),
    index("semantic_documents_record_id_idx").on(table.recordId),
    check(
      "semantic_documents_type_valid",
      sql`${table.type} IN ('hardware', 'aiModel', 'benchmark', 'technology', 'article', 'marketObservation')`,
    ),
    check(
      "semantic_documents_title_non_empty",
      sql`length(btrim(${table.title})) > 0`,
    ),
    check(
      "semantic_documents_content_hash_format",
      sql`${table.contentHash} ~ '^[0-9a-f]{64}$'`,
    ),
    check(
      "semantic_documents_embedding_model_non_empty",
      sql`length(btrim(${table.embeddingModel})) > 0`,
    ),
  ],
);

export const authUsers = pgTable(
  "auth_users",
  {
    id: uuid("id").primaryKey(),
    name: text("name").notNull(),
    email: text("email").notNull().unique(),
    emailVerified: boolean("email_verified").notNull().default(false),
    image: text("image"),
    role: actorRoleEnum("role").notNull().default("submitter"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    check("auth_users_name_non_empty", sql`length(btrim(${table.name})) > 0`),
    check("auth_users_email_non_empty", sql`length(btrim(${table.email})) > 0`),
  ],
);

export const authSessions = pgTable(
  "auth_sessions",
  {
    id: uuid("id").primaryKey(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    token: text("token").notNull().unique(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    ipAddress: text("ip_address"),
    userAgent: text("user_agent"),
    userId: uuid("user_id")
      .notNull()
      .references(() => authUsers.id, { onDelete: "cascade" }),
  },
  (table) => [index("auth_sessions_user_id_idx").on(table.userId)],
);

export const authAccounts = pgTable(
  "auth_accounts",
  {
    id: uuid("id").primaryKey(),
    accountId: text("account_id").notNull(),
    providerId: text("provider_id").notNull(),
    userId: uuid("user_id")
      .notNull()
      .references(() => authUsers.id, { onDelete: "cascade" }),
    accessToken: text("access_token"),
    refreshToken: text("refresh_token"),
    idToken: text("id_token"),
    accessTokenExpiresAt: timestamp("access_token_expires_at", {
      withTimezone: true,
    }),
    refreshTokenExpiresAt: timestamp("refresh_token_expires_at", {
      withTimezone: true,
    }),
    scope: text("scope"),
    password: text("password"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [index("auth_accounts_user_id_idx").on(table.userId)],
);

export const authVerifications = pgTable(
  "auth_verifications",
  {
    id: uuid("id").primaryKey(),
    identifier: text("identifier").notNull(),
    value: text("value").notNull(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [index("auth_verifications_identifier_idx").on(table.identifier)],
);

export const schema = {
  hardwareKindEnum,
  dataSourceKindEnum,
  domainEntityEnum,
  reviewStatusEnum,
  actorRoleEnum,
  manufacturers,
  architectures,
  hardware,
  gpuSpecs,
  aiModels,
  modelVariants,
  benchmarks,
  benchmarkResults,
  technologies,
  articles,
  marketObservations,
  dataSources,
  dataRevisions,
  contentSubmissions,
  evidenceArtifacts,
  jobRuns,
  revisionComments,
  auditEvents,
  semanticDocuments,
  authUsers,
  authSessions,
  authAccounts,
  authVerifications,
};
