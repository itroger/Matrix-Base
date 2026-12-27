export * from "./schema/auth";
export * from "./schema/benchmarks";
export * from "./schema/content";
export * from "./schema/hardware";
export * from "./schema/models";
export * from "./schema/revisions";
export * from "./schema/shared";

import {
  authAccounts,
  authSessions,
  authUsers,
  authVerifications,
} from "./schema/auth";
import { benchmarkResults, benchmarks } from "./schema/benchmarks";
import { marketObservations, technologies } from "./schema/content";
import {
  architectures,
  cpuSpecs,
  gpuSpecs,
  hardware,
  hardwareDevices,
  hardwarePartnerVariants,
  manufacturers,
  motherboardSpecs,
} from "./schema/hardware";
import { aiModels, modelVariants } from "./schema/models";
import {
  dataRevisions,
  dataSources,
  jobRuns,
  revisionEvidence,
  semanticDocuments,
} from "./schema/revisions";
import {
  actorRoleEnum,
  dataSourceKindEnum,
  domainEntityEnum,
  hardwareKindEnum,
  reviewStatusEnum,
} from "./schema/shared";

export const schema = {
  hardwareKindEnum,
  dataSourceKindEnum,
  domainEntityEnum,
  reviewStatusEnum,
  actorRoleEnum,
  manufacturers,
  architectures,
  hardware,
  gpuSpecs,
  cpuSpecs,
  hardwarePartnerVariants,
  motherboardSpecs,
  hardwareDevices,
  aiModels,
  modelVariants,
  benchmarks,
  benchmarkResults,
  technologies,
  marketObservations,
  dataSources,
  dataRevisions,
  revisionEvidence,
  jobRuns,
  semanticDocuments,
  authUsers,
  authSessions,
  authAccounts,
  authVerifications,
};
