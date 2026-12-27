import assert from "node:assert/strict";
import {
  authUsers,
  createDatabase,
  dataRevisions,
  dataSources,
  eq,
  inArray,
  manufacturers,
} from "@matrixbase/database";
import {
  AuthActorResponse,
  DataRevision,
  PublishRecordResponse,
  UuidParam,
} from "@matrixbase/schemas";
import { createApp } from "./app";
import {
  createBearerActorResolver,
  createCompositeActorResolver,
} from "./auth";
import {
  createBetterAuthActorResolver,
  createMatrixBaseAuth,
} from "./better-auth";
import { createCatalogService } from "./services/catalog-service";

const connectionString = Bun.env.DATABASE_URL ?? "";
if (!connectionString) {
  throw new Error("DATABASE_URL is required for Auth verification");
}

const database = createDatabase(connectionString);
const auth = createMatrixBaseAuth({
  db: database.db,
  secret: "auth-verification-ephemeral-secret-key-0123456789",
  baseURL: "http://localhost:3080",
  trustedOrigins: ["http://localhost:3000", "http://localhost:3080"],
});

const serviceToken = "auth-service-submitter-token-0001";
const serviceActorId = "00000000-0000-4000-8000-000000000701";

const app = createApp(database.ready, {
  catalog: createCatalogService(database.db),
  rateLimit: { enabled: false },
  resolveActor: createCompositeActorResolver([
    createBetterAuthActorResolver(auth),
    createBearerActorResolver(
      JSON.stringify({
        [serviceToken]: { actorId: serviceActorId, role: "submitter" },
      }),
    ),
  ]),
  authHandler: (req) => auth.handler(req),
});

const suffix = crypto.randomUUID().slice(0, 8);
const testEmail = `auth-reviewer-${suffix}@matrixbase.test`;
const fixtureManufacturerId = crypto.randomUUID();
const fixtureSourceId = crypto.randomUUID();
let createdUserId: string | null = null;
const createdRevisionIds: string[] = [];

function extractCookieHeader(response: Response): string {
  const setCookies = response.headers.getSetCookie();
  return setCookies
    .map((raw) => raw.split(";")[0]?.trim())
    .filter(Boolean)
    .join("; ");
}

