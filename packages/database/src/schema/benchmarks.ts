import { sql } from "drizzle-orm";
import {
  boolean,
  check,
  doublePrecision,
  index,
  jsonb,
  pgTable,
  text,
  timestamp,
  uuid,
} from "drizzle-orm/pg-core";
import { hardware } from "./hardware";
import { modelVariants } from "./models";
import { type BenchmarkEnvironment, slugPattern } from "./shared";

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
