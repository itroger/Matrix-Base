import { mkdir, readFile, unlink, writeFile } from "node:fs/promises";
import { dirname, resolve, sep } from "node:path";
import {
  type Database,
  dataRevisions,
  desc,
  eq,
  evidenceArtifacts,
} from "@matrixbase/database";
import type { EvidenceArtifact } from "@matrixbase/schemas";
import { S3Client } from "bun";
import { ServiceError } from "../errors";

export interface EvidenceStore {
  put(
    key: string,
    bytes: Uint8Array,
    options: { contentType: string },
  ): Promise<void>;
  get(key: string): Promise<Uint8Array | null>;
  delete(key: string): Promise<void>;
}

export interface EvidenceService {
  upload(
    revisionId: string,
    input: { bytes: Uint8Array; mediaType: string; filename?: string },
  ): Promise<EvidenceArtifact>;
  listByRevision(revisionId: string): Promise<EvidenceArtifact[]>;
  get(artifactId: string): Promise<{
    artifact: EvidenceArtifact;
    bytes: Uint8Array;
  }>;
}

type EvidenceArtifactRow = typeof evidenceArtifacts.$inferSelect;

function toDomainArtifact(row: EvidenceArtifactRow): EvidenceArtifact {
  return {
    id: row.id,
    revisionId: row.revisionId,
    sha256: row.sha256,
    byteSize: row.byteSize,
    mediaType: row.mediaType,
    ...(row.originalFilename !== null
      ? { originalFilename: row.originalFilename }
      : {}),
    createdAt: row.createdAt.toISOString(),
  };
}

function resolveSafePath(rootDir: string, key: string): string {
  const root = resolve(rootDir);
  const target = resolve(root, key);
  if (target !== root && !target.startsWith(`${root}${sep}`)) {
    throw new ServiceError(
      400,
      "INVALID_STORAGE_KEY",
      "Evidence storage key resolves outside the storage root",
    );
  }
  return target;
}

export function createLocalEvidenceStore(rootDir: string): EvidenceStore {
  return {
    async put(key, bytes) {
      const path = resolveSafePath(rootDir, key);
      await mkdir(dirname(path), { recursive: true });
      await writeFile(path, bytes);
    },
    async get(key) {
      const path = resolveSafePath(rootDir, key);
      try {
        return new Uint8Array(await readFile(path));
      } catch (error) {
        if (
          typeof error === "object" &&
          error !== null &&
          "code" in error &&
          error.code === "ENOENT"
        ) {
          return null;
        }
        throw error;
      }
    },
    async delete(key) {
      const path = resolveSafePath(rootDir, key);
      try {
        await unlink(path);
      } catch (error) {
        if (
          typeof error === "object" &&
          error !== null &&
          "code" in error &&
          error.code === "ENOENT"
        ) {
          return;
        }
        throw error;
      }
    },
  };
}

export function createS3EvidenceStore(options: {
  endpoint: string;
  bucket: string;
  region?: string;
  accessKeyId?: string;
  secretAccessKey?: string;
}): EvidenceStore {
  const client = new S3Client({
    endpoint: options.endpoint,
    bucket: options.bucket,
    ...(options.region ? { region: options.region } : {}),
    ...(options.accessKeyId ? { accessKeyId: options.accessKeyId } : {}),
    ...(options.secretAccessKey
      ? { secretAccessKey: options.secretAccessKey }
      : {}),
  });

  return {
    async put(key, bytes, { contentType }) {
      await client.write(key, bytes, {
        bucket: options.bucket,
        type: contentType,
      });
    },
    async get(key) {
      const file = client.file(key, { bucket: options.bucket });
      if (!(await file.exists())) return null;
      return new Uint8Array(await file.arrayBuffer());
    },
    async delete(key) {
      await client.delete(key, { bucket: options.bucket });
    },
  };
}

const SHA256_PATTERN = /^[0-9a-f]{64}$/;
const CONTROL_CHARS = /[\r\n\0]/;

