import type { Database } from "@matrix-base/database";
import {
  and,
  dataRevisions,
  desc,
  eq,
  marketObservations,
  technologies,
} from "@matrix-base/database";
import { ServiceError } from "../../errors";
import { project, resolveVerifiedHeads } from "./shared";

export function createContentCatalog(db: Database) {
  return {
    async listCatalogTechnologies() {
      const rows = await db
        .select()
        .from(technologies)
        .orderBy(technologies.category, technologies.name);
      return rows.map((row) => project("technology", row));
    },

    async getCatalogTechnologyBySlug(slug: string) {
      const [row] = await db
        .select()
        .from(technologies)
        .where(eq(technologies.slug, slug));
      if (!row) {
        throw new ServiceError(
          404,
          "TECHNOLOGY_NOT_FOUND",
          "Technology record not found",
        );
      }
      const verified = await db
        .select()
        .from(dataRevisions)
        .where(
          and(
            eq(dataRevisions.entity, "technology"),
            eq(dataRevisions.recordId, row.id),
            eq(dataRevisions.status, "verified"),
          ),
        );
      const provenance: Record<string, string> = {};
      for (const [field, rev] of resolveVerifiedHeads(verified)) {
        provenance[field] = rev.id;
      }
      return {
        technology: project("technology", row),
        provenance,
      };
    },

    async listCatalogMarketObservations() {
      const rows = await db
        .select()
        .from(marketObservations)
        .orderBy(desc(marketObservations.observedOn), marketObservations.slug);
      return rows.map((row) => project("marketObservation", row));
    },

    async getCatalogMarketObservationBySlug(slug: string) {
      const [row] = await db
        .select()
        .from(marketObservations)
        .where(eq(marketObservations.slug, slug));
      if (!row) {
        throw new ServiceError(
          404,
          "MARKET_OBSERVATION_NOT_FOUND",
          "Market observation record not found",
        );
      }
      const verified = await db
        .select()
        .from(dataRevisions)
        .where(
          and(
            eq(dataRevisions.entity, "marketObservation"),
            eq(dataRevisions.recordId, row.id),
            eq(dataRevisions.status, "verified"),
          ),
        );
      const provenance: Record<string, string> = {};
      for (const [field, rev] of resolveVerifiedHeads(verified)) {
        provenance[field] = rev.id;
      }
      return {
        observation: project("marketObservation", row),
        provenance,
      };
    },
  };
}

export type ContentCatalogOperations = ReturnType<typeof createContentCatalog>;
