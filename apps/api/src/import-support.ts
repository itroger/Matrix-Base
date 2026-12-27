import { canonicalJsonDumps, deterministicUuid } from "@matrix-base/ingestion";
import type { CreateRevisionRequest, DataRevision } from "@matrix-base/schemas";

export function findVerifiedHead(
  revisions: readonly DataRevision[],
): DataRevision | undefined {
  const verified = revisions.filter(
    (revision) => revision.review.status === "verified",
  );
  const superseded = new Set<string>();
  for (const revision of verified) {
    if (revision.supersedesId) superseded.add(revision.supersedesId);
  }
  return verified.find((revision) => !superseded.has(revision.id));
}

export function revisionsEquivalent(
  pending: DataRevision,
  head: DataRevision,
): boolean {
  return (
    canonicalJsonDumps(pending.value) === canonicalJsonDumps(head.value) &&
    pending.rawValue === head.rawValue &&
    (pending.rawUnit ?? null) === (head.rawUnit ?? null)
  );
}

export function buildSupersedingRevision(
  pending: DataRevision,
  head: DataRevision,
): CreateRevisionRequest {
  return {
    id: deterministicUuid("revision", `${pending.id}|supersedes|${head.id}`),
    entity: pending.entity,
    recordId: pending.recordId,
    field: pending.field,
    value: pending.value,
    source: pending.source,
    rawValue: pending.rawValue,
    ...(pending.rawUnit !== undefined ? { rawUnit: pending.rawUnit } : {}),
    supersedesId: head.id,
  };
}
