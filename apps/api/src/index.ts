import { createDatabase } from "@matrixbase/database";
import { createApp } from "./app";
import { createBearerActorResolver } from "./auth";
import { createCatalogService } from "./services/catalog-service";

const port = Number(Bun.env.API_PORT ?? 4000);
if (!Number.isInteger(port) || port < 1 || port > 65535) {
  throw new Error("API_PORT must be a valid TCP port");
}

const database = Bun.env.DATABASE_URL
  ? createDatabase(Bun.env.DATABASE_URL)
  : undefined;
const app = createApp(database?.ready ?? (async () => false), {
  catalog: database ? createCatalogService(database.db) : undefined,
  resolveActor: createBearerActorResolver(Bun.env.REVIEWER_TOKENS),
});
Bun.serve({ port, hostname: "127.0.0.1", fetch: app.fetch });
console.log(`MatrixBase API listening at http://localhost:${port}`);
