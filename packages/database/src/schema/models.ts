import { sql } from "drizzle-orm";
import {
  bigint,
  boolean,
  check,
  date,
  index,
  pgTable,
  text,
  timestamp,
  uuid,
} from "drizzle-orm/pg-core";
import { slugPattern } from "./shared";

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
    releasedAt: date("released_at", { mode: "string" }),
    openSource: boolean("open_source"),
    architecture: text("architecture"),
    inputModalities: text("input_modalities").array(),
    outputModalities: text("output_modalities").array(),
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
    check(
      "model_variants_architecture_valid",
      sql`${table.architecture} IS NULL OR ${table.architecture} IN ('MoE', 'Dense')`,
    ),
    check(
      "model_variants_input_modalities_valid",
      sql`${table.inputModalities} IS NULL OR (cardinality(${table.inputModalities}) > 0 AND ${table.inputModalities} <@ ARRAY['text', 'image', 'audio', 'video', '3d']::text[])`,
    ),
    check(
      "model_variants_output_modalities_valid",
      sql`${table.outputModalities} IS NULL OR (cardinality(${table.outputModalities}) > 0 AND ${table.outputModalities} <@ ARRAY['text', 'image', 'audio', 'video', '3d']::text[])`,
    ),
  ],
);
