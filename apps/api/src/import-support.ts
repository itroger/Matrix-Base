import { canonicalJsonDumps } from "@matrix-base/ingestion";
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
  pending: CreateRevisionRequest,
  head: CreateRevisionRequest,
): boolean {
  return (
    canonicalJsonDumps(pending.value) === canonicalJsonDumps(head.value) &&
    pending.rawValue === head.rawValue &&
    (pending.rawUnit ?? null) === (head.rawUnit ?? null)
  );
}
