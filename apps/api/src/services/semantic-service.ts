import {
  type Database,
  eq,
  notInArray,
  semanticDocuments,
  sql,
} from "@matrix-base/database";
import {
  type SearchQuery,
  type SearchType,
  type SemanticSearchResponse,
  SemanticSearchResponse as SemanticSearchResponseSchema,
} from "@matrix-base/schemas";
import { ServiceError } from "../errors";
import type { CatalogService } from "./catalog-service";
import type {
  EmbeddingCallOptions,
  EmbeddingProvider,
} from "./embedding-service";
import { mapMatrixAgentErrorToServiceError } from "./matrix-agent-client";
import {
  collectPublishedSearchDocuments,
  type SearchDocument,
  type SearchService,
} from "./search-service";

export interface SemanticSearchService {
  search(
    query: SearchQuery,
    minSimilarity?: number,
    options?: EmbeddingCallOptions,
  ): Promise<SemanticSearchResponse>;
}

// Only use a cutoff calibrated for the selected embedding model.
export function withSemanticFallback(
  keyword: SearchService,
  semantic: SemanticSearchService,
  minSimilarity?: number,
): SearchService {
  if (minSimilarity === undefined) return keyword;
  return {
    async search(query, options) {
      const result = await keyword.search(query, options);
      if (result.total > 0) return result;
      try {
        const matches = await semantic.search(query, minSimilarity, options);
        return {
          ...matches,
          items: matches.items.map(({ similarity: _, ...hit }) => hit),
        };
      } catch (error) {
        if (
          error instanceof ServiceError &&
          error.code === "SEMANTIC_UNAVAILABLE"
        )
          return result;
        throw error;
      }
    },
  };
}

export interface SemanticReindexResult {
  documents: number;
  embedded: number;
  skipped: number;
  byType: Record<SearchType, number>;
}

export interface SemanticIndexer extends SemanticSearchService {
  reindex(): Promise<SemanticReindexResult>;
}

function embeddingText(document: SearchDocument): string {
  return [
    document.title,
    document.subtitle,
    document.summary,
    document.keywords.join(" "),
  ]
    .filter(Boolean)
    .join("\n");
}

function contentHash(document: SearchDocument, modelName: string): string {
  return new Bun.CryptoHasher("sha256")
    .update(`${modelName}\n${embeddingText(document)}`)
    .digest("hex");
}

function vectorLiteral(embedding: number[]): string {
  return `[${embedding.join(",")}]`;
}

function extractRows(result: unknown): Record<string, unknown>[] {
  if (Array.isArray(result)) {
    return result as Record<string, unknown>[];
  }
  if (
    typeof result === "object" &&
    result !== null &&
    "rows" in result &&
    Array.isArray(result.rows)
  ) {
    return result.rows as Record<string, unknown>[];
  }
  return [];
}

