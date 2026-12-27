import assert from "node:assert/strict";
import { readdir } from "node:fs/promises";
import { resolve } from "node:path";
import { createDatabase } from "@matrix-base/database";
import {
  type IngestionResult,
  type ManifestBundle,
  readManifestFile,
  submitBundle,
} from "@matrix-base/ingestion";
import { DataRevision, RevisionListResponse } from "@matrix-base/schemas";
import { createApp } from "./app";
import { createBearerActorResolver } from "./auth";
import {
  buildSupersedingRevision,
  findVerifiedHead,
  revisionsEquivalent,
} from "./import-support";
import { createCatalogService } from "./services/catalog-service";

interface CliOptions {
  dryRun: boolean;
  json: boolean;
  kinds: Set<string>;
  manifestsDir: string;
}

function parseArgs(argv: string[]): CliOptions {
  const options: CliOptions = {
    dryRun: false,
    json: false,
    kinds: new Set(),
    manifestsDir: resolve(import.meta.dir, "../../../data/manifests"),
  };
  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    if (!arg) continue;
    if (arg === "--dry-run") {
      options.dryRun = true;
    } else if (arg === "--json") {
      options.json = true;
    } else if (arg.startsWith("--kind=")) {
      for (const kind of arg.slice("--kind=".length).split(",")) {
        if (kind.trim()) options.kinds.add(kind.trim());
      }
    } else if (arg === "--kind") {
      const value = argv[index + 1];
      if (!value) throw new Error("--kind requires a value");
      for (const kind of value.split(",")) {
        if (kind.trim()) options.kinds.add(kind.trim());
      }
      index += 1;
    } else if (arg.startsWith("--manifests-dir=")) {
      options.manifestsDir = resolve(arg.slice("--manifests-dir=".length));
    } else if (arg.startsWith("--")) {
      throw new Error(`Unknown option: ${arg}`);
    }
  }
  return options;
}

async function collectJsonFiles(directory: string): Promise<string[]> {
  const entries = await readdir(directory, { withFileTypes: true });
  const files: string[] = [];
  for (const entry of entries.sort((a, b) => a.name.localeCompare(b.name))) {
    const fullPath = resolve(directory, entry.name);
    if (entry.isDirectory()) {
      files.push(...(await collectJsonFiles(fullPath)));
    } else if (entry.isFile() && entry.name.endsWith(".json")) {
      files.push(fullPath);
    }
  }
  return files;
}

function summarizeBundles(bundles: ManifestBundle[]) {
  const byKind: Record<string, number> = {};
  const byEntity: Record<string, number> = {};
  let revisionCount = 0;
  for (const bundle of bundles) {
    byKind[bundle.kind] = (byKind[bundle.kind] ?? 0) + 1;
    revisionCount += bundle.revisions.length;
    for (const revision of bundle.revisions) {
      byEntity[revision.entity] = (byEntity[revision.entity] ?? 0) + 1;
    }
  }
  return { byKind, byEntity, revisionCount };
}

function duplicateRevisionIds(bundles: ManifestBundle[]): string[] {
  const seen = new Set<string>();
  const duplicates = new Set<string>();
  for (const bundle of bundles) {
    for (const revision of bundle.revisions) {
      if (!revision.id) continue;
      if (seen.has(revision.id)) duplicates.add(revision.id);
      seen.add(revision.id);
    }
  }
  return [...duplicates];
}

type PublishTarget = {
  entity: string;
  recordId: string;
};

