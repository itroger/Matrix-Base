import { expect, test } from "bun:test";
import { BenchmarkResult, DataRevision, GpuSpecs } from "./domain";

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
