import {
  and,
  type Database,
  dataRevisions,
  dataSources,
  eq,
  revisionEvidence,
  sql,
} from "@matrix-base/database";
import {
  CreateRevisionRequest,
  type DataRevision,
  type DomainEntityName,
} from "@matrix-base/schemas";
import { findVerifiedHead, revisionsEquivalent } from "./import-support";
import { createPublisher } from "./services/catalog/publisher";
import { createRevisionOperations } from "./services/catalog/revisions";
import { type TxRunner, toDomainRevision } from "./services/catalog/shared";

const order: Record<DomainEntityName, number> = {
  manufacturer: 10,
  architecture: 20,
  hardware: 30,
  gpuSpecs: 40,
  cpuSpecs: 40,
  motherboardSpecs: 40,
  hardwareDevice: 50,
  hardwarePartnerVariant: 50,
  aiModel: 60,
  modelVariant: 70,
  benchmark: 80,
  technology: 80,
  marketObservation: 90,
  benchmarkResult: 90,
};
type Claim = CreateRevisionRequest & { id: string };
function key(r: CreateRevisionRequest) {
  return `${r.entity}:${r.recordId}:${r.field}`;
}
function sameSource(a: Claim["source"], b: Claim["source"]) {
  return (
    a.kind === b.kind &&
    a.publisher === b.publisher &&
    a.url === b.url &&
    a.locator === b.locator &&
    Date.parse(a.retrievedAt) === Date.parse(b.retrievedAt)
  );
}