export function createEvidenceService(options: {
  db: Database;
  store: EvidenceStore;
  maxBytes?: number;
}): EvidenceService {
  const { db, store } = options;
  const maxBytes = options.maxBytes ?? 5 * 1024 * 1024;

  async function withStorage<T>(operation: () => Promise<T>): Promise<T> {
    try {
      return await operation();
    } catch (error) {
      if (error instanceof ServiceError) throw error;
      throw new ServiceError(
        503,
        "EVIDENCE_STORAGE_UNAVAILABLE",
        "Evidence object storage is currently unavailable",
      );
    }
  }

  return {
    async upload(revisionId, input) {
      const mediaType = input.mediaType.trim();
      if (!mediaType || mediaType.length > 200) {
        throw new ServiceError(
          400,
          "VALIDATION_ERROR",
          "Evidence media type must be a non-empty content type",
        );
      }
      let filename: string | undefined;
      if (input.filename !== undefined) {
        const trimmed = input.filename.trim();
        if (!trimmed || trimmed.length > 255 || CONTROL_CHARS.test(trimmed)) {
          throw new ServiceError(
            400,
            "VALIDATION_ERROR",
            "Evidence filename must be 1-255 characters without control characters",
          );
        }
        filename = trimmed;
      }
      if (input.bytes.byteLength === 0) {
        throw new ServiceError(
          400,
          "VALIDATION_ERROR",
          "Evidence payload must not be empty",
        );
      }
      if (input.bytes.byteLength > maxBytes) {
        throw new ServiceError(
          413,
          "EVIDENCE_TOO_LARGE",
          `Evidence payload exceeds the ${maxBytes} byte limit`,
        );
      }

      const [revision] = await db
        .select({ id: dataRevisions.id })
        .from(dataRevisions)
        .where(eq(dataRevisions.id, revisionId));
      if (!revision) {
        throw new ServiceError(404, "REVISION_NOT_FOUND", "Revision not found");
      }

      const sha256 = new Bun.CryptoHasher("sha256")
        .update(input.bytes)
        .digest("hex");
      if (!SHA256_PATTERN.test(sha256)) {
        throw new ServiceError(
          503,
          "HASH_FAILED",
          "Failed to hash evidence payload",
        );
      }
      const artifactId = crypto.randomUUID();
      const storageKey = `evidence/${revisionId}/${artifactId}`;
      await withStorage(() =>
        store.put(storageKey, input.bytes, { contentType: mediaType }),
      );

      try {
        const [inserted] = await db
          .insert(evidenceArtifacts)
          .values({
            id: artifactId,
            revisionId,
            storageKey,
            sha256,
            byteSize: input.bytes.byteLength,
            mediaType,
            originalFilename: filename ?? null,
          })
          .returning();
        if (!inserted) {
          throw new ServiceError(
            503,
            "WRITE_FAILED",
            "Failed to store evidence metadata",
          );
        }
        return toDomainArtifact(inserted);
      } catch (error) {
        await store.delete(storageKey).catch(() => undefined);
        throw error;
      }
    },

    async listByRevision(revisionId) {
      const rows = await db
        .select()
        .from(evidenceArtifacts)
        .where(eq(evidenceArtifacts.revisionId, revisionId))
        .orderBy(desc(evidenceArtifacts.createdAt), evidenceArtifacts.id);
      return rows.map(toDomainArtifact);
    },

    async get(artifactId) {
      const [row] = await db
        .select()
        .from(evidenceArtifacts)
        .where(eq(evidenceArtifacts.id, artifactId));
      if (!row) {
        throw new ServiceError(
          404,
          "EVIDENCE_NOT_FOUND",
          "Evidence artifact not found",
        );
      }
      const bytes = await withStorage(() => store.get(row.storageKey));
      if (bytes === null) {
        throw new ServiceError(
          404,
          "EVIDENCE_OBJECT_MISSING",
          "Evidence object is missing from storage",
        );
      }
      return { artifact: toDomainArtifact(row), bytes };
    },
  };
}
