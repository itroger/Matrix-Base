import { expect, test } from "bun:test";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { ServiceError } from "../errors";
import { createLocalEvidenceStore } from "./evidence-service";

test("local evidence store writes, reads, deletes and rejects escaping keys", async () => {
  const root = await mkdtemp(join(tmpdir(), "matrixbase-evidence-test-"));
  try {
    const store = createLocalEvidenceStore(root);
    const key = "evidence/revision-1/artifact-1";
    const bytes = new Uint8Array([1, 2, 3, 4]);
    await store.put(key, bytes, { contentType: "application/octet-stream" });
    expect(await store.get(key)).toEqual(bytes);
    expect(await store.get("evidence/missing")).toBeNull();

    await store.delete(key);
    expect(await store.get(key)).toBeNull();
    // Deleting an already-deleted object is idempotent.
    await store.delete(key);

    const escaped = await store
      .get("../outside")
      .catch((error: unknown) => error);
    expect(escaped).toBeInstanceOf(ServiceError);
    expect((escaped as ServiceError).code).toBe("INVALID_STORAGE_KEY");
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});
