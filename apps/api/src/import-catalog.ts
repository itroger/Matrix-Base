import { readdir } from "node:fs/promises";
import { resolve } from "node:path";
import { createDatabase } from "@matrix-base/database";
import { type ManifestBundle, readManifestFile } from "@matrix-base/ingestion";
import { syncCatalog } from "./catalog-sync";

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

const options = parseArgs(process.argv.slice(2));
const files = await collectJsonFiles(options.manifestsDir);
const bundles = (
  await Promise.all(files.map((path) => readManifestFile(path)))
).filter((bundle) => !options.kinds.size || options.kinds.has(bundle.kind));
if (!bundles.length) throw new Error("No matching manifests");
const database = createDatabase(Bun.env.DATABASE_URL ?? "");
try {
  const report = await syncCatalog(
    database.db,
    bundles.flatMap((b) => b.revisions),
    options.dryRun,
    options.kinds.size === 0,
  );
  const output = {
    dryRun: options.dryRun,
    manifests: bundles.length,
    ...summarizeBundles(bundles),
    ...report,
  };
  console.log(JSON.stringify(output, null, options.json ? undefined : 2));
  if (report.conflicts.length) process.exitCode = 1;
} finally {
  await database.close();
}
