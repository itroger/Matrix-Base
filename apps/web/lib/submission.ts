export const DRAFT_ENTITIES = [
  "article",
  "technology",
  "marketObservation",
] as const;
export type DraftEntity = (typeof DRAFT_ENTITIES)[number];

export interface DraftFormValues {
  title: string;
  name: string;
  slug: string;
  category: string;
  topic: string;
  summary: string;
  body: string;
  author: string;
  publishedOn: string;
  technologyId: string;
  analyst: string;
  observedOn: string;
  sourcePublisher: string;
  sourceUrl: string;
  sourceLocator: string;
  sourceKind: "official" | "independent" | "aggregator" | "community";
}

export function createEmptyDraftValues(today: string): DraftFormValues {
  return {
    title: "",
    name: "",
    slug: "",
    category: "",
    topic: "",
    summary: "",
    body: "",
    author: "",
    publishedOn: today,
    technologyId: "",
    analyst: "",
    observedOn: today,
    sourcePublisher: "",
    sourceUrl: "",
    sourceLocator: "",
    sourceKind: "official",
  };
}

export interface DraftFieldEntry {
  field: string;
  value: string;
}

/**
 * Builds the pending field revisions for the selected content entity. Optional
 * fields such as article.technologyId are omitted when blank, and every value
 * is trimmed before it becomes both the proposed value and frozen raw claim.
 */
export function buildDraftFieldEntries(
  entity: DraftEntity,
  values: DraftFormValues,
): DraftFieldEntry[] {
  const entries: [string, string][] = [];
  const add = (field: string, value: string) => {
    entries.push([field, value.trim()]);
  };

  if (entity === "article") {
    add("title", values.title);
    add("slug", values.slug);
    add("summary", values.summary);
    add("body", values.body);
    add("author", values.author);
    add("publishedOn", values.publishedOn);
    if (values.technologyId.trim()) {
      add("technologyId", values.technologyId);
    }
  } else if (entity === "technology") {
    add("name", values.name);
    add("slug", values.slug);
    add("category", values.category);
    add("summary", values.summary);
  } else {
    add("title", values.title);
    add("slug", values.slug);
    add("topic", values.topic);
    add("summary", values.summary);
    add("body", values.body);
    add("analyst", values.analyst);
    add("observedOn", values.observedOn);
  }

  return entries.map(([field, value]) => ({ field, value }));
}

export interface SubmissionSourceDraft {
  kind: "official" | "independent" | "aggregator" | "community";
  publisher: string;
  url: string;
  locator: string;
}

export function buildSubmissionFingerprint(
  entity: DraftEntity,
  fields: DraftFieldEntry[],
  source: SubmissionSourceDraft,
): string {
  return JSON.stringify({
    entity,
    fields: fields.map(({ field, value }) => ({
      field,
      value: value.trim(),
    })),
    source: {
      kind: source.kind,
      publisher: source.publisher.trim(),
      url: source.url.trim(),
      locator: source.locator.trim(),
    },
  });
}

export interface SubmissionAttempt {
  fingerprint: string;
  idempotencyKey: string;
  sourceId: string;
  retrievedAt: string;
}

/**
 * Reuses the same idempotency key and frozen source snapshot while the user
 * retries the exact same draft after a failed response, and allocates a fresh
 * attempt when the payload changes.
 */
export function resolveSubmissionAttempt(
  previous: SubmissionAttempt | null,
  fingerprint: string,
  now: () => string = () => new Date().toISOString(),
  newId: () => string = () => crypto.randomUUID(),
): SubmissionAttempt {
  if (previous && previous.fingerprint === fingerprint) return previous;
  return {
    fingerprint,
    idempotencyKey: newId(),
    sourceId: newId(),
    retrievedAt: now(),
  };
}
