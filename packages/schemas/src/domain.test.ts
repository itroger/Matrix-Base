import { expect, test } from "bun:test";
import {
  BenchmarkResult,
  DataRevision,
  GpuSpecs,
  MarketObservation,
  Technology,
} from "./domain";

const id = () => crypto.randomUUID();
const revision = {
  id: id(),
  entity: "gpuSpecs",
  recordId: id(),
  field: "boardPowerW",
  value: 200,
  rawValue: "200",
  rawUnit: "W",
  source: {
    id: id(),
    kind: "official",
    url: "https://example.org/spec",
    publisher: "Fixture",
    locator: "Power",
    retrievedAt: "2026-01-01T00:00:00Z",
  },
  review: {
    status: "verified",
    reviewerId: id(),
    verifiedAt: "2026-01-02T00:00:00Z",
  },
};
test("field evidence is typed and cannot edit record identity", () => {
  expect(DataRevision.safeParse(revision).success).toBe(true);
  for (const change of [
    { field: "unknown" },
    { field: "hardwareId", value: id() },
    { value: -1 },
    { value: "200" },
    { source: undefined },
    { supersedesId: revision.id },
  ])
    expect(DataRevision.safeParse({ ...revision, ...change }).success).toBe(
      false,
    );
});
test("reviews require attribution, chronology and a rejection reason", () => {
  for (const review of [
    { status: "verified" },
    { ...revision.review, verifiedAt: "2025-01-01T00:00:00Z" },
    {
      status: "rejected",
      reviewerId: id(),
      rejectedAt: revision.review.verifiedAt,
    },
  ])
    expect(DataRevision.safeParse({ ...revision, review }).success).toBe(false);
  expect(
    DataRevision.safeParse({ ...revision, review: { status: "pending" } })
      .success,
  ).toBe(true);
});
test("content domains require non-empty summaries, slugs, and ISO dates", () => {
  const technology = {
    id: id(),
    name: "High Bandwidth Memory",
    slug: "high-bandwidth-memory",
    category: "Memory",
    summary: "Stacked DRAM standard for high-throughput accelerators.",
  };
  expect(Technology.safeParse(technology).success).toBe(true);
  expect(Technology.safeParse({ ...technology, summary: "   " }).success).toBe(
    false,
  );

  const observation = {
    id: id(),
    title: "Accelerator Memory Pricing",
    slug: "accelerator-memory-pricing",
    topic: "AI accelerators",
    summary: "Dated analyst note on memory supply.",
    body: "- Observation one\n- Observation two",
    analyst: "Matrix-Base Analyst",
    observedOn: "2026-02-03",
  };
  expect(MarketObservation.safeParse(observation).success).toBe(true);
  expect(
    MarketObservation.safeParse({ ...observation, analyst: "" }).success,
  ).toBe(false);

  const summaryRevision = {
    ...revision,
    entity: "technology",
    recordId: technology.id,
    field: "summary",
    value: technology.summary,
    rawValue: technology.summary,
  };
  expect(DataRevision.safeParse(summaryRevision).success).toBe(true);
  expect(
    DataRevision.safeParse({ ...summaryRevision, field: "unknown" }).success,
  ).toBe(false);
});

test("GPU capacity is integral and benchmark environment is mandatory", () => {
  const specs = {
    hardwareId: id(),
    architectureId: id(),
    memoryBytes: 1024,
    memoryType: "fixture",
  };
  expect(GpuSpecs.safeParse(specs).success).toBe(true);
  expect(GpuSpecs.safeParse({ ...specs, memoryBytes: 1.5 }).success).toBe(
    false,
  );
  const result = {
    id: id(),
    hardwareId: id(),
    benchmarkId: id(),
    value: 0,
    scope: "fixture",
    observedAt: revision.source.retrievedAt,
  };
  expect(BenchmarkResult.safeParse(result).success).toBe(false);
  expect(
    BenchmarkResult.safeParse({
      ...result,
      environment: { os: "a", driver: "b", runtime: "c", configuration: "d" },
    }).success,
  ).toBe(true);
});
