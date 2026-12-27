export type IngestionErrorCode =
  | "INVALID_MANIFEST"
  | "INVALID_VALUE"
  | "MANIFEST_READ_FAILED"
  | "AMBIGUOUS_UNIT"
  | "INVALID_NUMBER"
  | "INVALID_REVISION"
  | "INVALID_CONFIGURATION"
  | "REVISION_SUBMISSION_FAILED";

export interface IngestionErrorOptions {
  cause?: unknown;
  details?: unknown;
}

export class IngestionError extends Error {
  readonly code: IngestionErrorCode;
  readonly details?: unknown;

  constructor(
    code: IngestionErrorCode,
    message: string,
    options: IngestionErrorOptions = {},
  ) {
    super(
      message,
      options.cause === undefined ? undefined : { cause: options.cause },
    );
    this.name = "IngestionError";
    this.code = code;
    this.details = options.details;
  }
}

export interface ManifestIssue {
  path: string;
  message: string;
}

export class ManifestValidationError extends IngestionError {
  readonly issues: readonly ManifestIssue[];

  constructor(
    message: string,
    issues: readonly ManifestIssue[] = [],
    options: IngestionErrorOptions = {},
  ) {
    super("INVALID_MANIFEST", message, {
      ...options,
      details: options.details ?? issues,
    });
    this.name = "ManifestValidationError";
    this.issues = issues;
  }
}

export class ManifestReadError extends IngestionError {
  readonly path: string;

  constructor(path: string, options: IngestionErrorOptions = {}) {
    super("MANIFEST_READ_FAILED", `Failed to read manifest ${path}`, options);
    this.name = "ManifestReadError";
    this.path = path;
  }
}

export class AmbiguousUnitError extends IngestionError {
  constructor(message: string) {
    super("AMBIGUOUS_UNIT", message);
    this.name = "AmbiguousUnitError";
  }
}

export class ValueValidationError extends IngestionError {
  constructor(message: string) {
    super("INVALID_VALUE", message);
    this.name = "ValueValidationError";
  }
}

export class NumericValidationError extends IngestionError {
  constructor(message: string) {
    super("INVALID_NUMBER", message);
    this.name = "NumericValidationError";
  }
}

export class RevisionValidationError extends IngestionError {
  readonly issues: readonly ManifestIssue[];

  constructor(message: string, issues: readonly ManifestIssue[] = []) {
    super("INVALID_REVISION", message, { details: issues });
    this.name = "RevisionValidationError";
    this.issues = issues;
  }
}

export class ConfigurationError extends IngestionError {
  constructor(message: string, options: IngestionErrorOptions = {}) {
    super("INVALID_CONFIGURATION", message, options);
    this.name = "ConfigurationError";
  }
}

export class RevisionSubmissionError extends IngestionError {
  readonly status?: number;
  readonly entity?: string;
  readonly field?: string;

  constructor(
    message: string,
    options: {
      status?: number;
      entity?: string;
      field?: string;
      cause?: unknown;
      details?: unknown;
    } = {},
  ) {
    super("REVISION_SUBMISSION_FAILED", message, {
      ...(options.cause !== undefined ? { cause: options.cause } : {}),
      ...(options.details !== undefined ? { details: options.details } : {}),
    });
    this.name = "RevisionSubmissionError";
    if (options.status !== undefined) this.status = options.status;
    if (options.entity !== undefined) this.entity = options.entity;
    if (options.field !== undefined) this.field = options.field;
  }
}
