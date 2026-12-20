import {
  auditEvents,
  authUsers,
  contentSubmissions,
  createDatabase,
  dataRevisions,
  dataSources,
  eq,
  inArray,
  technologies,
} from "@matrixbase/database";

interface CleanupPayload {
  technologyId?: string;
  recordIds?: string[];
  revisionIds?: string[];
  sourceId?: string;
  sourceIds?: string[];
  email?: string;
}

const raw = process.argv[2];
if (!raw) {
  console.error("Usage: cleanup-e2e.ts '<json payload>'");
  process.exit(1);
}
const payload = JSON.parse(raw) as CleanupPayload;
const connectionString = Bun.env.DATABASE_URL ?? "";
if (!connectionString) {
  console.error("DATABASE_URL is required for cleanup-e2e.ts");
  process.exit(1);
}

const database = createDatabase(connectionString);

try {
  const auditTargetIds = [
    ...(payload.revisionIds ?? []),
    ...(payload.technologyId ? [payload.technologyId] : []),
  ];
  if (auditTargetIds.length > 0) {
    await database.db
      .delete(auditEvents)
      .where(inArray(auditEvents.targetId, auditTargetIds));
  }
  const sourceIds = [
    ...(payload.sourceId ? [payload.sourceId] : []),
    ...(payload.sourceIds ?? []),
  ];
  const recordIds = [
    ...(payload.technologyId ? [payload.technologyId] : []),
    ...(payload.recordIds ?? []),
  ];
  // Submissions reference sources with ON DELETE RESTRICT, so remove them
  // before deleting revision/source fixtures.
  if (sourceIds.length > 0) {
    await database.db
      .delete(contentSubmissions)
      .where(inArray(contentSubmissions.sourceId, sourceIds));
  }
  if (recordIds.length > 0) {
    await database.db
      .delete(contentSubmissions)
      .where(inArray(contentSubmissions.recordId, recordIds));
  }
  if (payload.revisionIds && payload.revisionIds.length > 0) {
    await database.db
      .delete(dataRevisions)
      .where(inArray(dataRevisions.id, payload.revisionIds));
  }
  if (payload.technologyId) {
    await database.db
      .delete(technologies)
      .where(eq(technologies.id, payload.technologyId));
  }
  if (sourceIds.length > 0) {
    await database.db
      .delete(dataSources)
      .where(inArray(dataSources.id, sourceIds));
  }
  if (payload.email) {
    await database.db
      .delete(authUsers)
      .where(eq(authUsers.email, payload.email));
  }
  console.log(JSON.stringify({ status: "cleaned" }));
} finally {
  await database.close();
}
