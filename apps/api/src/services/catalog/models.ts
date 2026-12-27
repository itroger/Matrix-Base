import type { Database } from "@matrix-base/database";
import {
  aiModels,
  and,
  dataRevisions,
  eq,
  inArray,
  modelVariants,
} from "@matrix-base/database";
import type { CatalogModelItem } from "@matrix-base/schemas";
import { ServiceError } from "../../errors";
import {
  type RevisionRow,
  resolveVerifiedHeads,
  toModelVariant,
} from "./shared";

export function createModelCatalog(db: Database) {
  return {
    async listCatalogModels() {
      const modelRows = await db
        .select()
        .from(aiModels)
        .orderBy(aiModels.developer, aiModels.slug);

      if (modelRows.length === 0) {
        return [];
      }

      const variantRows = await db
        .select()
        .from(modelVariants)
        .orderBy(modelVariants.parameters, modelVariants.slug);

      const variantsByModel = new Map<string, CatalogModelItem["variants"]>();
      for (const variant of variantRows) {
        const list = variantsByModel.get(variant.modelId) ?? [];
        list.push({
          variant: toModelVariant(variant),
        });
        variantsByModel.set(variant.modelId, list);
      }

      return modelRows.map((model) => ({
        model: {
          id: model.id,
          name: model.name,
          slug: model.slug,
          developer: model.developer,
        },
        variants: variantsByModel.get(model.id) ?? [],
      }));
    },

    async getCatalogModelBySlug(slug: string) {
      const [model] = await db
        .select()
        .from(aiModels)
        .where(eq(aiModels.slug, slug));

      if (!model) {
        throw new ServiceError(
          404,
          "MODEL_NOT_FOUND",
          "AI model record not found",
        );
      }

      const variantRows = await db
        .select()
        .from(modelVariants)
        .where(eq(modelVariants.modelId, model.id))
        .orderBy(modelVariants.parameters, modelVariants.slug);

      const verifiedModelRevisions = await db
        .select()
        .from(dataRevisions)
        .where(
          and(
            eq(dataRevisions.entity, "aiModel"),
            eq(dataRevisions.recordId, model.id),
            eq(dataRevisions.status, "verified"),
          ),
        );

      const provenance: Record<string, string> = {};
      for (const [field, rev] of resolveVerifiedHeads(verifiedModelRevisions)) {
        provenance[field] = rev.id;
      }

      const variantIds = variantRows.map((v) => v.id);
      const variantProvenanceMap = new Map<string, Record<string, string>>();
      if (variantIds.length > 0) {
        const verifiedVariantRevisions = await db
          .select()
          .from(dataRevisions)
          .where(
            and(
              eq(dataRevisions.entity, "modelVariant"),
              inArray(dataRevisions.recordId, variantIds),
              eq(dataRevisions.status, "verified"),
            ),
          );

        const byRecord = new Map<string, RevisionRow[]>();
        for (const rev of verifiedVariantRevisions) {
          const group = byRecord.get(rev.recordId) ?? [];
          group.push(rev);
          byRecord.set(rev.recordId, group);
        }
        for (const [recId, revs] of byRecord) {
          const map: Record<string, string> = {};
          for (const [field, rev] of resolveVerifiedHeads(revs)) {
            map[field] = rev.id;
          }
          variantProvenanceMap.set(recId, map);
        }
      }

      return {
        model: {
          id: model.id,
          name: model.name,
          slug: model.slug,
          developer: model.developer,
        },
        variants: variantRows.map((variant) => ({
          variant: toModelVariant(variant),
          provenance: variantProvenanceMap.get(variant.id) ?? {},
        })),
        provenance,
      };
    },
  };
}

export type ModelCatalogOperations = ReturnType<typeof createModelCatalog>;