const PUBLISH_ORDER: Record<string, number> = {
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

function publishTargets(bundle: ManifestBundle): PublishTarget[] {
  const ids = bundle.ids as unknown as Record<string, unknown>;
  if (bundle.kind === "hardwareDevice") {
    const deviceIds = ids.deviceIds as string[];
    return deviceIds.map((recordId) => ({
      entity: "hardwareDevice",
      recordId,
    }));
  }
  switch (bundle.kind) {
    case "manufacturer":
      return [
        { entity: "manufacturer", recordId: ids.manufacturerId as string },
      ];
    case "architecture":
      return [
        { entity: "architecture", recordId: ids.architectureId as string },
      ];
    case "gpu":
      return [
        { entity: "manufacturer", recordId: ids.manufacturerId as string },
        { entity: "architecture", recordId: ids.architectureId as string },
        { entity: "hardware", recordId: ids.hardwareId as string },
        { entity: "gpuSpecs", recordId: ids.hardwareId as string },
      ];
    case "cpu":
      return [
        { entity: "manufacturer", recordId: ids.manufacturerId as string },
        { entity: "architecture", recordId: ids.architectureId as string },
        { entity: "hardware", recordId: ids.hardwareId as string },
        { entity: "cpuSpecs", recordId: ids.hardwareId as string },
      ];
    case "motherboard":
      return [
        { entity: "manufacturer", recordId: ids.manufacturerId as string },
        { entity: "hardware", recordId: ids.hardwareId as string },
        { entity: "motherboardSpecs", recordId: ids.hardwareId as string },
      ];
    case "hardwarePartnerVariant":
      return [
        {
          entity: "hardwarePartnerVariant",
          recordId: ids.variantId as string,
        },
      ];
    case "model":
      return [
        { entity: "aiModel", recordId: ids.aiModelId as string },
        ...(ids.variantIds as string[]).map((recordId) => ({
          entity: "modelVariant",
          recordId,
        })),
      ];
    case "benchmark":
      return [
        { entity: "benchmark", recordId: ids.benchmarkId as string },
        ...(ids.resultIds as string[]).map((recordId) => ({
          entity: "benchmarkResult",
          recordId,
        })),
      ];
    case "technology":
      return [{ entity: "technology", recordId: ids.technologyId as string }];
    case "marketObservation":
      return [
        {
          entity: "marketObservation",
          recordId: ids.observationId as string,
        },
      ];
    default:
      return [];
  }
}

const options = parseArgs(process.argv.slice(2));
const manifestPaths = await collectJsonFiles(options.manifestsDir);
if (manifestPaths.length === 0) {
  throw new Error(`No manifest JSON files found under ${options.manifestsDir}`);
}

const parsed = await Promise.all(
  manifestPaths.map(async (path) => ({
    path,
    bundle: await readManifestFile(path),
  })),
);
const selected = parsed.filter(
  ({ bundle }) => options.kinds.size === 0 || options.kinds.has(bundle.kind),
);
if (selected.length === 0) {
  throw new Error("No manifests matched the requested --kind filter");
}
const bundles = selected.map((item) => item.bundle);
const summary = summarizeBundles(bundles);
const duplicateIds = duplicateRevisionIds(bundles);

if (options.dryRun) {
  const report = {
    dryRun: true,
    manifests: selected.length,
    ...summary,
    duplicateRevisionIds: duplicateIds.length,
    sources: new Set(
      bundles.flatMap((bundle) =>
        bundle.revisions.map((revision) => revision.source.id),
      ),
    ).size,
  };
  if (options.json) {
    console.log(JSON.stringify(report, null, 2));
  } else {
    console.log(
      [
        `Dry run: ${report.manifests} manifests, ${report.revisionCount} revisions, ${report.sources} sources`,
        `Kinds: ${Object.entries(report.byKind)
          .map(([kind, count]) => `${kind}=${count}`)
          .join(", ")}`,
        `Entities: ${Object.entries(report.byEntity)
          .map(([entity, count]) => `${entity}=${count}`)
          .join(", ")}`,
        `Duplicate revision IDs: ${report.duplicateRevisionIds}`,
      ].join("\n"),
    );
  }
  process.exit(0);
}

const connectionString = Bun.env.DATABASE_URL ?? "";
if (!connectionString) {
  throw new Error("DATABASE_URL is required for catalog import");
}

const submitterToken = "catalog-import-submitter-token-0001";
const reviewerToken = "catalog-import-reviewer-token-0002";
const submitterActorId = "00000000-0000-4000-8000-000000002001";
const reviewerActorId = "00000000-0000-4000-8000-000000002002";

const database = createDatabase(connectionString);
const app = createApp(database.ready, {
  catalog: createCatalogService(database.db),
  rateLimit: { enabled: false },
  resolveActor: createBearerActorResolver(
    JSON.stringify({
      [submitterToken]: { actorId: submitterActorId, role: "submitter" },
      [reviewerToken]: { actorId: reviewerActorId, role: "reviewer" },
    }),
  ),
});
const server = Bun.serve({
  hostname: "127.0.0.1",
  port: 0,
  fetch: app.fetch,
});
const apiUrl = server.url.origin;

let verifiedNow = 0;
let alreadyVerified = 0;
let skippedForExistingField = 0;
let supersededNow = 0;
let publishedCount = 0;

try {
  const results: IngestionResult[] = [];
  for (const bundle of bundles) {
    results.push(
      (await submitBundle(bundle, {
        apiUrl,
        token: submitterToken,
      })) as IngestionResult,
    );
  }

  const revisionIds = new Set(results.flatMap((result) => result.revisionIds));
  for (const revisionId of revisionIds) {
    const getRes = await fetch(`${apiUrl}/api/v1/revisions/${revisionId}`, {
      headers: { authorization: `Bearer ${reviewerToken}` },
    });
    assert.equal(getRes.status, 200, `Failed loading revision ${revisionId}`);
    const pendingRevision = DataRevision.parse(await getRes.json());
    if (pendingRevision.review.status === "verified") {
      alreadyVerified += 1;
      continue;
    }
    assert.equal(
      pendingRevision.review.status,
      "pending",
      `Unexpected status ${pendingRevision.review.status} for revision ${revisionId}`,
    );
    const existingRes = await fetch(
      `${apiUrl}/api/v1/revisions?${new URLSearchParams({
        entity: pendingRevision.entity,
        recordId: pendingRevision.recordId,
        field: pendingRevision.field,
        status: "verified",
      }).toString()}`,
      { headers: { authorization: `Bearer ${reviewerToken}` } },
    );
    assert.equal(
      existingRes.status,
      200,
      `Failed checking existing verified revision for ${pendingRevision.entity}.${pendingRevision.field}`,
    );
    const existing = RevisionListResponse.parse(await existingRes.json());
    const head = findVerifiedHead(existing.items);
    let targetRevision = pendingRevision;
    if (head) {
      if (revisionsEquivalent(pendingRevision, head)) {
        skippedForExistingField += 1;
        continue;
      }
      const payload = buildSupersedingRevision(pendingRevision, head);
      const createRes = await fetch(`${apiUrl}/api/v1/revisions`, {
        method: "POST",
        headers: {
          authorization: `Bearer ${submitterToken}`,
          "content-type": "application/json",
        },
        body: JSON.stringify(payload),
      });
      assert.ok(
        createRes.status === 201 || createRes.status === 409,
        `Failed creating superseding revision for ${pendingRevision.entity}.${pendingRevision.field}: ${createRes.status} ${await createRes.text()}`,
      );
      const targetRes = await fetch(
        `${apiUrl}/api/v1/revisions/${payload.id}`,
        { headers: { authorization: `Bearer ${reviewerToken}` } },
      );
      assert.equal(
        targetRes.status,
        200,
        `Failed loading superseding revision ${payload.id}`,
      );
      targetRevision = DataRevision.parse(await targetRes.json());
      if (targetRevision.review.status === "verified") {
        alreadyVerified += 1;
        continue;
      }
      assert.equal(
        targetRevision.review.status,
        "pending",
        `Unexpected superseding revision status ${targetRevision.review.status} for ${payload.id}`,
      );
      supersededNow += 1;
    }
    const reviewRes = await fetch(
      `${apiUrl}/api/v1/revisions/${targetRevision.id}/review`,
      {
        method: "POST",
        headers: {
          authorization: `Bearer ${reviewerToken}`,
          "content-type": "application/json",
        },
        body: JSON.stringify({ decision: "verify" }),
      },
    );
    assert.equal(
      reviewRes.status,
      200,
      `Failed verifying revision ${targetRevision.id}: ${await reviewRes.text()}`,
    );
    verifiedNow += 1;
  }

  const targets = new Map<string, PublishTarget>();
  for (const bundle of bundles) {
    for (const target of publishTargets(bundle)) {
      targets.set(`${target.entity}:${target.recordId}`, target);
    }
  }
  const orderedTargets = [...targets.values()].sort((left, right) => {
    const rank =
      (PUBLISH_ORDER[left.entity] ?? 999) -
      (PUBLISH_ORDER[right.entity] ?? 999);
    if (rank !== 0) return rank;
    return left.entity.localeCompare(right.entity);
  });
  for (const target of orderedTargets) {
    const publishRes = await fetch(`${apiUrl}/api/v1/publish`, {
      method: "POST",
      headers: {
        authorization: `Bearer ${reviewerToken}`,
        "content-type": "application/json",
      },
      body: JSON.stringify({
        entity: target.entity,
        recordId: target.recordId,
      }),
    });
    assert.equal(
      publishRes.status,
      200,
      `Failed publishing ${target.entity}/${target.recordId}: ${await publishRes.text()}`,
    );
    publishedCount += 1;
  }

  console.log(
    JSON.stringify(
      {
        manifests: selected.length,
        ...summary,
        verifiedNow,
        alreadyVerified,
        skippedForExistingField,
        supersededNow,
        publishedCount,
      },
      null,
      2,
    ),
  );
} finally {
  server.stop(true);
  await database.close();
}
