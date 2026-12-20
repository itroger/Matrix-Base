import { createDatabase } from "@matrixbase/database";
import { createApp } from "./app";
import {
  type ActorResolver,
  createBearerActorResolver,
  createCompositeActorResolver,
} from "./auth";
import {
  createBetterAuthActorResolver,
  createMatrixBaseAuth,
} from "./better-auth";
import {
  createCachedCatalogService,
  createValkeyCache,
} from "./services/cache-service";
import { createCatalogService } from "./services/catalog-service";
import {
  createMeilisearchClient,
  createSearchIndex,
} from "./services/search-service";

const port = Number(Bun.env.API_PORT ?? 4000);
if (!Number.isInteger(port) || port < 1 || port > 65535) {
  throw new Error("API_PORT must be a valid TCP port");
}

const database = Bun.env.DATABASE_URL
  ? createDatabase(Bun.env.DATABASE_URL)
  : undefined;

const auth =
  database && Bun.env.BETTER_AUTH_SECRET
    ? createMatrixBaseAuth({
        db: database.db,
        secret: Bun.env.BETTER_AUTH_SECRET,
        baseURL: Bun.env.BETTER_AUTH_URL ?? `http://localhost:${port}`,
        trustedOrigins: Bun.env.BETTER_AUTH_TRUSTED_ORIGINS
          ? Bun.env.BETTER_AUTH_TRUSTED_ORIGINS.split(",").map((s) => s.trim())
          : undefined,
      })
    : undefined;

const resolvers: ActorResolver[] = [];
if (auth) {
  resolvers.push(createBetterAuthActorResolver(auth));
}
resolvers.push(createBearerActorResolver(Bun.env.REVIEWER_TOKENS));

const rawCatalog = database ? createCatalogService(database.db) : undefined;
const search =
  rawCatalog && Bun.env.MEILI_URL
    ? createSearchIndex({
        catalog: rawCatalog,
        meili: createMeilisearchClient({
          baseUrl: Bun.env.MEILI_URL,
          ...(Bun.env.MEILI_MASTER_KEY
            ? { apiKey: Bun.env.MEILI_MASTER_KEY }
            : {}),
          ...(Bun.env.MEILI_INDEX ? { indexUid: Bun.env.MEILI_INDEX } : {}),
        }),
      })
    : undefined;
const cacheStore = Bun.env.VALKEY_URL
  ? createValkeyCache(Bun.env.VALKEY_URL)
  : undefined;
const catalog = rawCatalog
  ? createCachedCatalogService(rawCatalog, {
      cache: cacheStore,
      onPublished: search
        ? (event) => search.syncPublishedRecord(event.entity, event.recordId)
        : undefined,
    })
  : undefined;

const app = createApp(database?.ready ?? (async () => false), {
  catalog,
  search,
  resolveActor: createCompositeActorResolver(resolvers),
  authHandler: auth ? (req) => auth.handler(req) : undefined,
});
Bun.serve({ port, hostname: "127.0.0.1", fetch: app.fetch });
console.log(`MatrixBase API listening at http://localhost:${port}`);
