import { expect, test } from "bun:test";
import {
  CreateRevisionRequest,
  ReviewDecisionRequest,
  SearchQuery,
  SearchResponse,
} from "./api";

const id = () => crypto.randomUUID();
const baseRequest = {
  entity: "gpuSpecs",
  recordId: id(),
  field: "boardPowerW",
  value: 250,
  rawValue: "250",
  rawUnit: "W",
  source: {
    id: id(),
    kind: "official",
    publisher: "Fixture",
    url: "https://example.org/spec",
    retrievedAt: "2026-01-01T00:00:00Z",
    locator: "Power",
  },
};

test("CreateRevisionRequest rejects client-supplied review or status fields", () => {
  expect(CreateRevisionRequest.safeParse(baseRequest).success).toBe(true);
  expect(
    CreateRevisionRequest.safeParse({
      ...baseRequest,
      status: "verified",
    }).success,
  ).toBe(false);
  expect(
    CreateRevisionRequest.safeParse({
      ...baseRequest,
      review: {
        status: "verified",
        reviewerId: id(),
        verifiedAt: "2026-01-02T00:00:00Z",
      },
    }).success,
  ).toBe(false);
});

test("SearchQuery trims terms, coerces pagination, and rejects invalid filters", () => {
  expect(SearchQuery.parse({ q: "  rtx 4090  " })).toEqual({
    q: "rtx 4090",
    limit: 20,
    offset: 0,
  });
  expect(
    SearchQuery.parse({
      q: "llama",
      type: "aiModel",
      limit: "5",
      offset: "10",
    }),
  ).toEqual({ q: "llama", type: "aiModel", limit: 5, offset: 10 });
  expect(SearchQuery.parse({ q: "hbm", type: "technology" }).type).toBe(
    "technology",
  );
  expect(SearchQuery.safeParse({ q: "hbm", type: "article" }).success).toBe(
    false,
  );
  expect(SearchQuery.safeParse({ q: "hbm", type: "benchmark" }).success).toBe(
    false,
  );
  expect(SearchQuery.safeParse({ q: "   " }).success).toBe(false);
  expect(SearchQuery.safeParse({ q: "rtx", type: "cpu" }).success).toBe(false);
  expect(SearchQuery.safeParse({ q: "rtx", limit: "100" }).success).toBe(false);
  expect(SearchQuery.safeParse({ q: "rtx", offset: "-1" }).success).toBe(false);
});

test("SearchResponse enforces strict published record metadata", () => {
  const valid = {
    query: "rtx",
    items: [
      {
        type: "hardware",
        recordId: id(),
        slug: "fixture-gpu",
        title: "Fixture GPU",
        subtitle: "Fixture Corp · Fixture Arch",
        summary: "24 GiB GDDR6X",
        href: "/hardware/fixture-gpu",
      },
    ],
    total: 1,
    limit: 20,
    offset: 0,
  };
  expect(SearchResponse.safeParse(valid).success).toBe(true);
  expect(
    SearchResponse.safeParse({
      ...valid,
      items: [{ ...valid.items[0], extra: true }],
    }).success,
  ).toBe(false);
});

test("ReviewDecisionRequest requires a reason on rejection and forbids reviewerId in body", () => {
  expect(ReviewDecisionRequest.safeParse({ decision: "verify" }).success).toBe(
    true,
  );
  expect(
    ReviewDecisionRequest.safeParse({
      decision: "verify",
      reviewerId: id(),
    }).success,
  ).toBe(false);
  expect(ReviewDecisionRequest.safeParse({ decision: "reject" }).success).toBe(
    false,
  );
  expect(
    ReviewDecisionRequest.safeParse({
      decision: "reject",
      reason: "Conflicting source",
    }).success,
  ).toBe(true);
});
