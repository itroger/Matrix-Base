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
  inArray,
  manufacturers,
  motherboardSpecs,
} from "@matrix-base/database";

import { ServiceError } from "../../errors";
import { project, resolveVerifiedHeads } from "./shared";

export function createHardwareCatalog(db: Database) {
  async function readProvenance(
    recordId: string,
    entity: "gpuSpecs" | "motherboardSpecs",
  ) {
    const rows = await db
      .select()
      .from(dataRevisions)
      .where(
        and(
          inArray(dataRevisions.entity, ["hardware", entity]),
          eq(dataRevisions.recordId, recordId),
          eq(dataRevisions.status, "verified"),
        ),
      );
    return Object.fromEntries(
      [...resolveVerifiedHeads(rows)].map(([field, head]) => [field, head.id]),
    );
  }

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
        hardware: project("hardware", row.hardware),
        manufacturer: project("manufacturer", row.manufacturer),
        architecture: project("architecture", row.architecture),
        specs: project("gpuSpecs", row.specs),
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

      const provenance = await readProvenance(row.hardware.id, "gpuSpecs");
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
        hardware: project("hardware", row.hardware),
        manufacturer: project("manufacturer", row.manufacturer),
        architecture: project("architecture", row.architecture),
        specs: project("gpuSpecs", row.specs),
        partnerVariants: partnerVariantRows.map((row) =>
          project("hardwarePartnerVariant", row),
        ),
        devices: deviceRows.map((row) => project("hardwareDevice", row)),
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
        hardware: project("hardware", row.hardware),
        manufacturer: project("manufacturer", row.manufacturer),
        architecture: project("architecture", row.architecture),
        specs: project("cpuSpecs", row.specs),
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
        hardware: project("hardware", row.hardware),
        manufacturer: project("manufacturer", row.manufacturer),
        specs: project("motherboardSpecs", row.specs),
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

      const provenance = await readProvenance(
        row.hardware.id,
        "motherboardSpecs",
      );
      return {
        hardware: project("hardware", row.hardware),
        manufacturer: project("manufacturer", row.manufacturer),
        specs: project("motherboardSpecs", row.specs),
        provenance,
      };
    },
  };
}

export type HardwareCatalogOperations = ReturnType<
  typeof createHardwareCatalog
>;
