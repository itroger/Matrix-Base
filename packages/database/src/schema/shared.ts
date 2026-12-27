import { customType, pgEnum } from "drizzle-orm/pg-core";

export const SEMANTIC_EMBEDDING_DIMENSIONS = 768;

// Bun.SQL natively decodes PostgreSQL jsonb columns into JS values. Using
// Drizzle's default PgJsonb causes JSON.parse to run a second time on strings
// such as "5.0", corrupting them into numbers.
export const bunJsonb = customType<{ data: unknown; driverData: unknown }>({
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

export const hardwareKindEnum = pgEnum("hardware_kind", [
  "gpu",
  "cpu",
  "npu",
  "motherboard",
]);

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
  "cpuSpecs",
  "hardwarePartnerVariant",
  "motherboardSpecs",
  "hardwareDevice",
  "aiModel",
  "modelVariant",
  "benchmark",
  "benchmarkResult",
  "technology",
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

export const slugPattern = "^[a-z0-9]+(-[a-z0-9]+)*$";
export const httpUrlPattern = "^https?://";
