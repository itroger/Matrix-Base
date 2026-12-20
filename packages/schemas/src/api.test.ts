import { expect, test } from "bun:test";
import { CreateRevisionRequest, ReviewDecisionRequest } from "./api";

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
