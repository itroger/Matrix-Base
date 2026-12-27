import { expect, test } from "bun:test";
import type { CreateRevisionRequest, DataRevision } from "@matrix-base/schemas";
import { type FetchLike, submitRevisions } from "./client";
import {
  ConfigurationError,
  RevisionSubmissionError,
  RevisionValidationError,
} from "./errors";
import { buildGpuRevisions } from "./revisions";
import { gpuManifestFixture } from "./test-fixtures";

function jsonResponse(body: unknown, status: number): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });
}

function pendingRevision(payload: CreateRevisionRequest): DataRevision {
  return {
    id: payload.id ?? crypto.randomUUID(),
    entity: payload.entity,
    recordId: payload.recordId,
    field: payload.field,
    value: payload.value,
    source: payload.source,
    rawValue: payload.rawValue,
    ...(payload.rawUnit ? { rawUnit: payload.rawUnit } : {}),
    review: { status: "pending" },
  };
}

test("submitRevisions posts pending payloads with bearer authentication", async () => {
  const bundle = buildGpuRevisions(gpuManifestFixture);
  const received: Array<{ url: string; init?: RequestInit }> = [];
  const fetchImpl: FetchLike = async (url, init) => {
    received.push({ url, ...(init ? { init } : {}) });
    const payload = JSON.parse(String(init?.body)) as CreateRevisionRequest;
    return jsonResponse(pendingRevision(payload), 201);
  };

  const created = await submitRevisions(bundle.revisions.slice(0, 2), {
    apiUrl: "http://127.0.0.1:3080/",
    token: "test-submitter-token-1234",
    fetchImpl,
  });

  expect(created).toHaveLength(2);
  expect(received).toHaveLength(2);
  expect(received[0]?.url).toBe("http://127.0.0.1:3080/api/v1/revisions");
  const headers = new Headers(received[0]?.init?.headers);
  expect(headers.get("authorization")).toBe("Bearer test-submitter-token-1234");
  expect(headers.get("content-type")).toBe("application/json");
  const body = JSON.parse(
    String(received[0]?.init?.body),
  ) as CreateRevisionRequest & Record<string, unknown>;
  expect(body.entity).toBe("manufacturer");
  expect(body.id).toBe(bundle.revisions[0]?.id);
  expect("status" in body).toBe(false);
  expect("review" in body).toBe(false);
  expect(
    created.every((revision) => revision.review.status === "pending"),
  ).toBe(true);
});

test("submitRevisions requires configuration for live submission", async () => {
  const bundle = buildGpuRevisions(gpuManifestFixture);
  let called = false;
  const fetchImpl: FetchLike = async () => {
    called = true;
    return jsonResponse({}, 500);
  };
  await expect(
    submitRevisions(bundle.revisions.slice(0, 1), {
      apiUrl: "",
      token: "token-1234567890",
      fetchImpl,
    }),
  ).rejects.toBeInstanceOf(ConfigurationError);
  await expect(
    submitRevisions(bundle.revisions.slice(0, 1), {
      apiUrl: "http://127.0.0.1:3080",
      token: "   ",
      fetchImpl,
    }),
  ).rejects.toBeInstanceOf(ConfigurationError);
  await expect(
    submitRevisions(bundle.revisions.slice(0, 1), {
      apiUrl: "http://127.0.0.1:3080?debug=1",
      token: "token-1234567890",
      fetchImpl,
    }),
  ).rejects.toBeInstanceOf(ConfigurationError);
  await expect(
    submitRevisions(bundle.revisions.slice(0, 1), {
      apiUrl: "http://127.0.0.1:3080#fragment",
      token: "token-1234567890",
      fetchImpl,
    }),
  ).rejects.toBeInstanceOf(ConfigurationError);
  expect(called).toBe(false);
});

test("submitRevisions validates every payload before making network calls", async () => {
  const bundle = buildGpuRevisions(gpuManifestFixture);
  const target = bundle.revisions[0];
  if (!target) throw new Error("Expected fixture revision");
  let called = false;
  const fetchImpl: FetchLike = async () => {
    called = true;
    return jsonResponse({}, 201);
  };
  const invalid = { ...target, field: "id" } as CreateRevisionRequest;
  await expect(
    submitRevisions([target, invalid], {
      apiUrl: "http://127.0.0.1:3080",
      token: "test-submitter-token-1234",
      fetchImpl,
    }),
  ).rejects.toBeInstanceOf(RevisionValidationError);
  expect(called).toBe(false);
});

