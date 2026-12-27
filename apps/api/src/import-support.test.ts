import { expect, test } from "bun:test";
import type { DataRevision } from "@matrix-base/schemas";
import { CreateRevisionRequest } from "@matrix-base/schemas";
import {
  buildSupersedingRevision,
  findVerifiedHead,
  revisionsEquivalent,
} from "./import-support";

const source = {
  id: "00000000-0000-4000-8000-000000000901",
  kind: "official" as const,
  publisher: "Fixture Corp",
  url: "https://example.org/specs",
  retrievedAt: "2026-01-10T00:00:00.000Z",
  locator: "Spec table",
};

function revision(
  overrides: Partial<DataRevision> & {
    id: string;
    value: unknown;
    review: DataRevision["review"];
  },
): DataRevision {
  return {
    entity: "gpuSpecs",
    recordId: "00000000-0000-4000-8000-000000000902",
    field: "boardPowerW",
    rawValue: "450",
    source,
    ...overrides,
  } as DataRevision;
}

test("findVerifiedHead returns the active verified chain head", () => {
  const root = revision({
    id: "00000000-0000-4000-8000-000000000911",
    value: 450,
    review: {
      status: "verified",
      reviewerId: "00000000-0000-4000-8000-000000000999",
      verifiedAt: "2026-01-11T00:00:00.000Z",
    },
  });
  const successor = revision({
    id: "00000000-0000-4000-8000-000000000912",
    value: 455,
    rawValue: "455",
    supersedesId: root.id,
    review: {
      status: "verified",
      reviewerId: "00000000-0000-4000-8000-000000000999",
      verifiedAt: "2026-01-12T00:00:00.000Z",
    },
  });
  const pending = revision({
    id: "00000000-0000-4000-8000-000000000913",
    value: 460,
    rawValue: "460",
    review: { status: "pending" },
  });
  expect(findVerifiedHead([root, successor, pending])?.id).toBe(successor.id);
});

test("revisionsEquivalent uses canonical JSON and raw claim metadata", () => {
  const left = revision({
    id: "00000000-0000-4000-8000-000000000921",
    value: { os: "Linux", driver: "570" },
    rawValue: "Linux",
    review: { status: "pending" },
  });
  const right = revision({
    id: "00000000-0000-4000-8000-000000000922",
    value: { driver: "570", os: "Linux" },
    rawValue: "Linux",
    review: {
      status: "verified",
      reviewerId: "00000000-0000-4000-8000-000000000999",
      verifiedAt: "2026-01-11T00:00:00.000Z",
    },
  });
  expect(revisionsEquivalent(left, right)).toBe(true);
  expect(revisionsEquivalent({ ...left, rawValue: "Linux 6" }, right)).toBe(
    false,
  );
});

test("buildSupersedingRevision creates a deterministic valid supersede payload", () => {
  const pending = revision({
    id: "00000000-0000-4000-8000-000000000931",
    value: 460,
    rawValue: "460",
    rawUnit: "W",
    review: { status: "pending" },
  });
  const head = revision({
    id: "00000000-0000-4000-8000-000000000932",
    value: 450,
    rawValue: "450",
    rawUnit: "W",
    review: {
      status: "verified",
      reviewerId: "00000000-0000-4000-8000-000000000999",
      verifiedAt: "2026-01-11T00:00:00.000Z",
    },
  });
  const payload = buildSupersedingRevision(pending, head);
  expect(payload.supersedesId).toBe(head.id);
  expect(payload.id).toBe(buildSupersedingRevision(pending, head).id);
  expect(payload.id).not.toBe(pending.id);
  expect(CreateRevisionRequest.safeParse(payload).success).toBe(true);
});
