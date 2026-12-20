import type { Dirent } from "node:fs";
import { readdir } from "node:fs/promises";
import { resolve, sep } from "node:path";
import type {
  JobDefinition,
  ScheduledJobDefinition,
} from "./services/job-queue";
import type { SearchIndexer } from "./services/search-service";
import type { SemanticIndexer } from "./services/semantic-service";

const repoRoot = resolve(import.meta.dir, "../../..");
const manifestsRoot = resolve(repoRoot, "services/ingestion/manifests");

async function collectJsonFiles(directory: string): Promise<string[]> {
  let entries: Dirent[];
  try {
    entries = await readdir(directory, { withFileTypes: true });
  } catch (error) {
    if (
      typeof error === "object" &&
      error !== null &&
      "code" in error &&
      error.code === "ENOENT"
    ) {
      return [];
    }
    throw error;
  }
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

async function resolveManifestPaths(
  payload: Record<string, unknown>,
): Promise<string[]> {
  if (payload.manifests === undefined) {
    return collectJsonFiles(manifestsRoot);
  }
  if (
    !Array.isArray(payload.manifests) ||
    payload.manifests.some((item) => typeof item !== "string")
  ) {
    throw new Error(
      "ingestion-submit payload.manifests must be an array of manifest paths",
    );
  }
  return payload.manifests.map((item) => {
    const absolute = resolve(repoRoot, item as string);
    if (
      absolute !== manifestsRoot &&
      !absolute.startsWith(`${manifestsRoot}${sep}`)
    ) {
      throw new Error(
        `Manifest path escapes the ingestion manifests directory: ${item as string}`,
      );
    }
    return absolute;
  });
}

export async function runIngestionSubmit(
  payload: Record<string, unknown>,
): Promise<Record<string, unknown>> {
  const manifestPaths = await resolveManifestPaths(payload);
  if (manifestPaths.length === 0) {
    throw new Error("No ingestion manifest JSON files were found");
  }
  const token = Bun.env.INGESTION_TOKEN?.trim();
  if (!token) {
    throw new Error("INGESTION_TOKEN is required for ingestion-submit jobs");
  }
  const apiUrl = Bun.env.API_BASE_URL ?? "http://127.0.0.1:4000";
  const proc = Bun.spawn(
    [
      "python3",
      "-m",
      "matrixbase_ingestion",
      "submit",
      ...manifestPaths,
      "--api-url",
      apiUrl,
    ],
    {
      cwd: repoRoot,
      env: {
        ...Bun.env,
        PYTHONPATH: resolve(repoRoot, "services/ingestion/src"),
        INGESTION_TOKEN: token,
        NO_PROXY: "127.0.0.1,localhost",
        no_proxy: "127.0.0.1,localhost",
      },
      stdout: "pipe",
      stderr: "pipe",
    },
  );
  const [stdout, stderr, exitCode] = await Promise.all([
    new Response(proc.stdout).text(),
    new Response(proc.stderr).text(),
    proc.exited,
  ]);
  if (exitCode !== 0) {
    throw new Error(
      `Python ingestion failed (exit ${exitCode}): ${(stderr || stdout).slice(0, 1000)}`,
    );
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(stdout);
  } catch {
    return {
      submittedFiles: manifestPaths.length,
      stdout: stdout.slice(0, 2000),
    };
  }
  const bundles = Array.isArray(parsed) ? parsed : [parsed];
  let revisionCount = 0;
  for (const bundle of bundles) {
    if (
      typeof bundle === "object" &&
      bundle !== null &&
      "revisionIds" in bundle &&
      Array.isArray(bundle.revisionIds)
    ) {
      revisionCount += bundle.revisionIds.length;
    }
  }
  return {
    submittedFiles: manifestPaths.length,
    bundles: bundles.length,
    revisionCount,
  };
}

export function createProductionJobs(options: {
  searchIndex?: SearchIndexer;
  semanticIndex?: SemanticIndexer;
}): JobDefinition[] {
  return [
    {
      name: "search-reindex",
      options: {
        retryLimit: 2,
        retryDelay: 5,
        retryBackoff: true,
        expireInSeconds: 120,
      },
      async handler() {
        if (!options.searchIndex) {
          throw new Error(
            "Search index is not configured (MEILI_URL and DATABASE_URL required)",
          );
        }
        return options.searchIndex.reindex();
      },
    },
    {
      name: "semantic-reindex",
      options: {
        retryLimit: 2,
        retryDelay: 10,
        retryBackoff: true,
        expireInSeconds: 300,
      },
      async handler() {
        if (!options.semanticIndex) {
          throw new Error("Semantic search index is not configured");
        }
        return options.semanticIndex.reindex();
      },
    },
    {
      name: "ingestion-submit",
      options: {
        retryLimit: 2,
        retryDelay: 30,
        retryBackoff: true,
        expireInSeconds: 300,
      },
      async handler(job) {
        return runIngestionSubmit(job.data);
      },
    },
  ];
}

export function createProductionSchedules(options: {
  searchEnabled: boolean;
  semanticEnabled?: boolean;
}): ScheduledJobDefinition[] {
  const schedules: ScheduledJobDefinition[] = [];
  const searchCron = Bun.env.JOBS_SEARCH_REINDEX_CRON ?? "0 */6 * * *";
  if (options.searchEnabled && searchCron && searchCron !== "off") {
    schedules.push({ queue: "search-reindex", cron: searchCron });
  }
  const semanticCron = Bun.env.JOBS_SEMANTIC_REINDEX_CRON ?? "15 */6 * * *";
  if (options.semanticEnabled && semanticCron && semanticCron !== "off") {
    schedules.push({ queue: "semantic-reindex", cron: semanticCron });
  }
  const ingestionCron = Bun.env.JOBS_INGESTION_CRON;
  if (ingestionCron && ingestionCron !== "off") {
    schedules.push({ queue: "ingestion-submit", cron: ingestionCron });
  }
  return schedules;
}
