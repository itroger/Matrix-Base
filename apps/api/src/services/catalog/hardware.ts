import type { Database } from "@matrix-base/database";
import {
  and,
  architectures,
  cpuSpecs,
  dataRevisions,
  desc,
  eq,
  gpuSpecs,
  hardware,
  hardwareDevices,
  hardwarePartnerVariants,
  manufacturers,
  motherboardSpecs,
} from "@matrix-base/database";
import type { MotherboardSpecs } from "@matrix-base/schemas";
import { ServiceError } from "../../errors";
import { resolveVerifiedHeads } from "./shared";

export function createHardwareCatalog(db: Database) {
  return {
    async listCatalogGpus() {
      const rows = await db
        .select({
          hardware,
          manufacturer: manufacturers,
          architecture: architectures,
          specs: gpuSpecs,
        })
        .from(gpuSpecs)
        .innerJoin(hardware, eq(gpuSpecs.hardwareId, hardware.id))
        .innerJoin(manufacturers, eq(hardware.manufacturerId, manufacturers.id))
        .innerJoin(architectures, eq(gpuSpecs.architectureId, architectures.id))
        .where(eq(hardware.kind, "gpu"))
        .orderBy(desc(hardware.releasedOn), hardware.slug);

      return rows.map((row) => ({
        hardware: {
          id: row.hardware.id,
          name: row.hardware.name,
          slug: row.hardware.slug,
          manufacturerId: row.hardware.manufacturerId,
          kind: row.hardware.kind,
          ...(row.hardware.releasedOn !== null
            ? { releasedOn: row.hardware.releasedOn }
            : {}),
          ...(row.hardware.displayName !== null
            ? { displayName: row.hardware.displayName }
            : {}),
          ...(row.hardware.officialUrl !== null
            ? { officialUrl: row.hardware.officialUrl }
            : {}),
          ...(row.hardware.launchPrice !== null
            ? { launchPrice: row.hardware.launchPrice }
            : {}),
          ...(row.hardware.sortOrder !== null
            ? { sortOrder: row.hardware.sortOrder }
            : {}),
        },
        manufacturer: {
          id: row.manufacturer.id,
          name: row.manufacturer.name,
          slug: row.manufacturer.slug,
        },
        architecture: {
          id: row.architecture.id,
          name: row.architecture.name,
          slug: row.architecture.slug,
          manufacturerId: row.architecture.manufacturerId,
        },
        specs: {
          hardwareId: row.specs.hardwareId,
          architectureId: row.specs.architectureId,
          memoryBytes: row.specs.memoryBytes,
          memoryType: row.specs.memoryType,
          ...(row.specs.busWidthBits !== null
            ? { busWidthBits: row.specs.busWidthBits }
            : {}),
          ...(row.specs.bandwidthGBps !== null
            ? { bandwidthGBps: row.specs.bandwidthGBps }
            : {}),
          ...(row.specs.baseClockMHz !== null
            ? { baseClockMHz: row.specs.baseClockMHz }
            : {}),
          ...(row.specs.boostClockMHz !== null
            ? { boostClockMHz: row.specs.boostClockMHz }
            : {}),
          ...(row.specs.boardPowerW !== null
            ? { boardPowerW: row.specs.boardPowerW }
            : {}),
          ...(row.specs.shaderCores !== null
            ? { shaderCores: row.specs.shaderCores }
            : {}),
          ...(row.specs.aiTops !== null ? { aiTops: row.specs.aiTops } : {}),
          ...(row.specs.rayTracingCores !== null
            ? { rayTracingCores: row.specs.rayTracingCores }
            : {}),
          ...(row.specs.cpuCores !== null
            ? { cpuCores: row.specs.cpuCores }
            : {}),
          ...(row.specs.cpuCoreBreakdown !== null
            ? { cpuCoreBreakdown: row.specs.cpuCoreBreakdown }
            : {}),
          ...(row.specs.fp4DensePflops !== null
            ? { fp4DensePflops: row.specs.fp4DensePflops }
            : {}),
        },
      }));
    },

    async getCatalogGpuBySlug(slug: string) {
      const [row] = await db
        .select({
          hardware,
          manufacturer: manufacturers,
          architecture: architectures,
          specs: gpuSpecs,
        })
        .from(gpuSpecs)
        .innerJoin(hardware, eq(gpuSpecs.hardwareId, hardware.id))
        .innerJoin(manufacturers, eq(hardware.manufacturerId, manufacturers.id))
        .innerJoin(architectures, eq(gpuSpecs.architectureId, architectures.id))
        .where(and(eq(hardware.kind, "gpu"), eq(hardware.slug, slug)));

      if (!row) {
        throw new ServiceError(404, "GPU_NOT_FOUND", "GPU record not found");
      }

      const verifiedSpecRevisions = await db
        .select()
        .from(dataRevisions)
        .where(
          and(
            eq(dataRevisions.entity, "gpuSpecs"),
            eq(dataRevisions.recordId, row.hardware.id),
            eq(dataRevisions.status, "verified"),
          ),
        );

      const provenance: Record<string, string> = {};
      for (const [field, rev] of resolveVerifiedHeads(verifiedSpecRevisions)) {
        provenance[field] = rev.id;
      }

      const partnerVariantRows = await db
        .select()
        .from(hardwarePartnerVariants)
        .where(eq(hardwarePartnerVariants.hardwareId, row.hardware.id))
        .orderBy(
          hardwarePartnerVariants.sortOrder,
          hardwarePartnerVariants.slug,
        );

      const deviceRows = await db
        .select()
        .from(hardwareDevices)
        .where(eq(hardwareDevices.hardwareId, row.hardware.id))
        .orderBy(hardwareDevices.sortOrder, hardwareDevices.slug);

      return {
        hardware: {
          id: row.hardware.id,
          name: row.hardware.name,
          slug: row.hardware.slug,
          manufacturerId: row.hardware.manufacturerId,
          kind: row.hardware.kind,
          ...(row.hardware.releasedOn !== null
            ? { releasedOn: row.hardware.releasedOn }
            : {}),
          ...(row.hardware.displayName !== null
            ? { displayName: row.hardware.displayName }
            : {}),
          ...(row.hardware.officialUrl !== null
            ? { officialUrl: row.hardware.officialUrl }
            : {}),
          ...(row.hardware.launchPrice !== null
            ? { launchPrice: row.hardware.launchPrice }
            : {}),
          ...(row.hardware.sortOrder !== null
            ? { sortOrder: row.hardware.sortOrder }
            : {}),
        },
        manufacturer: {
          id: row.manufacturer.id,
          name: row.manufacturer.name,
          slug: row.manufacturer.slug,
        },
        architecture: {
          id: row.architecture.id,
          name: row.architecture.name,
          slug: row.architecture.slug,
          manufacturerId: row.architecture.manufacturerId,
        },
        specs: {
          hardwareId: row.specs.hardwareId,
          architectureId: row.specs.architectureId,
          memoryBytes: row.specs.memoryBytes,
          memoryType: row.specs.memoryType,
          ...(row.specs.busWidthBits !== null
            ? { busWidthBits: row.specs.busWidthBits }
            : {}),
          ...(row.specs.bandwidthGBps !== null
            ? { bandwidthGBps: row.specs.bandwidthGBps }
            : {}),
          ...(row.specs.baseClockMHz !== null
            ? { baseClockMHz: row.specs.baseClockMHz }
            : {}),
          ...(row.specs.boostClockMHz !== null
            ? { boostClockMHz: row.specs.boostClockMHz }
            : {}),
          ...(row.specs.boardPowerW !== null
            ? { boardPowerW: row.specs.boardPowerW }
            : {}),
          ...(row.specs.shaderCores !== null
            ? { shaderCores: row.specs.shaderCores }
            : {}),
          ...(row.specs.aiTops !== null ? { aiTops: row.specs.aiTops } : {}),
          ...(row.specs.rayTracingCores !== null
            ? { rayTracingCores: row.specs.rayTracingCores }
            : {}),
          ...(row.specs.cpuCores !== null
            ? { cpuCores: row.specs.cpuCores }
            : {}),
          ...(row.specs.cpuCoreBreakdown !== null
            ? { cpuCoreBreakdown: row.specs.cpuCoreBreakdown }
            : {}),
          ...(row.specs.fp4DensePflops !== null
            ? { fp4DensePflops: row.specs.fp4DensePflops }
            : {}),
        },
        partnerVariants: partnerVariantRows.map((variant) => ({
          id: variant.id,
          hardwareId: variant.hardwareId,
          brand: variant.brand,
          slug: variant.slug,
          series: variant.series,
          productName: variant.productName,
          dimensions: variant.dimensions,
          slotWidth: variant.slotWidth,
          fanCount: variant.fanCount,
          interfaces: variant.interfaces,
          url: variant.url,
          sortOrder: variant.sortOrder,
          ...(variant.chineseName !== null
            ? { chineseName: variant.chineseName }
            : {}),
        })),
        devices: deviceRows.map((device) => ({
          id: device.id,
          hardwareId: device.hardwareId,
          name: device.name,
          slug: device.slug,
          category: device.category,
          sortOrder: device.sortOrder,
        })),
        provenance,
      };
    },

    async listCatalogCpus() {
      const rows = await db
        .select({
          hardware,
          manufacturer: manufacturers,
          architecture: architectures,
          specs: cpuSpecs,
        })
        .from(cpuSpecs)
        .innerJoin(hardware, eq(cpuSpecs.hardwareId, hardware.id))
        .innerJoin(manufacturers, eq(hardware.manufacturerId, manufacturers.id))
        .innerJoin(architectures, eq(cpuSpecs.architectureId, architectures.id))
        .where(eq(hardware.kind, "cpu"))
        .orderBy(hardware.sortOrder, hardware.slug);

      return rows.map((row) => ({
        hardware: {
          id: row.hardware.id,
          name: row.hardware.name,
          slug: row.hardware.slug,
          manufacturerId: row.hardware.manufacturerId,
          kind: row.hardware.kind,
          ...(row.hardware.releasedOn !== null
            ? { releasedOn: row.hardware.releasedOn }
            : {}),
          ...(row.hardware.displayName !== null
            ? { displayName: row.hardware.displayName }
            : {}),
          ...(row.hardware.officialUrl !== null
            ? { officialUrl: row.hardware.officialUrl }
            : {}),
          ...(row.hardware.launchPrice !== null
            ? { launchPrice: row.hardware.launchPrice }
            : {}),
          ...(row.hardware.sortOrder !== null
            ? { sortOrder: row.hardware.sortOrder }
            : {}),
        },
        manufacturer: {
          id: row.manufacturer.id,
          name: row.manufacturer.name,
          slug: row.manufacturer.slug,
        },
        architecture: {
          id: row.architecture.id,
          name: row.architecture.name,
          slug: row.architecture.slug,
          manufacturerId: row.architecture.manufacturerId,
        },
        specs: {
          hardwareId: row.specs.hardwareId,
          architectureId: row.specs.architectureId,
          series: row.specs.series,
          socket: row.specs.socket,
          processNode: row.specs.processNode,
          memorySupport: row.specs.memorySupport,
          totalCores: row.specs.totalCores,
          pCores: row.specs.pCores,
          eCores: row.specs.eCores,
          threads: row.specs.threads,
          baseClockGhz: row.specs.baseClockGhz,
          maxTurboGhz: row.specs.maxTurboGhz,
          l3CacheMb: row.specs.l3CacheMb,
          integratedGpu: row.specs.integratedGpu,
          npuTops: row.specs.npuTops,
          basePowerW: row.specs.basePowerW,
          maxTurboPowerW: row.specs.maxTurboPowerW,
          launchPriceUsd: row.specs.launchPriceUsd,
        },
      }));
    },

    async listCatalogMotherboards() {
      const rows = await db
        .select({
          hardware,
          manufacturer: manufacturers,
          specs: motherboardSpecs,
        })
        .from(motherboardSpecs)
        .innerJoin(hardware, eq(motherboardSpecs.hardwareId, hardware.id))
        .innerJoin(manufacturers, eq(hardware.manufacturerId, manufacturers.id))
        .where(eq(hardware.kind, "motherboard"))
        .orderBy(hardware.sortOrder, hardware.slug);

      return rows.map((row) => ({
        hardware: {
          id: row.hardware.id,
          name: row.hardware.name,
          slug: row.hardware.slug,
          manufacturerId: row.hardware.manufacturerId,
          kind: row.hardware.kind,
          ...(row.hardware.releasedOn !== null
            ? { releasedOn: row.hardware.releasedOn }
            : {}),
          ...(row.hardware.displayName !== null
            ? { displayName: row.hardware.displayName }
            : {}),
          ...(row.hardware.officialUrl !== null
            ? { officialUrl: row.hardware.officialUrl }
            : {}),
          ...(row.hardware.launchPrice !== null
            ? { launchPrice: row.hardware.launchPrice }
            : {}),
          ...(row.hardware.sortOrder !== null
            ? { sortOrder: row.hardware.sortOrder }
            : {}),
        },
        manufacturer: {
          id: row.manufacturer.id,
          name: row.manufacturer.name,
          slug: row.manufacturer.slug,
        },
        specs: {
          hardwareId: row.specs.hardwareId,
          platform: row.specs.platform as MotherboardSpecs["platform"],
          series: row.specs.series,
          chipset: row.specs.chipset,
          socket: row.specs.socket,
          formFactor: row.specs.formFactor,
          memory: row.specs.memory,
          m2Slots: row.specs.m2Slots,
          networking: row.specs.networking,
        } satisfies MotherboardSpecs,
      }));
    },

    async getCatalogMotherboardBySlug(slug: string) {
      const [row] = await db
        .select({
          hardware,
          manufacturer: manufacturers,
          specs: motherboardSpecs,
        })
        .from(motherboardSpecs)
        .innerJoin(hardware, eq(motherboardSpecs.hardwareId, hardware.id))
        .innerJoin(manufacturers, eq(hardware.manufacturerId, manufacturers.id))
        .where(and(eq(hardware.kind, "motherboard"), eq(hardware.slug, slug)));

      if (!row) {
        throw new ServiceError(
          404,
          "MOTHERBOARD_NOT_FOUND",
          "Motherboard record not found",
        );
      }

      const verified = await db
        .select()
        .from(dataRevisions)
        .where(
          and(
            eq(dataRevisions.entity, "motherboardSpecs"),
            eq(dataRevisions.recordId, row.hardware.id),
            eq(dataRevisions.status, "verified"),
          ),
        );
      const provenance: Record<string, string> = {};
      for (const [field, rev] of resolveVerifiedHeads(verified)) {
        provenance[field] = rev.id;
      }

      return {
        hardware: {
          id: row.hardware.id,
          name: row.hardware.name,
          slug: row.hardware.slug,
          manufacturerId: row.hardware.manufacturerId,
          kind: row.hardware.kind,
          ...(row.hardware.releasedOn !== null
            ? { releasedOn: row.hardware.releasedOn }
            : {}),
          ...(row.hardware.displayName !== null
            ? { displayName: row.hardware.displayName }
            : {}),
          ...(row.hardware.officialUrl !== null
            ? { officialUrl: row.hardware.officialUrl }
            : {}),
          ...(row.hardware.launchPrice !== null
            ? { launchPrice: row.hardware.launchPrice }
            : {}),
          ...(row.hardware.sortOrder !== null
            ? { sortOrder: row.hardware.sortOrder }
            : {}),
        },
        manufacturer: {
          id: row.manufacturer.id,
          name: row.manufacturer.name,
          slug: row.manufacturer.slug,
        },
        specs: {
          hardwareId: row.specs.hardwareId,
          platform: row.specs.platform as MotherboardSpecs["platform"],
          series: row.specs.series,
          chipset: row.specs.chipset,
          socket: row.specs.socket,
          formFactor: row.specs.formFactor,
          memory: row.specs.memory,
          m2Slots: row.specs.m2Slots,
          networking: row.specs.networking,
        } satisfies MotherboardSpecs,
        provenance,
      };
    },
  };
}

export type HardwareCatalogOperations = ReturnType<
  typeof createHardwareCatalog
>;
