import { expect, test } from "bun:test";
import {
  buildDraftFieldEntries,
  buildSubmissionFingerprint,
  createEmptyDraftValues,
  DRAFT_ENTITIES,
  resolveSubmissionAttempt,
} from "./submission";

test("empty draft values default dates and source kind without inventing content", () => {
  const values = createEmptyDraftValues("2026-06-01");
  expect(DRAFT_ENTITIES).toEqual([
    "article",
    "technology",
    "marketObservation",
  ]);
  expect(values).toMatchObject({
    title: "",
    name: "",
    publishedOn: "2026-06-01",
    observedOn: "2026-06-01",
    sourceKind: "official",
  });
});

test("article draft entries include optional technologyId only when provided and trim values", () => {
  const values = {
    ...createEmptyDraftValues("2026-06-01"),
    title: "  Draft title ",
    slug: " draft-title ",
    summary: " Summary ",
    body: " ## Body ",
    author: " Author ",
    publishedOn: "2026-06-01",
  };
  expect(buildDraftFieldEntries("article", values)).toEqual([
    { field: "title", value: "Draft title" },
    { field: "slug", value: "draft-title" },
    { field: "summary", value: "Summary" },
    { field: "body", value: "## Body" },
    { field: "author", value: "Author" },
    { field: "publishedOn", value: "2026-06-01" },
  ]);
  const technologyId = crypto.randomUUID();
  expect(
    buildDraftFieldEntries("article", { ...values, technologyId }).at(-1),
  ).toEqual({ field: "technologyId", value: technologyId });
});

test("technology draft entries submit only technology fields", () => {
  const values = {
    ...createEmptyDraftValues("2026-06-01"),
    title: "ignored",
    name: " Copper Interconnect ",
    slug: "copper-interconnect",
    category: "Interconnect",
    summary: " Notes on copper interconnects. ",
  };
  expect(buildDraftFieldEntries("technology", values)).toEqual([
    { field: "name", value: "Copper Interconnect" },
    { field: "slug", value: "copper-interconnect" },
    { field: "category", value: "Interconnect" },
    { field: "summary", value: "Notes on copper interconnects." },
  ]);
});

test("market observation draft entries submit analyst and observed date fields", () => {
  const values = {
    ...createEmptyDraftValues("2026-06-01"),
    title: " Accelerator supply note ",
    slug: "accelerator-supply-note",
    topic: "Supply",
    summary: " Quarterly observation. ",
    body: " ## Detail ",
    analyst: " Analyst Name ",
    observedOn: "2026-05-30",
  };
  expect(buildDraftFieldEntries("marketObservation", values)).toEqual([
    { field: "title", value: "Accelerator supply note" },
    { field: "slug", value: "accelerator-supply-note" },
    { field: "topic", value: "Supply" },
    { field: "summary", value: "Quarterly observation." },
    { field: "body", value: "## Detail" },
    { field: "analyst", value: "Analyst Name" },
    { field: "observedOn", value: "2026-05-30" },
  ]);
});

test("submission attempts reuse idempotency key and source snapshot for identical retries", () => {
  const values = {
    ...createEmptyDraftValues("2026-06-01"),
    title: "Draft title",
    slug: "draft-title",
    summary: "Summary",
    body: "Body",
    author: "Author",
    publishedOn: "2026-06-01",
    sourcePublisher: "Publisher",
    sourceUrl: "https://example.org/source",
    sourceLocator: "Table 1",
  };
  const fields = buildDraftFieldEntries("article", values);
  const source = {
    kind: values.sourceKind,
    publisher: values.sourcePublisher,
    url: values.sourceUrl,
    locator: values.sourceLocator,
  };
  const fingerprint = buildSubmissionFingerprint("article", fields, source);
  const ids = ["key-1", "source-1", "key-2", "source-2"];
  const newId = () => ids.shift() as string;
  const first = resolveSubmissionAttempt(
    null,
    fingerprint,
    () => "2026-06-01T00:00:00.000Z",
    newId,
  );
  expect(first).toEqual({
    fingerprint,
    idempotencyKey: "key-1",
    sourceId: "source-1",
    retrievedAt: "2026-06-01T00:00:00.000Z",
  });

  const retry = resolveSubmissionAttempt(
    first,
    fingerprint,
    () => "2026-06-01T00:01:00.000Z",
    newId,
  );
  expect(retry).toBe(first);

  const changed = resolveSubmissionAttempt(
    first,
    buildSubmissionFingerprint(
      "article",
      buildDraftFieldEntries("article", { ...values, summary: "Changed" }),
      source,
    ),
    () => "2026-06-01T00:02:00.000Z",
    newId,
  );
  expect(changed).toMatchObject({
    idempotencyKey: "key-2",
    sourceId: "source-2",
    retrievedAt: "2026-06-01T00:02:00.000Z",
  });
});
