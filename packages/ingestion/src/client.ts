import {
  CreateRevisionRequest,
  type DataRevision,
  DataRevision as DataRevisionSchema,
} from "@matrix-base/schemas";
import {
  ConfigurationError,
  RevisionSubmissionError,
  RevisionValidationError,
} from "./errors";

export type FetchLike = (
  input: string,
  init?: RequestInit,
) => Promise<Response>;

export interface SubmitOptions {
  apiUrl: string;
  token: string;
  timeoutMs?: number;
  fetchImpl?: FetchLike;
}

const DEFAULT_TIMEOUT_MS = 10_000;

function normalizeApiUrl(raw: string): string {
  const trimmed = raw.trim();
  if (trimmed.length === 0) {
    throw new ConfigurationError("apiUrl is required for revision submission");
  }
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch (error) {
    throw new ConfigurationError(`Invalid apiUrl: ${raw}`, {
      cause: error,
    });
  }
  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    throw new ConfigurationError(`apiUrl must use HTTP(S): ${raw}`);
  }
  if (parsed.search.length > 0 || parsed.hash.length > 0) {
    throw new ConfigurationError(
      `apiUrl must not include a query string or hash: ${raw}`,
    );
  }
  return trimmed.replace(/\/+$/, "");
}

function requireToken(raw: string): string {
  const token = raw.trim();
  if (token.length === 0) {
    throw new ConfigurationError(
      "token is required for live revision submission",
    );
  }
  return token;
}

interface TimedHttpResponse {
  status: number;
  text: string;
}

async function fetchTextWithTimeout(
  fetchImpl: FetchLike,
  url: string,
  init: RequestInit,
  timeoutMs: number,
  context: { entity?: string; field?: string },
): Promise<TimedHttpResponse> {
  const controller = new AbortController();
  const timer = setTimeout(() => {
    controller.abort(new Error("Request timed out"));
  }, timeoutMs);
  try {
    const response = await fetchImpl(url, {
      ...init,
      signal: controller.signal,
    });
    const text = await response.text();
    return { status: response.status, text };
  } catch (error) {
    throw new RevisionSubmissionError(`Ingestion request failed for ${url}`, {
      ...context,
      cause: error,
    });
  } finally {
    clearTimeout(timer);
  }
}

function deepEqual(left: unknown, right: unknown): boolean {
  if (Object.is(left, right)) return true;
  if (Array.isArray(left) && Array.isArray(right)) {
    if (left.length !== right.length) return false;
    return left.every((entry, index) => deepEqual(entry, right[index]));
  }
  if (
    typeof left === "object" &&
    left !== null &&
    typeof right === "object" &&
    right !== null &&
    !Array.isArray(left) &&
    !Array.isArray(right)
  ) {
    const leftRecord = left as Record<string, unknown>;
    const rightRecord = right as Record<string, unknown>;
    const leftKeys = Object.keys(leftRecord);
    const rightKeys = Object.keys(rightRecord);
    if (leftKeys.length !== rightKeys.length) return false;
    return leftKeys.every(
      (key) =>
        Object.hasOwn(rightRecord, key) &&
        deepEqual(leftRecord[key], rightRecord[key]),
    );
  }
  return false;
}

function sameSubmission(
  existing: DataRevision,
  payload: CreateRevisionRequest,
): boolean {
  const sameRawUnit =
    (existing.rawUnit ?? undefined) === (payload.rawUnit ?? undefined);
  return (
    existing.entity === payload.entity &&
    existing.recordId === payload.recordId &&
    existing.field === payload.field &&
    deepEqual(existing.value, payload.value) &&
    existing.rawValue === payload.rawValue &&
    sameRawUnit &&
    existing.source.id === payload.source.id &&
    existing.source.kind === payload.source.kind &&
    existing.source.publisher === payload.source.publisher &&
    existing.source.url === payload.source.url &&
    existing.source.locator === payload.source.locator &&
    Date.parse(existing.source.retrievedAt) ===
      Date.parse(payload.source.retrievedAt)
  );
}

