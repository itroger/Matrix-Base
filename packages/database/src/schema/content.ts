import { sql } from "drizzle-orm";
import {
  check,
  date,
  pgTable,
  text,
  timestamp,
  uuid,
} from "drizzle-orm/pg-core";
import { slugPattern } from "./shared";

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
