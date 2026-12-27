export type HttpErrorStatus =
  400 | 401 | 403 | 404 | 409 | 413 | 422 | 499 | 503 | 504;

export class ServiceError extends Error {
  readonly status: HttpErrorStatus;
  readonly code: string;
  readonly details?: unknown;

  constructor(
    status: HttpErrorStatus,
    code: string,
    message: string,
    details?: unknown,
  ) {
    super(message);
    this.name = "ServiceError";
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

export function mapDatabaseError(error: unknown): ServiceError | null {
  if (typeof error !== "object" || error === null) return null;
  const errno =
    "errno" in error && typeof error.errno === "string"
      ? error.errno
      : "cause" in error &&
          typeof error.cause === "object" &&
          error.cause !== null &&
          "errno" in error.cause &&
          typeof error.cause.errno === "string"
        ? error.cause.errno
        : null;

  if (errno === "23505") {
    return new ServiceError(
      409,
      "CONFLICT",
      "A record with conflicting unique identity already exists",
    );
  }
  if (errno === "23503") {
    return new ServiceError(
      422,
      "INVALID_REFERENCE",
      "One or more referenced records do not exist or have an incompatible type",
    );
  }
  if (errno === "23514") {
    return new ServiceError(
      422,
      "CONSTRAINT_VIOLATION",
      "Record violates storage integrity constraints",
    );
  }
  return null;
}