function parseRevisionResponse(text: string, context: string): DataRevision {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch (error) {
    throw new RevisionSubmissionError(
      `API returned invalid JSON for ${context}`,
      { cause: error },
    );
  }
  const parsed = DataRevisionSchema.safeParse(raw);
  if (!parsed.success) {
    throw new RevisionSubmissionError(
      `API returned an invalid revision for ${context}`,
      {
        details: parsed.error.issues.map((issue) => ({
          path: issue.path.map(String).join("."),
          message: issue.message,
        })),
      },
    );
  }
  return parsed.data;
}

async function fetchExistingRevision(
  apiBaseUrl: string,
  revisionId: string,
  token: string,
  fetchImpl: FetchLike,
  timeoutMs: number,
): Promise<DataRevision | null> {
  const url = `${apiBaseUrl}/api/v1/revisions/${encodeURIComponent(revisionId)}`;
  const response = await fetchTextWithTimeout(
    fetchImpl,
    url,
    {
      method: "GET",
      headers: { Authorization: `Bearer ${token}` },
    },
    timeoutMs,
    {},
  );
  if (response.status !== 200) return null;
  return parseRevisionResponse(
    response.text,
    `existing revision ${revisionId}`,
  );
}

function validatePayload(
  payload: CreateRevisionRequest,
): CreateRevisionRequest {
  const parsed = CreateRevisionRequest.safeParse(payload);
  if (!parsed.success) {
    const issues = parsed.error.issues.map((issue) => ({
      path: issue.path.map(String).join("."),
      message: issue.message,
    }));
    throw new RevisionValidationError(
      "Revision payload failed validation before submission",
      issues,
    );
  }
  return parsed.data;
}

/**
 * Submit normalized revisions as pending to the Matrix-Base API.
 * Reuses an already-stored revision when its deterministic id and payload match
 * an identical prior submission; never auto-approves or publishes records.
 */
export async function submitRevisions(
  revisions: readonly CreateRevisionRequest[],
  options: SubmitOptions,
): Promise<DataRevision[]> {
  const apiBaseUrl = normalizeApiUrl(options.apiUrl);
  const token = requireToken(options.token);
  const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const fetchImpl: FetchLike =
    options.fetchImpl ?? ((input, init) => fetch(input, init));
  const endpoint = `${apiBaseUrl}/api/v1/revisions`;
  const created: DataRevision[] = [];
  const payloads = revisions.map(validatePayload);

  for (const payload of payloads) {
    const context = `${payload.entity}.${payload.field}`;
    const response = await fetchTextWithTimeout(
      fetchImpl,
      endpoint,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(payload),
      },
      timeoutMs,
      { entity: payload.entity, field: payload.field },
    );
    const text = response.text;

    if (response.status === 201) {
      const parsed = parseRevisionResponse(
        text,
        `${context} (${payload.id ?? "generated"})`,
      );
      if (parsed.review.status !== "pending") {
        throw new RevisionSubmissionError(
          `Newly submitted revision ${context} is not pending`,
          {
            status: response.status,
            entity: payload.entity,
            field: payload.field,
          },
        );
      }
      created.push(parsed);
      continue;
    }

    if (response.status === 409 && payload.id) {
      // A previously archived claim has no independent review status.
      let conflict:
        | { code?: string; details?: { claimId?: string } }
        | undefined;
      try {
        conflict = JSON.parse(text)?.error;
      } catch {
        /* Older servers can return plain text. */
      }
      if (
        conflict?.code === "EVIDENCE_EXISTS" &&
        conflict.details?.claimId === payload.id
      )
        continue;
      const existing = await fetchExistingRevision(
        apiBaseUrl,
        payload.id,
        token,
        fetchImpl,
        timeoutMs,
      );
      if (existing && sameSubmission(existing, payload)) {
        created.push(existing);
        continue;
      }
      throw new RevisionSubmissionError(
        `API rejected conflicting ${context} (409): ${text}`,
        {
          status: response.status,
          entity: payload.entity,
          field: payload.field,
          details: text,
        },
      );
    }

    throw new RevisionSubmissionError(
      `API rejected ${context} (${response.status}): ${text}`,
      {
        status: response.status,
        entity: payload.entity,
        field: payload.field,
        details: text,
      },
    );
  }

  return created;
}