try {
  // 1. Self-registration cannot escalate role (input: false)
  const escalatedAttempt = await app.request(
    "http://localhost:3080/api/auth/sign-up/email",
    {
      method: "POST",
      headers: {
        "content-type": "application/json",
        origin: "http://localhost:3000",
      },
      body: JSON.stringify({
        name: "Escalation Attempt",
        email: testEmail,
        password: "StrongTestPassword!2026",
        role: "admin",
      }),
    },
  );

  let sessionCookie = "";
  if (escalatedAttempt.status === 400) {
    // Better Auth rejected forbidden role input outright — register cleanly without role
    const cleanSignup = await app.request(
      "http://localhost:3080/api/auth/sign-up/email",
      {
        method: "POST",
        headers: {
          "content-type": "application/json",
          origin: "http://localhost:3000",
        },
        body: JSON.stringify({
          name: "Auth Verification User",
          email: testEmail,
          password: "StrongTestPassword!2026",
        }),
      },
    );
    const bodyText = await cleanSignup.text();
    assert.equal(cleanSignup.status, 200, `Clean sign-up failed: ${bodyText}`);
    sessionCookie = extractCookieHeader(cleanSignup);
    const payload = JSON.parse(bodyText) as { user: { id: string } };
    createdUserId = payload.user.id;
  } else {
    const bodyText = await escalatedAttempt.text();
    assert.equal(escalatedAttempt.status, 200, `Sign-up failed: ${bodyText}`);
    sessionCookie = extractCookieHeader(escalatedAttempt);
    const payload = JSON.parse(bodyText) as { user: { id: string } };
    createdUserId = payload.user.id;
  }

  assert.ok(createdUserId, "Expected created user ID");
  assert.ok(
    UuidParam.safeParse(createdUserId).success,
    `Better Auth user ID must be a valid UUID, got ${createdUserId}`,
  );
  assert.ok(sessionCookie.includes("better-auth"), "Expected session cookie");

  // 2. Session resolves as fail-closed 'submitter' role
  const meSubmitterRes = await app.request(
    "http://localhost:3080/api/v1/auth/me",
    {
      headers: { cookie: sessionCookie },
    },
  );
  assert.equal(meSubmitterRes.status, 200);
  const meSubmitter = AuthActorResponse.parse(await meSubmitterRes.json());
  assert.equal(meSubmitter.authenticated, true);
  if (!meSubmitter.authenticated) throw new Error("unreachable");
  assert.equal(meSubmitter.actor.actorId, createdUserId);
  assert.equal(meSubmitter.actor.role, "submitter");
  assert.equal(meSubmitter.actor.authMethod, "session");

  // 3. Submitter session can submit pending revisions, but CANNOT review or publish
  const sourcePayload = {
    id: fixtureSourceId,
    kind: "official",
    publisher: "Auth Fixture Vendor",
    url: "https://example.org/auth-fixture",
    retrievedAt: "2026-12-20T12:00:00Z",
    locator: "Header",
  };

  const submitWithCookie = async (field: string, value: string) => {
    const res = await app.request("http://localhost:3080/api/v1/revisions", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        cookie: sessionCookie,
      },
      body: JSON.stringify({
        entity: "manufacturer",
        recordId: fixtureManufacturerId,
        field,
        value,
        rawValue: value,
        source: sourcePayload,
      }),
    });
    const bodyText = await res.text();
    assert.equal(res.status, 201, `Submit failed: ${bodyText}`);
    const rev = DataRevision.parse(JSON.parse(bodyText));
    createdRevisionIds.push(rev.id);
    return rev;
  };

  const validNameRev = await submitWithCookie("name", `Auth Vendor ${suffix}`);
  const wrongNameRev = await submitWithCookie("name", `Wrong Claim ${suffix}`);
  const slugRev = await submitWithCookie("slug", `auth-vendor-${suffix}`);

  const forbiddenReview = await app.request(
    `http://localhost:3080/api/v1/revisions/${validNameRev.id}/review`,
    {
      method: "POST",
      headers: {
        "content-type": "application/json",
        cookie: sessionCookie,
      },
      body: JSON.stringify({ decision: "verify" }),
    },
  );
  assert.equal(forbiddenReview.status, 403);

  const forbiddenPublish = await app.request(
    "http://localhost:3080/api/v1/publish",
    {
      method: "POST",
      headers: {
        "content-type": "application/json",
        cookie: sessionCookie,
      },
      body: JSON.stringify({
        entity: "manufacturer",
        recordId: fixtureManufacturerId,
      }),
    },
  );
  assert.equal(forbiddenPublish.status, 403);

  // 4. Promote user to 'reviewer' in PostgreSQL and verify/reject/publish via session cookie
  await database.db
    .update(authUsers)
    .set({ role: "reviewer", updatedAt: new Date() })
    .where(eq(authUsers.id, createdUserId));

  const meReviewerRes = await app.request(
    "http://localhost:3080/api/v1/auth/me",
    {
      headers: { cookie: sessionCookie },
    },
  );
  const meReviewer = AuthActorResponse.parse(await meReviewerRes.json());
  assert.equal(meReviewer.authenticated, true);
  if (meReviewer.authenticated) {
    assert.equal(meReviewer.actor.role, "reviewer");
  }

  const rejectRes = await app.request(
    `http://localhost:3080/api/v1/revisions/${wrongNameRev.id}/review`,
    {
      method: "POST",
      headers: {
        "content-type": "application/json",
        cookie: sessionCookie,
      },
      body: JSON.stringify({
        decision: "reject",
        reason: "Contradicts primary datasheet",
      }),
    },
  );
  assert.equal(rejectRes.status, 200);
  const rejected = DataRevision.parse(await rejectRes.json());
  assert.equal(rejected.review.status, "rejected");
  if (rejected.review.status === "rejected") {
    assert.equal(rejected.review.reviewerId, createdUserId);
  }

  for (const revId of [validNameRev.id, slugRev.id]) {
    const verifyRes = await app.request(
      `http://localhost:3080/api/v1/revisions/${revId}/review`,
      {
        method: "POST",
        headers: {
          "content-type": "application/json",
          cookie: sessionCookie,
        },
        body: JSON.stringify({ decision: "verify" }),
      },
    );
    assert.equal(verifyRes.status, 200);
    const verified = DataRevision.parse(await verifyRes.json());
    assert.equal(verified.review.status, "verified");
    if (verified.review.status === "verified") {
      assert.equal(verified.review.reviewerId, createdUserId);
    }
  }

  const publishRes = await app.request("http://localhost:3080/api/v1/publish", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      cookie: sessionCookie,
    },
    body: JSON.stringify({
      entity: "manufacturer",
      recordId: fixtureManufacturerId,
    }),
  });
  assert.equal(publishRes.status, 200);
  const published = PublishRecordResponse.parse(await publishRes.json());
  assert.equal(published.provenance.name, validNameRev.id);

  // 5. Service bearer token coexistence still works
  const serviceMeRes = await app.request(
    "http://localhost:3080/api/v1/auth/me",
    {
      headers: { authorization: `Bearer ${serviceToken}` },
    },
  );
  const serviceMe = AuthActorResponse.parse(await serviceMeRes.json());
  assert.equal(serviceMe.authenticated, true);
  if (serviceMe.authenticated) {
    assert.equal(serviceMe.actor.actorId, serviceActorId);
    assert.equal(serviceMe.actor.authMethod, "bearer");
  }

  console.log(
    "Auth Better Auth session RBAC, privilege-escalation guard, review, and publication OK",
  );
} finally {
  await database.db
    .delete(manufacturers)
    .where(eq(manufacturers.id, fixtureManufacturerId));
  if (createdRevisionIds.length > 0) {
    await database.db
      .delete(dataRevisions)
      .where(inArray(dataRevisions.id, createdRevisionIds));
  }
  await database.db
    .delete(dataSources)
    .where(eq(dataSources.id, fixtureSourceId));
  await database.db.delete(authUsers).where(eq(authUsers.email, testEmail));
  if (createdUserId) {
    await database.db.delete(authUsers).where(eq(authUsers.id, createdUserId));
  }
  await database.close();
}
