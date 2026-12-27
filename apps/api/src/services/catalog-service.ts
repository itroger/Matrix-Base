import type { Database } from "@matrix-base/database";
import type {
  CatalogBenchmarkItem,
  CatalogCpuItem,
  CatalogGpuItem,
  CatalogMarketObservationItem,
  CatalogModelItem,
  CatalogMotherboardItem,
  CatalogTechnologyItem,
  CreateRevisionRequest,
  DataRevision,
  DomainEntityName,
  MarketObservation,
  PublishRecordResponse,
  ReviewDecisionRequest,
  RevisionQuery,
  Technology,
} from "@matrix-base/schemas";
import type { AuthenticatedActor } from "../auth";
import { createBenchmarkCatalog } from "./catalog/benchmarks";
import { createContentCatalog } from "./catalog/content";
import { createHardwareCatalog } from "./catalog/hardware";
import { createModelCatalog } from "./catalog/models";
import { createPublisher } from "./catalog/publisher";
import { createRevisionOperations } from "./catalog/revisions";
import { createTxRunner, toDomainRevision } from "./catalog/shared";

export { toDomainRevision };

export interface CatalogService {
  submitRevision(input: CreateRevisionRequest): Promise<DataRevision>;
  reviewRevision(
    revisionId: string,
    decision: ReviewDecisionRequest,
    reviewer: AuthenticatedActor,
  ): Promise<DataRevision>;
  publishRecord(
    entity: DomainEntityName,
    recordId: string,
  ): Promise<PublishRecordResponse>;
  listRevisions(query: RevisionQuery): Promise<DataRevision[]>;
  getRevision(revisionId: string): Promise<DataRevision>;
  listCatalogGpus(): Promise<CatalogGpuItem[]>;
  getCatalogGpuBySlug(slug: string): Promise<CatalogGpuItem>;
  listCatalogCpus(): Promise<CatalogCpuItem[]>;
  listCatalogMotherboards(): Promise<CatalogMotherboardItem[]>;
  getCatalogMotherboardBySlug(slug: string): Promise<CatalogMotherboardItem>;
  listCatalogModels(): Promise<CatalogModelItem[]>;
  getCatalogModelBySlug(slug: string): Promise<CatalogModelItem>;
  listCatalogBenchmarks(): Promise<CatalogBenchmarkItem[]>;
  getCatalogBenchmarkBySlug(slug: string): Promise<CatalogBenchmarkItem>;
  listCatalogTechnologies(): Promise<Technology[]>;
  getCatalogTechnologyBySlug(slug: string): Promise<CatalogTechnologyItem>;
  listCatalogMarketObservations(): Promise<MarketObservation[]>;
  getCatalogMarketObservationBySlug(
    slug: string,
  ): Promise<CatalogMarketObservationItem>;
}

export function createCatalogService(db: Database): CatalogService {
  const runTx = createTxRunner(db);
  return {
    ...createRevisionOperations(db, runTx),
    ...createPublisher(runTx),
    ...createHardwareCatalog(db),
    ...createModelCatalog(db),
    ...createBenchmarkCatalog(db),
    ...createContentCatalog(db),
  };
}
