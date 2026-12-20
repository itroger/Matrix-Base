import { readdir, stat } from "node:fs/promises";
import { join, resolve } from "node:path";

const repoRoot = resolve(import.meta.dir, "..");
const MiB = 1024 * 1024;

async function requireFileSize(
  path: string,
  maxBytes: number,
): Promise<number> {
  const info = await stat(path).catch(() => null);
  if (!info) {
    throw new Error(
      `Missing build artifact: ${path}. Run bun run build first.`,
    );
  }
  if (info.size > maxBytes) {
    throw new Error(
      `${path} is ${(info.size / MiB).toFixed(2)} MiB, exceeding the ${(maxBytes / MiB).toFixed(2)} MiB budget`,
    );
  }
  return info.size;
}

async function listJsFiles(dir: string): Promise<string[]> {
  const files: string[] = [];
  const entries = await readdir(dir, { withFileTypes: true }).catch(() => []);
  for (const entry of entries) {
    const fullPath = join(dir, entry.name);
    if (entry.isDirectory()) {
      files.push(...(await listJsFiles(fullPath)));
    } else if (entry.isFile() && entry.name.endsWith(".js")) {
      files.push(fullPath);
    }
  }
  return files;
}

const apiBundle = resolve(repoRoot, "apps/api/dist/index.js");
const apiSize = await requireFileSize(apiBundle, 5.5 * MiB);

const webChunksDir = resolve(repoRoot, "apps/web/.next/static/chunks");
const chunkFiles = await listJsFiles(webChunksDir);
if (chunkFiles.length === 0) {
  throw new Error(
    "Missing web build chunks. Run bun run build before size:check.",
  );
}
let totalWebBytes = 0;
let largestWeb = { path: "", size: 0 };
for (const file of chunkFiles) {
  const info = await stat(file);
  totalWebBytes += info.size;
  if (info.size > largestWeb.size) {
    largestWeb = { path: file, size: info.size };
  }
}
if (largestWeb.size > 2 * MiB) {
  throw new Error(
    `Largest web chunk ${largestWeb.path.slice(repoRoot.length + 1)} is ${(largestWeb.size / MiB).toFixed(2)} MiB, exceeding the 2.00 MiB budget`,
  );
}
if (totalWebBytes > 4 * MiB) {
  throw new Error(
    `Total web JS chunks are ${(totalWebBytes / MiB).toFixed(2)} MiB, exceeding the 4.00 MiB budget`,
  );
}

console.log(
  JSON.stringify(
    {
      status: "ok",
      apiBundle: { path: "apps/api/dist/index.js", bytes: apiSize },
      web: {
        chunkCount: chunkFiles.length,
        totalBytes: totalWebBytes,
        largestChunk: {
          path: largestWeb.path.slice(repoRoot.length + 1),
          bytes: largestWeb.size,
        },
      },
    },
    null,
    2,
  ),
);
