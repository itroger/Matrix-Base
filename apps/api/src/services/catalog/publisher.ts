import {
  aiModels,
  and,
  architectures,
  benchmarkResults,
  benchmarks,
  cpuSpecs,
  dataRevisions,
  eq,
  gpuSpecs,
  hardware,
  hardwareDevices,
  hardwarePartnerVariants,
  manufacturers,
  marketObservations,
  modelVariants,
  motherboardSpecs,
  sql,
  technologies,
} from "@matrix-base/database";
import {
  type DomainEntityName,
  domainEntities,
  identityField,
  matchesFamily,
  requiresProductFamily,
} from "@matrix-base/schemas";
import { ServiceError } from "../../errors";
import { jsonbParam, resolveVerifiedHeads, type TxRunner } from "./shared";

export function createPublisher(runTx: TxRunner) {
  return {
    async publishRecord(entity: DomainEntityName, recordId: string) {
      return runTx(async (tx) => {
        const lockKey = `publish:${entity}:${recordId}`;
        await tx.execute(
          sql`SELECT pg_advisory_xact_lock(hashtextextended(${lockKey}, 0))`,
        );

        const verifiedRows = await tx
          .select()
          .from(dataRevisions)
          .where(
            and(
              eq(dataRevisions.entity, entity),
              eq(dataRevisions.recordId, recordId),
              eq(dataRevisions.status, "verified"),
            ),
          );

        const heads = resolveVerifiedHeads(verifiedRows);
        const candidate: Record<string, unknown> = {
          [identityField(entity)]: recordId,
        };
        const provenance: Record<string, string> = {};

        for (const [field, row] of heads) {
          candidate[field] = row.value;
          provenance[field] = row.id;
        }

        function validated<K extends DomainEntityName>(key: K) {
          const parsed = domainEntities[key].safeParse(candidate);
          if (!parsed.success) {
            throw new ServiceError(
              422,
              "INCOMPLETE_EVIDENCE",
              "Verified field evidence is incomplete or invalid for publication",
              parsed.error.issues.map((issue) => ({
                path: issue.path.join("."),
                message: issue.message,
              })),
            );
          }

          return parsed.data as (typeof domainEntities)[K]["_output"];
        }
        const now = new Date();
        switch (entity) {
          case "manufacturer": {
            const { id, ...data } = validated(entity);
            const fields = { ...data, updatedAt: now };
            await tx
              .insert(manufacturers)
              .values({ id, ...fields })
              .onConflictDoUpdate({ target: manufacturers.id, set: fields });
            break;
          }
          case "architecture": {
            const { id, ...data } = validated(entity);
            const fields = { ...data, updatedAt: now };
            await tx
              .insert(architectures)
              .values({ id, ...fields })
              .onConflictDoUpdate({ target: architectures.id, set: fields });
            break;
          }
          case "hardware": {
            const data = validated(entity);
            const [brand] = await tx
              .select({ slug: manufacturers.slug })
              .from(manufacturers)
              .where(eq(manufacturers.id, data.manufacturerId));
            if (
              brand &&
              !data.productFamily &&
              requiresProductFamily(brand.slug, data.kind)
            )
              throw new ServiceError(
                422,
                "PRODUCT_FAMILY_REQUIRED",
                "Product family is required for this manufacturer and hardware kind",
              );
            if (
              data.productFamily &&
              (!brand ||
                !matchesFamily(brand.slug, data.kind, data.productFamily))
            )
              throw new ServiceError(
                422,
                "INVALID_FAMILY",
                "Product family must match manufacturer and hardware kind",
              );
            const { id, ...fields } = data;
            await tx
              .insert(hardware)
              .values({ ...data, updatedAt: now })
              .onConflictDoUpdate({
                target: hardware.id,
                set: {
                  ...fields,
                  releasedOn: data.releasedOn ?? null,
                  updatedAt: now,
                },
              });
            break;
          }
          case "gpuSpecs": {
            const { hardwareId, ...data } = validated(entity);
            const fields = {
              ...data,
              busWidthBits: data.busWidthBits ?? null,
              bandwidthGBps: data.bandwidthGBps ?? null,
              baseClockMHz: data.baseClockMHz ?? null,
              boostClockMHz: data.boostClockMHz ?? null,
              boardPowerW: data.boardPowerW ?? null,
              shaderCores: data.shaderCores ?? null,
              aiTops: data.aiTops ?? null,
              rayTracingCores: data.rayTracingCores ?? null,
              updatedAt: now,
            };
            await tx
              .insert(gpuSpecs)
              .values({ hardwareId, hardwareKind: "gpu", ...fields })
              .onConflictDoUpdate({ target: gpuSpecs.hardwareId, set: fields });
            break;
          }
          case "aiModel": {
            const { id, ...data } = validated(entity);
            const fields = { ...data, updatedAt: now };
            await tx
              .insert(aiModels)
              .values({ id, ...fields })
              .onConflictDoUpdate({ target: aiModels.id, set: fields });
            break;
          }
          case "modelVariant": {
            const { id, ...data } = validated(entity);
            const fields = {
              ...data,
              parameters: data.parameters ?? null,
              precision: data.precision ?? null,
              contextTokens: data.contextTokens ?? null,
              releasedAt: data.releasedAt ?? null,
              openSource: data.openSource ?? null,
              architecture: data.architecture ?? null,
              inputModalities: data.inputModalities ?? null,
              outputModalities: data.outputModalities ?? null,
              updatedAt: now,
            };
            await tx
              .insert(modelVariants)
              .values({ id, ...fields })
              .onConflictDoUpdate({ target: modelVariants.id, set: fields });
            break;
          }
          case "benchmark": {
            const { id, ...data } = validated(entity);
            const fields = { ...data, updatedAt: now };
            await tx
              .insert(benchmarks)
              .values({ id, ...fields })
              .onConflictDoUpdate({ target: benchmarks.id, set: fields });
            break;
          }
          case "benchmarkResult": {
            const { id, ...data } = validated(entity);
            const fields = {
              ...data,
              variantId: data.variantId ?? null,
              environment: jsonbParam(data.environment),
              observedAt: new Date(data.observedAt),
            };
            await tx
              .insert(benchmarkResults)
              .values({ id, ...fields })
              .onConflictDoUpdate({ target: benchmarkResults.id, set: fields });
            break;
          }
          case "cpuSpecs": {
            const { hardwareId, ...data } = validated(entity);
            const fields = {
              ...data,
              integratedGpu: data.integratedGpu ?? null,
              launchPriceUsd: data.launchPriceUsd ?? null,
              updatedAt: now,
            };
            await tx
              .insert(cpuSpecs)
              .values({ hardwareId, hardwareKind: "cpu", ...fields })
              .onConflictDoUpdate({ target: cpuSpecs.hardwareId, set: fields });
            break;
          }
          case "hardwarePartnerVariant": {
            const { id, ...data } = validated(entity);
            const fields = {
              ...data,
              chineseName: data.chineseName ?? null,
              updatedAt: now,
            };
            await tx
              .insert(hardwarePartnerVariants)
              .values({ id, ...fields })
              .onConflictDoUpdate({
                target: hardwarePartnerVariants.id,
                set: fields,
              });
            break;
          }
          case "motherboardSpecs": {
            const { hardwareId, ...data } = validated(entity);
            const fields = { ...data, updatedAt: now };
            await tx
              .insert(motherboardSpecs)
              .values({ hardwareId, hardwareKind: "motherboard", ...fields })
              .onConflictDoUpdate({
                target: motherboardSpecs.hardwareId,
                set: fields,
              });
            break;
          }
          case "hardwareDevice": {
            const { id, ...data } = validated(entity);
            const fields = { ...data, updatedAt: now };
            await tx
              .insert(hardwareDevices)
              .values({ id, ...fields })
              .onConflictDoUpdate({ target: hardwareDevices.id, set: fields });
            break;
          }
          case "technology": {
            const { id, ...data } = validated(entity);
            const fields = { ...data, updatedAt: now };
            await tx
              .insert(technologies)
              .values({ id, ...fields })
              .onConflictDoUpdate({ target: technologies.id, set: fields });
            break;
          }
          case "marketObservation": {
            const { id, ...data } = validated(entity);
            const fields = { ...data, updatedAt: now };
            await tx
              .insert(marketObservations)
              .values({ id, ...fields })
              .onConflictDoUpdate({
                target: marketObservations.id,
                set: fields,
              });
            break;
          }
        }

        return {
          entity,
          recordId,
          record: candidate,
          provenance,
        };
      });
    },
  };
}

export type Publisher = ReturnType<typeof createPublisher>;