export function createSemanticService(options: {
  db: Database;
  catalog: CatalogService;
  provider: EmbeddingProvider;
  batchSize?: number;
}): SemanticIndexer {
  const { db, catalog, provider } = options;
  const batchSize = options.batchSize ?? 64;

  async function embedTexts(
    texts: string[],
    callOptions?: EmbeddingCallOptions,
  ): Promise<number[][]> {
    try {
      const embeddings = await provider.embed(texts, callOptions);
      if (embeddings.length !== texts.length) {
        throw new Error(
          `Embedding provider returned ${embeddings.length} vectors for ${texts.length} inputs`,
        );
      }
      for (const embedding of embeddings) {
        if (embedding.length !== provider.dimensions) {
          throw new Error(
            `Embedding provider returned ${embedding.length} dimensions; expected ${provider.dimensions}`,
          );
        }
      }
      return embeddings;
    } catch (error) {
      throw mapMatrixAgentErrorToServiceError(error, "semantic");
    }
  }

  return {
    async search(query, minSimilarity, callOptions) {
      const [queryEmbedding] = await embedTexts([query.q], callOptions);
      if (!queryEmbedding) {
        throw new ServiceError(
          503,
          "SEMANTIC_UNAVAILABLE",
          "Failed to embed search query",
        );
      }
      let rows: Record<string, unknown>[];
      let countRows: Record<string, unknown>[];
      try {
        const literal = vectorLiteral(queryEmbedding);
        const filter = sql`WHERE embedding_model = ${provider.name}
          ${query.type ? sql`AND type = ${query.type}` : sql``}
          ${minSimilarity === undefined ? sql`` : sql`AND 1 - (embedding <=> ${literal}::text::vector) >= ${minSimilarity}`}`;
        const result = await db.execute(sql`
          SELECT id, type, record_id, slug, title, subtitle, summary, href,
                 1 - (embedding <=> ${literal}::text::vector) AS similarity
          FROM semantic_documents
          ${filter}
          ORDER BY embedding <=> ${literal}::text::vector
          LIMIT ${query.limit} OFFSET ${query.offset}
        `);
        rows = extractRows(result);
        const countResult = await db.execute(sql`
          SELECT count(*)::int AS total FROM semantic_documents ${filter}
        `);
        countRows = extractRows(countResult);
      } catch (error) {
        if (error instanceof ServiceError) throw error;
        throw new ServiceError(
          503,
          "SEMANTIC_UNAVAILABLE",
          "Semantic search storage is unavailable",
        );
      }

      const items = rows.map((row) => ({
        type: row.type,
        recordId: row.record_id,
        slug: row.slug,
        title: row.title,
        subtitle: row.subtitle,
        summary: row.summary,
        href: row.href,
        similarity: Math.max(-1, Math.min(1, Number(row.similarity ?? 0))),
      }));
      const total = Number(countRows[0]?.total ?? items.length);
      const parsed = SemanticSearchResponseSchema.safeParse({
        query: query.q,
        items,
        total,
        limit: query.limit,
        offset: query.offset,
      });
      if (!parsed.success) {
        throw new ServiceError(
          503,
          "SEMANTIC_UNAVAILABLE",
          "Semantic search returned an unexpected document shape",
        );
      }
      return parsed.data;
    },

    async reindex() {
      const documents = await collectPublishedSearchDocuments(catalog);
      const existingRows = await db
        .select({
          id: semanticDocuments.id,
          contentHash: semanticDocuments.contentHash,
          embeddingModel: semanticDocuments.embeddingModel,
        })
        .from(semanticDocuments);
      const existingById = new Map(
        existingRows.map((row) => [
          row.id,
          { hash: row.contentHash, model: row.embeddingModel },
        ]),
      );

      const pending = documents.filter((document) => {
        const existing = existingById.get(document.id);
        return (
          !existing ||
          existing.hash !== contentHash(document, provider.name) ||
          existing.model !== provider.name
        );
      });
      const skipped = documents.length - pending.length;

      const embeddedVectors = new Map<string, number[]>();
      for (let start = 0; start < pending.length; start += batchSize) {
        const batch = pending.slice(start, start + batchSize);
        const vectors = await embedTexts(batch.map(embeddingText));
        batch.forEach((document, index) => {
          const vector = vectors[index];
          if (vector) embeddedVectors.set(document.id, vector);
        });
      }

      const keepIds = documents.map((document) => document.id);
      await db.transaction(async (tx) => {
        if (keepIds.length === 0) {
          await tx.delete(semanticDocuments);
        } else {
          await tx
            .delete(semanticDocuments)
            .where(notInArray(semanticDocuments.id, keepIds));
        }
        for (const document of pending) {
          const vector = embeddedVectors.get(document.id);
          if (!vector) continue;
          const literal = vectorLiteral(vector);
          const values = {
            id: document.id,
            type: document.type,
            recordId: document.recordId,
            slug: document.slug,
            title: document.title,
            subtitle: document.subtitle,
            summary: document.summary,
            href: document.href,
            embedding: sql`${literal}::text::vector`,
            contentHash: contentHash(document, provider.name),
            embeddingModel: provider.name,
            embeddedAt: new Date(),
          };
          await tx
            .insert(semanticDocuments)
            .values(values)
            .onConflictDoUpdate({
              target: semanticDocuments.id,
              set: {
                type: values.type,
                recordId: values.recordId,
                slug: values.slug,
                title: values.title,
                subtitle: values.subtitle,
                summary: values.summary,
                href: values.href,
                embedding: values.embedding,
                contentHash: values.contentHash,
                embeddingModel: values.embeddingModel,
                embeddedAt: values.embeddedAt,
              },
            });
        }
      });

      const byType: Record<SearchType, number> = {
        hardware: 0,
        aiModel: 0,
        technology: 0,
        marketObservation: 0,
      };
      for (const document of documents) {
        byType[document.type] += 1;
      }
      return {
        documents: documents.length,
        embedded: embeddedVectors.size,
        skipped,
        byType,
      };
    },
  };
}

export async function deleteSemanticDocument(
  db: Database,
  documentId: string,
): Promise<void> {
  await db
    .delete(semanticDocuments)
    .where(eq(semanticDocuments.id, documentId));
}
