import { expect, test } from "bun:test";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative, resolve } from "node:path";

const REPO_ROOT = resolve(import.meta.dir, "../../../..");

const FORBIDDEN_PACKAGES = [
  "ai",
  "@ai-sdk/openai",
  "@earendil-works/pi-ai",
  "@earendil-works/pi-agent-core",
  "openai",
  "@anthropic-ai/sdk",
  "@google/genai",
  "@google/generative-ai",
];

const FORBIDDEN_ENV_VARS = [
  "OPENAI_API_KEY",
  "OPENAI_BASE_URL",
  "ANTHROPIC_API_KEY",
  "GEMINI_API_KEY",
  "GOOGLE_GENERATIVE_AI_API_KEY",
  "AI_API_KEY",
  "AI_EMBEDDING_API_KEY",
  "AI_PROVIDER",
  "AI_BASE_URL",
];

const SOURCE_EXTENSIONS = new Set([".ts", ".tsx", ".js", ".jsx", ".mjs"]);

function collectManifestPaths(): string[] {
  const manifests = [join(REPO_ROOT, "package.json")];
  for (const group of ["apps", "packages"]) {
    const groupDir = join(REPO_ROOT, group);
    for (const entry of readdirSync(groupDir)) {
      const candidate = join(groupDir, entry, "package.json");
      try {
        if (statSync(candidate).isFile()) {
          manifests.push(candidate);
        }
      } catch {
        // Ignore directories without a package.json
      }
    }
  }
  return manifests;
}

function collectSourceFiles(dir: string, out: string[] = []): string[] {
  for (const entry of readdirSync(dir)) {
    if (
      entry === "node_modules" ||
      entry === ".next" ||
      entry === "dist" ||
      entry === "generated"
    ) {
      continue;
    }
    const full = join(dir, entry);
    const info = statSync(full);
    if (info.isDirectory()) {
      collectSourceFiles(full, out);
      continue;
    }
    const ext = full.slice(full.lastIndexOf("."));
    if (!SOURCE_EXTENSIONS.has(ext)) continue;
    if (full.endsWith(".test.ts") || full.endsWith(".test.tsx")) continue;
    out.push(full);
  }
  return out;
}

test("Matrix-Base manifests and bun.lock do not depend on direct AI SDKs or vendor SDKs", () => {
  for (const manifestPath of collectManifestPaths()) {
    const manifest = JSON.parse(readFileSync(manifestPath, "utf8")) as {
      dependencies?: Record<string, string>;
      devDependencies?: Record<string, string>;
      peerDependencies?: Record<string, string>;
      optionalDependencies?: Record<string, string>;
    };
    const deps = {
      ...manifest.dependencies,
      ...manifest.devDependencies,
      ...manifest.peerDependencies,
      ...manifest.optionalDependencies,
    };
    for (const name of Object.keys(deps)) {
      expect(
        FORBIDDEN_PACKAGES.includes(name) || name.startsWith("@ai-sdk/"),
        `${relative(REPO_ROOT, manifestPath)} must not depend on ${name}`,
      ).toBe(false);
    }
  }

  const lock = Bun.JSONC.parse(
    readFileSync(join(REPO_ROOT, "bun.lock"), "utf8"),
  ) as { packages?: Record<string, unknown> };
  const lockedPackages = Object.keys(lock.packages ?? {});
  for (const name of lockedPackages) {
    expect(
      FORBIDDEN_PACKAGES.includes(name) || name.startsWith("@ai-sdk/"),
      `bun.lock must not contain ${name}`,
    ).toBe(false);
  }
});

test("Matrix-Base runtime sources, scripts, and .env.example contain no AI SDK imports or legacy provider env reads", () => {
  const files = [
    ...collectSourceFiles(join(REPO_ROOT, "apps")),
    ...collectSourceFiles(join(REPO_ROOT, "packages")),
    ...collectSourceFiles(join(REPO_ROOT, "scripts")),
    join(REPO_ROOT, ".env.example"),
  ];
  const importPattern =
    /(?:from|import\s*\(|require\s*\()\s*["'](?:ai|@ai-sdk\/[^"']+|@earendil-works\/pi-ai[^"']*|openai|@anthropic-ai\/sdk|@google\/genai|@google\/generative-ai)["']/;
  for (const filePath of files) {
    const rel = relative(REPO_ROOT, filePath);
    const content = readFileSync(filePath, "utf8");
    expect(importPattern.test(content), `${rel} must not import AI SDKs`).toBe(
      false,
    );
    for (const envVar of FORBIDDEN_ENV_VARS) {
      const pattern =
        rel === "apps/api/src/services/ai-config.ts"
          ? new RegExp(
              `(?:Bun|process)\\.env\\.${envVar}\\b|\\benv\\.${envVar}\\b`,
            )
          : new RegExp(`\\b${envVar}\\b`);
      expect(
        pattern.test(content),
        `${rel} must not reference legacy env var ${envVar}`,
      ).toBe(false);
    }
  }
});
