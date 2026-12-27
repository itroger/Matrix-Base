import { createDatabase } from "@matrix-base/database";
import { createCatalogService } from "./services/catalog-service";
import { createEmbeddingProviderFromEnv } from "./services/embedding-service";
import { createSemanticService } from "./services/semantic-service";

const connectionString = Bun.env.DATABASE_URL ?? "";
if (!connectionString) {
  throw new Error("DATABASE_URL is required to rebuild semantic embeddings");
}

const database = createDatabase(connectionString);
const provider = createEmbeddingProviderFromEnv();
const semantic = createSemanticService({
  db: database.db,
  catalog: createCatalogService(database.db),
  provider,
});

try {
  const result = await semantic.reindex();
  console.log(
    JSON.stringify({
      status: "ok",
      provider: provider.name,
      dimensions: provider.dimensions,
      ...result,
    }),
  );
} finally {
  await database.close();
}
