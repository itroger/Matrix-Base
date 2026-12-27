import { authUsers, createDatabase, sql } from "@matrix-base/database";
import { ActorRoleSchema } from "@matrix-base/schemas";

const [emailArg, roleArg] = process.argv.slice(2);
if (!emailArg || !roleArg) {
  console.error(
    "Usage: bun run auth:role -- <email> <submitter|reviewer|admin>",
  );
  process.exit(1);
}

const parsedRole = ActorRoleSchema.safeParse(roleArg.trim());
if (!parsedRole.success) {
  console.error("Role must be one of: submitter, reviewer, admin");
  process.exit(1);
}

const connectionString = Bun.env.DATABASE_URL ?? "";
if (!connectionString) {
  console.error("DATABASE_URL is required");
  process.exit(1);
}

const database = createDatabase(connectionString);
try {
  const [updated] = await database.db
    .update(authUsers)
    .set({
      role: parsedRole.data,
      updatedAt: new Date(),
    })
    .where(sql`lower(${authUsers.email}) = lower(${emailArg.trim()})`)
    .returning({
      id: authUsers.id,
      email: authUsers.email,
      role: authUsers.role,
    });

  if (!updated) {
    console.error(`No Better Auth user found with email: ${emailArg}`);
    process.exit(1);
  }

  console.log(
    `Updated user ${updated.email} (${updated.id}) to role '${updated.role}'.`,
  );
} finally {
  await database.close();
}