export async function syncCatalog(
  db: Pick<Database, "transaction">,
  inputs: CreateRevisionRequest[],
  dryRun: boolean,
  fullCatalog: boolean,
) {
  const claims = inputs.map((input) => {
    const claim = CreateRevisionRequest.parse(input);
    if (!claim.id || claim.supersedesId)
      throw new Error(
        "Expected deterministic manifest claim without predecessor",
      );
    return { ...claim, id: claim.id };
  });
  return db.transaction(async (tx) => {
    if (dryRun)
      await tx.execute(
        sql`SET TRANSACTION ISOLATION LEVEL REPEATABLE READ, READ ONLY`,
      );
    else
      await tx.execute(
        sql`LOCK TABLE data_sources, data_revisions, revision_evidence IN SHARE ROW EXCLUSIVE MODE`,
      );
    const sources = new Map(
      (await tx.select().from(dataSources)).map((s) => [s.id, s]),
    );
    const rows = await tx.select().from(dataRevisions);
    const stored = new Map<string, DataRevision>();
    const evidence = new Map(
      (await tx.select().from(revisionEvidence)).map((e) => [e.claimId, e]),
    );
    const history = new Map<string, DataRevision[]>();
    const referenced = new Set(rows.map((r) => r.supersedesId));
    for (const row of rows) {
      const source = sources.get(row.sourceId);
      if (!source) throw new Error("Revision source missing");
      const rev = toDomainRevision(row, source);
      stored.set(row.id, rev);
      const k = key(rev);
      const list = history.get(k) ?? [];
      list.push(rev);
      history.set(k, list);
    }
    const heads = new Map<string, DataRevision>();
    for (const [k, list] of history) {
      const head = findVerifiedHead(list);
      if (head) heads.set(k, head);
    }
    const snapshots = new Map<string, Claim["source"]>();
    const ids = new Map<string, Claim>();
    const fields = new Map<string, Claim>();
    const conflicts: string[] = [];
    const duplicates: string[] = [];
    const additional: { claim: Claim; revisionId: string }[] = [];
    const verify: Claim[] = [];
    let unchanged = 0,
      changed = 0,
      added = 0;
    for (const claim of claims) {
      const { id, source } = claim;
      const k = key(claim);
      const prior = ids.get(id);
      if (prior) {
        duplicates.push(id);
        if (
          key(prior) !== k ||
          !revisionsEquivalent(prior, claim) ||
          prior.source.id !== source.id ||
          !sameSource(prior.source, source)
        )
          conflicts.push(id);
        continue;
      }
      ids.set(id, claim);
      const snapshot = snapshots.get(source.id);
      const persisted = sources.get(source.id);
      if (
        (snapshot && !sameSource(snapshot, source)) ||
        (persisted &&
          !sameSource(
            { ...persisted, retrievedAt: persisted.retrievedAt.toISOString() },
            source,
          )) ||
        Date.parse(source.retrievedAt) > Date.now()
      ) {
        conflicts.push(`Source snapshot: ${source.id}`);
        continue;
      }
      snapshots.set(source.id, source);
      const previous = fields.get(k);
      if (previous && !revisionsEquivalent(claim, previous)) {
        conflicts.push(`Conflicting manifest values: ${k}`);
        continue;
      }
      const head = heads.get(k);
      const linked = evidence.get(id);
      const existing = stored.get(id);
      if (
        (existing &&
          (existing.review.status === "rejected" ||
            key(existing) !== k ||
            existing.source.id !== source.id ||
            !revisionsEquivalent(existing, claim) ||
            (existing.review.status === "verified" &&
              existing.id !== head?.id) ||
            (existing.review.status === "pending" &&
              (existing.supersedesId || referenced.has(id))))) ||
        (linked &&
          (existing ||
            !head ||
            linked.revisionId !== head.id ||
            linked.sourceId !== source.id ||
            !revisionsEquivalent(head, claim)))
      ) {
        conflicts.push(`Claim identity or review conflict: ${id}`);
        continue;
      }
      const target =
        previous ?? (head && revisionsEquivalent(head, claim) ? head : claim);
      fields.set(k, target);
      if (!previous && target.id === head?.id) unchanged++;
      if (target.id !== id) {
        if (!linked) additional.push({ claim, revisionId: target.id });
      } else if (!previous && head?.id !== id) {
        if (head) changed++;
        else added++;
        verify.push({ ...claim, ...(head ? { supersedesId: head.id } : {}) });
      }
    }
    const report = {
      sources: snapshots.size,
      added,
      changed,
      unchanged,
      duplicateRevisionIds: duplicates.length,
      evidenceToLink: additional.length,
      pendingToArchive: additional.filter((a) => stored.has(a.claim.id)).length,
      orphanedFields: fullCatalog
        ? [...heads.keys()].filter((k) => !fields.has(k))
        : null,
      conflicts,
      verifiedNow: 0,
      linkedNow: 0,
      publishedCount: 0,
    };
    if (dryRun || conflicts.length) return report;
    const runTx: TxRunner = (fn) => fn(tx);
    const service = createRevisionOperations(tx, runTx);
    const publisher = createPublisher(runTx);
    for (const claim of verify) {
      if (!stored.has(claim.id)) await service.submitRevision(claim);
      else if (claim.supersedesId)
        await tx
          .update(dataRevisions)
          .set({ supersedesId: claim.supersedesId })
          .where(eq(dataRevisions.id, claim.id));
      await service.reviewRevision(
        claim.id,
        { decision: "verify" },
        { role: "reviewer", actorId: "00000000-0000-4000-8000-000000002002" },
      );
      report.verifiedNow++;
    }
    for (const { claim, revisionId } of additional) {
      const { source, id } = claim;
      if (!sources.has(source.id)) {
        await tx
          .insert(dataSources)
          .values({ ...source, retrievedAt: new Date(source.retrievedAt) })
          .onConflictDoNothing();
      }
      await tx.insert(revisionEvidence).values({
        claimId: id,
        sourceId: source.id,
        revisionId,
        // Keep PostgreSQL microseconds intact when moving an existing claim.
        createdAt: stored.has(id)
          ? sql`(SELECT created_at FROM data_revisions WHERE id = ${id})`
          : sql`now()`,
      });
      if (stored.has(id))
        await tx
          .delete(dataRevisions)
          .where(
            and(eq(dataRevisions.id, id), eq(dataRevisions.status, "pending")),
          );
      report.linkedNow++;
    }
    const targets = new Map(
      verify.map((c) => [`${c.entity}:${c.recordId}`, c]),
    );
    for (const { entity, recordId } of [...targets.values()].sort(
      (a, b) => order[a.entity] - order[b.entity],
    )) {
      await publisher.publishRecord(entity, recordId);
      report.publishedCount++;
    }
    return report;
  });
}
