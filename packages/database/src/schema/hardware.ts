import { sql } from "drizzle-orm";
import {
  bigint,
  check,
  date,
  doublePrecision,
  foreignKey,
  index,
  integer,
  pgTable,
  text,
  timestamp,
  unique,
  uuid,
} from "drizzle-orm/pg-core";
import { hardwareKindEnum, httpUrlPattern, slugPattern } from "./shared";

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
    productFamily: text("product_family"),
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
    cpuCoreBreakdown: text("cpu_core_breakdown"),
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
      "gpu_specs_cpu_core_breakdown_non_empty",
      sql`${table.cpuCoreBreakdown} IS NULL OR length(btrim(${table.cpuCoreBreakdown})) > 0`,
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

export const motherboardSpecs = pgTable(
  "motherboard_specs",
  {
    hardwareId: uuid("hardware_id").primaryKey(),
    hardwareKind: hardwareKindEnum("hardware_kind")
      .notNull()
      .default("motherboard"),
    platform: text("platform").notNull(),
    series: text("series").notNull(),
    chipset: text("chipset").notNull(),
    socket: text("socket").notNull(),
    formFactor: text("form_factor").notNull(),
    memory: text("memory").notNull(),
    m2Slots: integer("m2_slots").notNull(),
    networking: text("networking").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    foreignKey({
      name: "motherboard_specs_hardware_motherboard_fk",
      columns: [table.hardwareId, table.hardwareKind],
      foreignColumns: [hardware.id, hardware.kind],
    })
      .onDelete("cascade")
      .onUpdate("restrict"),
    check(
      "motherboard_specs_hardware_kind_is_motherboard",
      sql`${table.hardwareKind} = 'motherboard'`,
    ),
    check(
      "motherboard_specs_platform_valid",
      sql`${table.platform} IN ('Intel', 'AMD')`,
    ),
    check(
      "motherboard_specs_series_non_empty",
      sql`length(btrim(${table.series})) > 0`,
    ),
    check(
      "motherboard_specs_chipset_non_empty",
      sql`length(btrim(${table.chipset})) > 0`,
    ),
    check(
      "motherboard_specs_socket_non_empty",
      sql`length(btrim(${table.socket})) > 0`,
    ),
    check(
      "motherboard_specs_form_factor_non_empty",
      sql`length(btrim(${table.formFactor})) > 0`,
    ),
    check(
      "motherboard_specs_memory_non_empty",
      sql`length(btrim(${table.memory})) > 0`,
    ),
    check("motherboard_specs_m2_slots_positive", sql`${table.m2Slots} > 0`),
    check(
      "motherboard_specs_networking_non_empty",
      sql`length(btrim(${table.networking})) > 0`,
    ),
  ],
);

export const hardwareDevices = pgTable(
  "hardware_devices",
  {
    id: uuid("id").primaryKey(),
    hardwareId: uuid("hardware_id")
      .notNull()
      .references(() => hardware.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    slug: text("slug").notNull().unique(),
    category: text("category").notNull(),
    sortOrder: integer("sort_order").notNull().default(0),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index("hardware_devices_hardware_id_idx").on(table.hardwareId),
    unique("hardware_devices_hardware_name_unique").on(
      table.hardwareId,
      table.name,
    ),
    check(
      "hardware_devices_name_non_empty",
      sql`length(btrim(${table.name})) > 0`,
    ),
    check(
      "hardware_devices_slug_format",
      sql`${table.slug} ~ ${sql.raw(`'${slugPattern}'`)}`,
    ),
    check(
      "hardware_devices_category_non_empty",
      sql`length(btrim(${table.category})) > 0`,
    ),
  ],
);
