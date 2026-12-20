import { resolve } from "node:path";
import { migrate } from "drizzle-orm/bun-sql/migrator";
import { createDatabase } from "./index";

const connectionString = Bun.env.DATABASE_URL ?? "";
const migrationsFolder = resolve(import.meta.dir, "../drizzle");

const database = createDatabase(connectionString);
try {
  await migrate(database.db, { migrationsFolder });
  console.log("Database migrations applied");
} finally {
  await database.close();
}
