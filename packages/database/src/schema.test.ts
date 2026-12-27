import { expect, test } from "bun:test";
import { getTableColumns, getTableName } from "drizzle-orm";
import {
  actorRoleEnum,
  aiModels,
  architectures,
  authAccounts,
  authSessions,
  authUsers,
  authVerifications,
  benchmarkResults,
  benchmarks,
  dataRevisions,
  dataSourceKindEnum,
  dataSources,
  domainEntityEnum,
  gpuSpecs,
  hardware,
  hardwareDevices,
  hardwareKindEnum,
  jobRuns,
  manufacturers,
  marketObservations,
  modelVariants,
  motherboardSpecs,
  reviewStatusEnum,
  revisionEvidence,
  SEMANTIC_EMBEDDING_DIMENSIONS,
  schema,
  semanticDocuments,
  technologies,
} from "./schema";

test("exports all domain tables and enums with expected SQL names", () => {
  const tableNames = [
    manufacturers,
    architectures,
    hardware,
    gpuSpecs,
    motherboardSpecs,
    hardwareDevices,
    aiModels,
    modelVariants,
    benchmarks,
    benchmarkResults,
    technologies,
    marketObservations,
    dataSources,
    dataRevisions,
    revisionEvidence,
  ].map((table) => getTableName(table));

  expect(tableNames).toEqual([
    "manufacturers",
    "architectures",
    "hardware",
    "gpu_specs",
    "motherboard_specs",
    "hardware_devices",
    "ai_models",
    "model_variants",
    "benchmarks",
    "benchmark_results",
    "technologies",
    "market_observations",
    "data_sources",
    "data_revisions",
    "revision_evidence",
  ]);

  expect(hardwareKindEnum.enumValues).toEqual([
    "gpu",
    "cpu",
    "npu",
    "motherboard",
  ]);
  expect(dataSourceKindEnum.enumValues).toEqual([
    "official",
    "independent",
    "aggregator",
    "community",
  ]);
  expect(domainEntityEnum.enumValues).toEqual([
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
  expect(reviewStatusEnum.enumValues).toEqual([
    "pending",
    "verified",
    "rejected",
  ]);
  expect(actorRoleEnum.enumValues).toEqual(["submitter", "reviewer", "admin"]);
  expect(
    [authUsers, authSessions, authAccounts, authVerifications].map((t) =>
      getTableName(t),
    ),
  ).toEqual([
    "auth_users",
    "auth_sessions",
    "auth_accounts",
    "auth_verifications",
  ]);
  expect(Object.keys(schema)).toHaveLength(28);
});

test("uses 64-bit integer columns for byte capacities and model parameter counts", () => {
  expect(getTableColumns(gpuSpecs).memoryBytes.dataType).toBe("number");
  expect(getTableColumns(gpuSpecs).memoryBytes.columnType).toBe("PgBigInt53");
  expect(getTableColumns(modelVariants).parameters.columnType).toBe(
    "PgBigInt53",
  );
  expect(getTableColumns(modelVariants).contextTokens.columnType).toBe(
    "PgBigInt53",
  );
});

test("gpu_specs primary key is hardware_id and enforces GPU hardware kind", () => {
  const columns = getTableColumns(gpuSpecs);
  expect(columns.hardwareId.primary).toBe(true);
  expect(columns.hardwareKind.default).toBe("gpu");
});

test("semantic_documents uses configured 768-dimension vector column", () => {
  expect(SEMANTIC_EMBEDDING_DIMENSIONS).toBe(768);
  expect(getTableName(semanticDocuments)).toBe("semantic_documents");
  expect(getTableColumns(semanticDocuments).embedding.getSQLType()).toBe(
    "vector(768)",
  );
});

test("data_revisions.value and job_runs.result preserve JSON scalar strings without double-parsing", () => {
  for (const column of [
    getTableColumns(dataRevisions).value,
    getTableColumns(jobRuns).result,
  ]) {
    expect(column.getSQLType()).toBe("jsonb");
    expect(column.mapFromDriverValue("5.0")).toBe("5.0");
    expect(column.mapFromDriverValue("true")).toBe("true");
    expect(column.mapFromDriverValue(5)).toBe(5);
  }
});
