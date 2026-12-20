import { SQL } from "bun";
import { drizzle } from "drizzle-orm/bun-sql";

export function createDatabase(connectionString: string) {
  if (!connectionString) throw new Error("DATABASE_URL is required");
  const client = new SQL(connectionString);
  return { db: drizzle(client), close: () => client.close() };
}
