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
import { createCatalogService } from "./services/catalog-service";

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

const app = createApp(database?.ready ?? (async () => false), {
  catalog: database ? createCatalogService(database.db) : undefined,
  resolveActor: createCompositeActorResolver(resolvers),
  authHandler: auth ? (req) => auth.handler(req) : undefined,
});
Bun.serve({ port, hostname: "127.0.0.1", fetch: app.fetch });
console.log(`MatrixBase API listening at http://localhost:${port}`);
