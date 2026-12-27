import { createDatabase } from "@matrix-base/database";
import { createCatalogService } from "./services/catalog-service";
import {
  createMeilisearchClient,
  createSearchIndex,
} from "./services/search-service";

const connectionString = Bun.env.DATABASE_URL ?? "";
if (!connectionString) {
  throw new Error("DATABASE_URL is required to rebuild the search index");
}

const meiliUrl = Bun.env.MEILI_URL;
if (!meiliUrl) {
  throw new Error("MEILI_URL is required to rebuild the search index");
}

const database = createDatabase(connectionString);
const meili = createMeilisearchClient({
  baseUrl: meiliUrl,
  ...(Bun.env.MEILI_MASTER_KEY ? { apiKey: Bun.env.MEILI_MASTER_KEY } : {}),
  ...(Bun.env.MEILI_INDEX ? { indexUid: Bun.env.MEILI_INDEX } : {}),
});
const searchIndex = createSearchIndex({
  catalog: createCatalogService(database.db),
  meili,
});

try {
  const result = await searchIndex.reindex();
  console.log(
    JSON.stringify({
      status: "ok",
      index: meili.indexUid,
      documents: result.documents,
      byType: result.byType,
    }),
  );
} finally {
  await database.close();
}