test("submitRevisions idempotently reuses an identical existing revision on 409", async () => {
  const bundle = buildGpuRevisions(gpuManifestFixture);
  const target = bundle.revisions[0];
  if (!target) throw new Error("Expected fixture revision");
  const existing: DataRevision = {
    ...pendingRevision(target),
    review: {
      status: "verified",
      reviewerId: "00000000-0000-4000-8000-000000000009",
      verifiedAt: "2026-01-16T00:00:00Z",
    },
  };
  const calls: string[] = [];
  const fetchImpl: FetchLike = async (url, init) => {
    calls.push(`${init?.method ?? "GET"} ${url}`);
    expect(new Headers(init?.headers).get("authorization")).toBe(
      "Bearer test-submitter-token-1234",
    );
    if (init?.method === "POST") {
      return jsonResponse({ error: { code: "CONFLICT" } }, 409);
    }
    return jsonResponse(existing, 200);
  };

  const reused = await submitRevisions([target], {
    apiUrl: "http://127.0.0.1:3080",
    token: "test-submitter-token-1234",
    fetchImpl,
  });
  expect(reused).toHaveLength(1);
  expect(reused[0]?.id).toBe(target.id);
  expect(reused[0]?.review.status).toBe("verified");
  expect(calls).toEqual([
    "POST http://127.0.0.1:3080/api/v1/revisions",
    `GET http://127.0.0.1:3080/api/v1/revisions/${target.id}`,
  ]);
});

test("submitRevisions rejects conflicting 409 payloads and API failures", async () => {
  const bundle = buildGpuRevisions(gpuManifestFixture);
  const target = bundle.revisions[0];
  if (!target) throw new Error("Expected fixture revision");

  const conflictFetch: FetchLike = async (_url, init) => {
    if (init?.method === "POST") {
      return jsonResponse({ error: { code: "CONFLICT" } }, 409);
    }
    return jsonResponse(
      {
        ...pendingRevision(target),
        value: "Different Vendor",
      },
      200,
    );
  };
  await expect(
    submitRevisions([target], {
      apiUrl: "http://127.0.0.1:3080",
      token: "test-submitter-token-1234",
      fetchImpl: conflictFetch,
    }),
  ).rejects.toMatchObject({ status: 409 });

  const unauthorizedFetch: FetchLike = async () =>
    jsonResponse(
      { error: { code: "UNAUTHORIZED", message: "Authentication required" } },
      401,
    );
  await expect(
    submitRevisions([target], {
      apiUrl: "http://127.0.0.1:3080",
      token: "invalid-token-123456",
      fetchImpl: unauthorizedFetch,
    }),
  ).rejects.toBeInstanceOf(RevisionSubmissionError);

  const forbiddenFetch: FetchLike = async () =>
    jsonResponse(
      { error: { code: "FORBIDDEN", message: "Insufficient permissions" } },
      403,
    );
  await expect(
    submitRevisions([target], {
      apiUrl: "http://127.0.0.1:3080",
      token: "submitter-token-1234",
      fetchImpl: forbiddenFetch,
    }),
  ).rejects.toMatchObject({ status: 403 });
});

test("submitRevisions fails closed on non-pending new revisions and network errors", async () => {
  const bundle = buildGpuRevisions(gpuManifestFixture);
  const target = bundle.revisions[0];
  if (!target) throw new Error("Expected fixture revision");

  const nonPendingFetch: FetchLike = async () =>
    jsonResponse(
      {
        ...pendingRevision(target),
        review: {
          status: "verified",
          reviewerId: "00000000-0000-4000-8000-000000000009",
          verifiedAt: "2026-01-16T00:00:00Z",
        },
      },
      201,
    );
  await expect(
    submitRevisions([target], {
      apiUrl: "http://127.0.0.1:3080",
      token: "test-submitter-token-1234",
      fetchImpl: nonPendingFetch,
    }),
  ).rejects.toBeInstanceOf(RevisionSubmissionError);

  const networkFetch: FetchLike = async () => {
    throw new TypeError("connection refused");
  };
  await expect(
    submitRevisions([target], {
      apiUrl: "http://127.0.0.1:3080",
      token: "test-submitter-token-1234",
      fetchImpl: networkFetch,
    }),
  ).rejects.toBeInstanceOf(RevisionSubmissionError);

  const bodyTimeoutFetch: FetchLike = async (_url, init) => {
    const stream = new ReadableStream<Uint8Array>({
      start(controller) {
        init?.signal?.addEventListener(
          "abort",
          () => controller.error(new Error("aborted")),
          { once: true },
        );
      },
    });
    return new Response(stream, { status: 201 });
  };
  await expect(
    submitRevisions([target], {
      apiUrl: "http://127.0.0.1:3080",
      token: "test-submitter-token-1234",
      timeoutMs: 20,
      fetchImpl: bodyTimeoutFetch,
    }),
  ).rejects.toBeInstanceOf(RevisionSubmissionError);
});

test("archived evidence replay does not enqueue another review", async () => {
  const [claim] = buildGpuRevisions(gpuManifestFixture).revisions;
  if (!claim) throw new Error("missing test claim");
  const created = await submitRevisions([claim], {
    apiUrl: "http://localhost:3080",
    token: "fixture",
    fetchImpl: async () =>
      jsonResponse(
        { error: { code: "EVIDENCE_EXISTS", details: { claimId: claim.id } } },
        409,
      ),
  });
  expect(created).toEqual([]);
});
