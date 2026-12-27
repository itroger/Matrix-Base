import { expect, test } from "bun:test";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";

const webRoot = resolve(import.meta.dir, "..");

function collectSourceFiles(directory: string): string[] {
  const files: string[] = [];
  for (const entry of readdirSync(directory, { withFileTypes: true })) {
    if (
      entry.name === ".next" ||
      entry.name === "node_modules" ||
      entry.name === "generated"
    ) {
      continue;
    }
    const fullPath = join(directory, entry.name);
    if (entry.isDirectory()) {
      files.push(...collectSourceFiles(fullPath));
    } else if (
      /\.(ts|tsx)$/.test(entry.name) &&
      !entry.name.endsWith(".test.ts") &&
      !entry.name.endsWith(".test.tsx")
    ) {
      files.push(fullPath);
    }
  }
  return files;
}

test("frontend does not maintain shadow business databases or virtual seed ids", () => {
  for (const removed of [
    "lib/model-topic-catalog.ts",
    "lib/asus-motherboards.ts",
    "lib/apple-silicon-devices.ts",
  ]) {
    expect(
      existsSync(resolve(webRoot, removed)),
      `${removed} must stay removed`,
    ).toBe(false);
  }

  const forbidden = [
    "MODEL_TOPIC_CATALOG",
    "SeedModel",
    "SeedVariant",
    "seed-model-",
    "seed-variant-",
    "ASUS_MOTHERBOARDS",
    "APPLE_CHIP_DEVICES",
    "APPLE_CPU_CORE_BREAKDOWN",
  ];
  const violations: string[] = [];
  for (const file of collectSourceFiles(webRoot)) {
    if (file.endsWith("governance.test.ts")) continue;
    const source = readFileSync(file, "utf8");
    for (const pattern of forbidden) {
      if (source.includes(pattern)) {
        violations.push(`${file}: ${pattern}`);
      }
    }
  }
  expect(violations).toEqual([]);
});
