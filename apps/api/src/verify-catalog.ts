import assert from "node:assert/strict";
import {
  createDatabase,
  dataRevisions,
  eq,
  revisionEvidence,
  sql,
} from "@matrix-base/database";
import { syncCatalog } from "./catalog-sync";
import { createRevisionOperations } from "./services/catalog/revisions";

const database = createDatabase(Bun.env.DATABASE_URL ?? "");
const rollback = new Error("Roll back catalog verification fixtures");
const recordId = crypto.randomUUID();
const source = {
  id: crypto.randomUUID(),
  kind: "official" as const,
  publisher: "Fixture",
  url: "https://example.org",
  locator: "Specs",
  retrievedAt: "2025-01-01T00:00:00.000Z",
};
function claim(field: string, value: string) {
  return {
    id: crypto.randomUUID(),
    entity: "manufacturer" as const,
    recordId,
    field,
    value,
    rawValue: value,
    source,
  };
}
try {
  await database.db.transaction(async (tx) => {
    const name = claim("name", "Fixture");
    const slug = claim("slug", recordId);
    const extra = {
      ...name,
      id: crypto.randomUUID(),
      source: { ...source, id: crypto.randomUUID() },
    };
    const api = createRevisionOperations(tx, (fn) => tx.transaction(fn));
    await api.submitRevision(extra);
    await tx.execute(
      sql`UPDATE data_revisions SET created_at='2025-02-01T00:00:00.123456Z' WHERE id=${extra.id}`,
    );
    const inputs = [name, slug, extra];
    const first = await syncCatalog(tx, inputs, false, false);
    assert.equal(first.verifiedNow, 2);
    assert.equal(first.pendingToArchive, 1);
    assert.equal(first.linkedNow, 1);
    assert.equal(first.publishedCount, 1);
    const [link] = await tx
      .select()
      .from(revisionEvidence)
      .where(eq(revisionEvidence.claimId, extra.id));
    assert.equal(link?.sourceId, extra.source.id);
    assert.equal(link?.revisionId, name.id);
    const exact = await tx.execute(
      sql`SELECT 1 FROM revision_evidence WHERE claim_id=${extra.id} AND created_at='2025-02-01T00:00:00.123456Z'`,
    );
    assert.equal(exact.length, 1);
    await assert.rejects(api.submitRevision(extra), {
      code: "EVIDENCE_EXISTS",
    });
    const replay = await syncCatalog(tx, [extra, slug, name], false, false);
    assert.equal(replay.unchanged, 2);
    assert.equal(replay.linkedNow, 0);
    assert.equal(replay.publishedCount, 0);
    const replacement = claim("name", "Corrected");
    const conflict = await syncCatalog(
      tx,
      [...inputs, replacement],
      false,
      false,
    );
    assert.equal(conflict.conflicts.length, 1);
    assert.equal(conflict.verifiedNow, 0);
    const update = await syncCatalog(tx, [replacement, slug], false, false);
    assert.equal(update.changed, 1);
    const rows = await tx
      .select()
      .from(dataRevisions)
      .where(eq(dataRevisions.recordId, recordId));
    assert.equal(rows.length, 3);
    assert(rows.every((r) => r.status === "verified"));
    assert.equal(
      rows.find((r) => r.id === replacement.id)?.supersedesId,
      name.id,
    );
    throw rollback;
  });
} catch (error) {
  if (error !== rollback) throw error;
  console.log(
    "Catalog sync, evidence precision, replay, conflict and supersession OK (rolled back)",
  );
} finally {
  await database.close();
}
