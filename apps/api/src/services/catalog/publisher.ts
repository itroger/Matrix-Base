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
import { type DomainEntityName, domainEntities } from "@matrix-base/schemas";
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
        const candidate: Record<string, unknown> = [
          "gpuSpecs",
          "cpuSpecs",
          "motherboardSpecs",
        ].includes(entity)
          ? { hardwareId: recordId }
          : { id: recordId };
        const provenance: Record<string, string> = {};

        for (const [field, row] of heads) {
          candidate[field] = row.value;
          provenance[field] = row.id;
        }

        const parsed = domainEntities[entity].safeParse(candidate);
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

        const now = new Date();
        switch (entity) {
          case "manufacturer": {
            const data = domainEntities.manufacturer.parse(parsed.data);
            await tx
              .insert(manufacturers)
              .values({
                id: data.id,
                name: data.name,
                slug: data.slug,
                updatedAt: now,
              })
              .onConflictDoUpdate({
                target: manufacturers.id,
                set: { name: data.name, slug: data.slug, updatedAt: now },
              });
            break;
          }
          case "architecture": {
            const data = domainEntities.architecture.parse(parsed.data);
            await tx
              .insert(architectures)
              .values({
                id: data.id,
                name: data.name,
                slug: data.slug,
                manufacturerId: data.manufacturerId,
                updatedAt: now,
              })
              .onConflictDoUpdate({
                target: architectures.id,
                set: {
                  name: data.name,
                  slug: data.slug,
                  manufacturerId: data.manufacturerId,
                  updatedAt: now,
                },
              });
            break;
          }
          case "hardware": {
            const data = domainEntities.hardware.parse(parsed.data);
            await tx
              .insert(hardware)
              .values({
                id: data.id,
                name: data.name,
                slug: data.slug,
                manufacturerId: data.manufacturerId,
                kind: data.kind,
                releasedOn: data.releasedOn ?? null,
                displayName: data.displayName ?? null,
                officialUrl: data.officialUrl ?? null,
                launchPrice: data.launchPrice ?? null,
                sortOrder: data.sortOrder ?? null,
                updatedAt: now,
              })
              .onConflictDoUpdate({
                target: hardware.id,
                set: {
                  name: data.name,
                  slug: data.slug,
                  manufacturerId: data.manufacturerId,
                  kind: data.kind,
                  releasedOn: data.releasedOn ?? null,
                  ...(data.displayName !== undefined
                    ? { displayName: data.displayName }
                    : {}),
                  ...(data.officialUrl !== undefined
                    ? { officialUrl: data.officialUrl }
                    : {}),
                  ...(data.launchPrice !== undefined
                    ? { launchPrice: data.launchPrice }
                    : {}),
                  ...(data.sortOrder !== undefined
                    ? { sortOrder: data.sortOrder }
                    : {}),
                  updatedAt: now,
                },
              });
            break;
          }
          case "gpuSpecs": {
            const data = domainEntities.gpuSpecs.parse(parsed.data);
            await tx
              .insert(gpuSpecs)
              .values({
                hardwareId: data.hardwareId,
                hardwareKind: "gpu",
                architectureId: data.architectureId,
                memoryBytes: data.memoryBytes,
                memoryType: data.memoryType,
                busWidthBits: data.busWidthBits ?? null,
                bandwidthGBps: data.bandwidthGBps ?? null,
                baseClockMHz: data.baseClockMHz ?? null,
                boostClockMHz: data.boostClockMHz ?? null,
                boardPowerW: data.boardPowerW ?? null,
                shaderCores: data.shaderCores ?? null,
                aiTops: data.aiTops ?? null,
                rayTracingCores: data.rayTracingCores ?? null,
                cpuCores: data.cpuCores ?? null,
                cpuCoreBreakdown: data.cpuCoreBreakdown ?? null,
                fp4DensePflops: data.fp4DensePflops ?? null,
                updatedAt: now,
              })
              .onConflictDoUpdate({
                target: gpuSpecs.hardwareId,
                set: {
                  architectureId: data.architectureId,
                  memoryBytes: data.memoryBytes,
                  memoryType: data.memoryType,
                  busWidthBits: data.busWidthBits ?? null,
                  bandwidthGBps: data.bandwidthGBps ?? null,
                  baseClockMHz: data.baseClockMHz ?? null,
                  boostClockMHz: data.boostClockMHz ?? null,
                  boardPowerW: data.boardPowerW ?? null,
                  shaderCores: data.shaderCores ?? null,
                  aiTops: data.aiTops ?? null,
                  rayTracingCores: data.rayTracingCores ?? null,
                  ...(data.cpuCores !== undefined
                    ? { cpuCores: data.cpuCores }
                    : {}),
                  ...(data.cpuCoreBreakdown !== undefined
                    ? { cpuCoreBreakdown: data.cpuCoreBreakdown }
                    : {}),
                  ...(data.fp4DensePflops !== undefined
                    ? { fp4DensePflops: data.fp4DensePflops }
                    : {}),
                  updatedAt: now,
                },
              });
            break;
          }
          case "aiModel": {
            const data = domainEntities.aiModel.parse(parsed.data);
            await tx
              .insert(aiModels)
              .values({
                id: data.id,
                name: data.name,
                slug: data.slug,
                developer: data.developer,
                updatedAt: now,
              })
              .onConflictDoUpdate({
                target: aiModels.id,
                set: {
                  name: data.name,
                  slug: data.slug,
                  developer: data.developer,
                  updatedAt: now,
                },
              });
            break;
          }
          case "modelVariant": {
            const data = domainEntities.modelVariant.parse(parsed.data);
            await tx
              .insert(modelVariants)
              .values({
                id: data.id,
                name: data.name,
                slug: data.slug,
                modelId: data.modelId,
                parameters: data.parameters ?? null,
                precision: data.precision ?? null,
                contextTokens: data.contextTokens ?? null,
                releasedAt: data.releasedAt ?? null,
                openSource: data.openSource ?? null,
                architecture: data.architecture ?? null,
                inputModalities: data.inputModalities ?? null,
                outputModalities: data.outputModalities ?? null,
                updatedAt: now,
              })
              .onConflictDoUpdate({
                target: modelVariants.id,
                set: {
                  name: data.name,
                  slug: data.slug,
                  modelId: data.modelId,
                  parameters: data.parameters ?? null,
                  precision: data.precision ?? null,
                  contextTokens: data.contextTokens ?? null,
                  releasedAt: data.releasedAt ?? null,
                  openSource: data.openSource ?? null,
                  architecture: data.architecture ?? null,
                  inputModalities: data.inputModalities ?? null,
                  outputModalities: data.outputModalities ?? null,
                  updatedAt: now,
                },
              });
            break;
          }
          case "benchmark": {
            const data = domainEntities.benchmark.parse(parsed.data);
            await tx
              .insert(benchmarks)
              .values({
                id: data.id,
                name: data.name,
                slug: data.slug,
                version: data.version,
                metric: data.metric,
                unit: data.unit,
                higherIsBetter: data.higherIsBetter,
                updatedAt: now,
              })
              .onConflictDoUpdate({
                target: benchmarks.id,
                set: {
                  name: data.name,
                  slug: data.slug,
                  version: data.version,
                  metric: data.metric,
                  unit: data.unit,
                  higherIsBetter: data.higherIsBetter,
                  updatedAt: now,
                },
              });
            break;
          }
          case "benchmarkResult": {
            const data = domainEntities.benchmarkResult.parse(parsed.data);
            await tx
              .insert(benchmarkResults)
              .values({
                id: data.id,
                benchmarkId: data.benchmarkId,
                hardwareId: data.hardwareId,
                variantId: data.variantId ?? null,
                value: data.value,
                scope: data.scope,
                environment: jsonbParam(data.environment),
                observedAt: new Date(data.observedAt),
              })
              .onConflictDoUpdate({
                target: benchmarkResults.id,
                set: {
                  benchmarkId: data.benchmarkId,
                  hardwareId: data.hardwareId,
                  variantId: data.variantId ?? null,
                  value: data.value,
                  scope: data.scope,
                  environment: jsonbParam(data.environment),
                  observedAt: new Date(data.observedAt),
                },
              });
            break;
          }
          case "cpuSpecs": {
            const data = domainEntities.cpuSpecs.parse(parsed.data);
            await tx
              .insert(cpuSpecs)
              .values({
                hardwareId: data.hardwareId,
                hardwareKind: "cpu",
                architectureId: data.architectureId,
                series: data.series,
                socket: data.socket,
                processNode: data.processNode,
                memorySupport: data.memorySupport,
                totalCores: data.totalCores,
                pCores: data.pCores,
                eCores: data.eCores,
                threads: data.threads,
                baseClockGhz: data.baseClockGhz,
                maxTurboGhz: data.maxTurboGhz,
                l3CacheMb: data.l3CacheMb,
                integratedGpu: data.integratedGpu ?? null,
                npuTops: data.npuTops,
                basePowerW: data.basePowerW,
                maxTurboPowerW: data.maxTurboPowerW,
                launchPriceUsd: data.launchPriceUsd ?? null,
                updatedAt: now,
              })
              .onConflictDoUpdate({
                target: cpuSpecs.hardwareId,
                set: {
                  architectureId: data.architectureId,
                  series: data.series,
                  socket: data.socket,
                  processNode: data.processNode,
                  memorySupport: data.memorySupport,
                  totalCores: data.totalCores,
                  pCores: data.pCores,
                  eCores: data.eCores,
                  threads: data.threads,
                  baseClockGhz: data.baseClockGhz,
                  maxTurboGhz: data.maxTurboGhz,
                  l3CacheMb: data.l3CacheMb,
                  integratedGpu: data.integratedGpu ?? null,
                  npuTops: data.npuTops,
                  basePowerW: data.basePowerW,
                  maxTurboPowerW: data.maxTurboPowerW,
                  launchPriceUsd: data.launchPriceUsd ?? null,
                  updatedAt: now,
                },
              });
            break;
          }
          case "hardwarePartnerVariant": {
            const data = domainEntities.hardwarePartnerVariant.parse(
              parsed.data,
            );
            await tx
              .insert(hardwarePartnerVariants)
              .values({
                id: data.id,
                hardwareId: data.hardwareId,
                brand: data.brand,
                slug: data.slug,
                series: data.series,
                chineseName: data.chineseName ?? null,
                productName: data.productName,
                dimensions: data.dimensions,
                slotWidth: data.slotWidth,
                fanCount: data.fanCount,
                interfaces: data.interfaces,
                url: data.url,
                sortOrder: data.sortOrder,
                updatedAt: now,
              })
              .onConflictDoUpdate({
                target: hardwarePartnerVariants.id,
                set: {
                  hardwareId: data.hardwareId,
                  brand: data.brand,
                  slug: data.slug,
                  series: data.series,
                  chineseName: data.chineseName ?? null,
                  productName: data.productName,
                  dimensions: data.dimensions,
                  slotWidth: data.slotWidth,
                  fanCount: data.fanCount,
                  interfaces: data.interfaces,
                  url: data.url,
                  sortOrder: data.sortOrder,
                  updatedAt: now,
                },
              });
            break;
          }
          case "motherboardSpecs": {
            const data = domainEntities.motherboardSpecs.parse(parsed.data);
            await tx
              .insert(motherboardSpecs)
              .values({
                hardwareId: data.hardwareId,
                hardwareKind: "motherboard",
                platform: data.platform,
                series: data.series,
                chipset: data.chipset,
                socket: data.socket,
                formFactor: data.formFactor,
                memory: data.memory,
                m2Slots: data.m2Slots,
                networking: data.networking,
                updatedAt: now,
              })
              .onConflictDoUpdate({
                target: motherboardSpecs.hardwareId,
                set: {
                  platform: data.platform,
                  series: data.series,
                  chipset: data.chipset,
                  socket: data.socket,
                  formFactor: data.formFactor,
                  memory: data.memory,
                  m2Slots: data.m2Slots,
                  networking: data.networking,
                  updatedAt: now,
                },
              });
            break;
          }
          case "hardwareDevice": {
            const data = domainEntities.hardwareDevice.parse(parsed.data);
            await tx
              .insert(hardwareDevices)
              .values({
                id: data.id,
                hardwareId: data.hardwareId,
                name: data.name,
                slug: data.slug,
                category: data.category,
                sortOrder: data.sortOrder,
                updatedAt: now,
              })
              .onConflictDoUpdate({
                target: hardwareDevices.id,
                set: {
                  hardwareId: data.hardwareId,
                  name: data.name,
                  slug: data.slug,
                  category: data.category,
                  sortOrder: data.sortOrder,
                  updatedAt: now,
                },
              });
            break;
          }
          case "technology": {
            const data = domainEntities.technology.parse(parsed.data);
            await tx
              .insert(technologies)
              .values({
                id: data.id,
                name: data.name,
                slug: data.slug,
                category: data.category,
                summary: data.summary,
                updatedAt: now,
              })
              .onConflictDoUpdate({
                target: technologies.id,
                set: {
                  name: data.name,
                  slug: data.slug,
                  category: data.category,
                  summary: data.summary,
                  updatedAt: now,
                },
              });
            break;
          }
          case "marketObservation": {
            const data = domainEntities.marketObservation.parse(parsed.data);
            await tx
              .insert(marketObservations)
              .values({
                id: data.id,
                title: data.title,
                slug: data.slug,
                topic: data.topic,
                summary: data.summary,
                body: data.body,
                analyst: data.analyst,
                observedOn: data.observedOn,
                updatedAt: now,
              })
              .onConflictDoUpdate({
                target: marketObservations.id,
                set: {
                  title: data.title,
                  slug: data.slug,
                  topic: data.topic,
                  summary: data.summary,
                  body: data.body,
                  analyst: data.analyst,
                  observedOn: data.observedOn,
                  updatedAt: now,
                },
              });
            break;
          }
        }

        return {
          entity,
          recordId,
          record: parsed.data as Record<string, unknown>,
          provenance,
        };
      });
    },
  };
}

export type Publisher = ReturnType<typeof createPublisher>;
