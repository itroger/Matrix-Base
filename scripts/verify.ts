/** Unified verification CLI: `bun run verify <name> [args...]`. */
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";

const ROOT = resolve(import.meta.dir, "..");

function readDotEnv(): Record<string, string> {
  const path = resolve(ROOT, ".env");
  if (!existsSync(path)) return {};
  const values: Record<string, string> = {};
  for (const line of readFileSync(path, "utf8").split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const index = trimmed.indexOf("=");
    if (index <= 0) continue;
    const key = trimmed.slice(0, index).trim();
    let value = trimmed.slice(index + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    values[key] = value;
  }
  return values;
}

const TARGETS = {
  db: "packages/database/src/verify-storage.ts",
  catalog: "apps/api/src/verify-catalog.ts",
  api: "apps/api/src/verify-api.ts",
  auth: "apps/api/src/verify-auth.ts",
  search: "apps/api/src/verify-search.ts",
  semantic: "apps/api/src/verify-semantic.ts",
  content: "apps/api/src/verify-content.ts",
  jobs: "apps/api/src/verify-jobs.ts",
  status: "apps/api/src/verify-status.ts",
  observability: "apps/api/src/verify-observability.ts",
  stream: "apps/api/src/verify-streaming.ts",
  gateway: "apps/api/src/verify-gateway-contract.ts",
  data: "apps/api/src/audit-data.ts",
} as const;

type VerifyName = keyof typeof TARGETS;

const ALL_ORDER: VerifyName[] = [
  "db",
  "catalog",
  "api",
  "auth",
  "search",
  "semantic",
  "content",
  "jobs",
  "status",
  "observability",
  "stream",
];

const REQUIRES_MEILI: ReadonlySet<VerifyName> = new Set([
  "search",
  "semantic",
  "content",
  "jobs",
]);

function runTarget(name: string, extraArgs: string[]): number {
  if (!(name in TARGETS)) {
    console.error(
      `Unknown verification target: ${name}. Expected one of: ${Object.keys(TARGETS).join(", ")}, all`,
    );
    return 1;
  }
  const script = TARGETS[name as VerifyName];
  const result = Bun.spawnSync(
    ["bun", "--env-file=.env", resolve(ROOT, script), ...extraArgs],
    {
      cwd: ROOT,
      stdin: "inherit",
      stdout: "inherit",
      stderr: "inherit",
    },
  );
  return result.exitCode ?? 1;
}

const args = process.argv.slice(2);
const target = args[0];
if (!target) {
  console.error(
    `Usage: bun run verify <${Object.keys(TARGETS).join("|")}|all> [args...]`,
  );
  process.exit(1);
}

if (target === "all") {
  const env = { ...readDotEnv(), ...process.env };
  const meiliConfigured = Boolean(env.MEILI_URL?.trim());
  for (const name of ALL_ORDER) {
    if (!meiliConfigured && REQUIRES_MEILI.has(name)) {
      console.log(
        `\n=== verify ${name} (skipped: MEILI_URL is not configured) ===`,
      );
      continue;
    }
    console.log(`\n=== verify ${name} ===`);
    const code = runTarget(name, []);
    if (code !== 0) {
      console.error(`verify ${name} failed with exit code ${code}`);
      process.exit(code);
    }
  }
  process.exit(0);
}

process.exit(runTarget(target, args.slice(1)));
