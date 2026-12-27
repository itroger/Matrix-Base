/** Unified verification CLI: `bun run verify <name> [args...]`. */
import { resolve } from "node:path";

const ROOT = resolve(import.meta.dir, "..");

const TARGETS = {
  db: "packages/database/src/verify-storage.ts",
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
  for (const name of ALL_ORDER) {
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
