import { SQL } from "bun";
import { drizzle } from "drizzle-orm/bun-sql";
import * as schema from "./schema";

export function createDatabase(connectionString: string) {
  if (!connectionString) throw new Error("DATABASE_URL is required");
  const client = new SQL(connectionString, {
    max: 10,
    idleTimeout: 30,
    connectionTimeout: 3,
  });
  return {
    db: drizzle(client, { schema }),
    async ready() {
      const [row] =
        await client`SELECT EXISTS (SELECT FROM pg_extension WHERE extname = 'vector') AS installed`;
      return row?.installed === true;
    },
    close: () => client.close(),
  };
}

export { and, desc, eq, inArray, notInArray, sql } from "drizzle-orm";
export type Database = ReturnType<typeof createDatabase>["db"];
export * from "./schema";
