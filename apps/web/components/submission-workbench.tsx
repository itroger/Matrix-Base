"use client";

import { Card } from "@matrixbase/ui/components/card";
import { useForm } from "@tanstack/react-form";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { type FormEvent, useRef, useState } from "react";
import { ApiClientError } from "../lib/api-mutator";
import { authClient } from "../lib/auth-client";
import { postApiV1Submissions } from "../lib/generated/api";
import {
  buildDraftFieldEntries,
  buildSubmissionFingerprint,
  createEmptyDraftValues,
  DRAFT_ENTITIES,
  type DraftEntity,
  resolveSubmissionAttempt,
  type SubmissionAttempt,
} from "../lib/submission";

const SLUG_PATTERN = /^[a-z0-9]+(-[a-z0-9]+)*$/;
const HTTP_URL_PATTERN = /^https?:\/\/\S+$/i;
const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

type SourceKind = "official" | "independent" | "aggregator" | "community";

const ENTITY_LABEL_KEYS: Record<DraftEntity, string> = {
  article: "entityArticle",
  technology: "entityTechnology",
  marketObservation: "entityMarketObservation",
};

const ENTITY_DESCRIPTION_KEYS: Record<DraftEntity, string> = {
  article: "entityArticleDescription",
  technology: "entityTechnologyDescription",
  marketObservation: "entityMarketObservationDescription",
};

function required(value: string): string | undefined {
  return value.trim() ? undefined : "This field is required.";
}

function SubmissionForm({
  entity,
  onSubmitted,
}: {
  entity: DraftEntity;
  onSubmitted: (recordId: string, count: number) => void;
}) {
  const t = useTranslations("Submit");
  const [submitError, setSubmitError] = useState<string | null>(null);
  const pendingAttemptRef = useRef<SubmissionAttempt | null>(null);
  const today = new Date().toISOString().slice(0, 10);

  const form = useForm({
    defaultValues: createEmptyDraftValues(today),
    onSubmit: async ({ value }) => {
      setSubmitError(null);
      try {
        const entries = buildDraftFieldEntries(entity, value);
        const fields = entries.map(({ field, value: fieldValue }) => ({
          field,
          value: fieldValue,
          rawValue: fieldValue,
        }));
        const sourceDraft = {
          kind: value.sourceKind,
          publisher: value.sourcePublisher.trim(),
          url: value.sourceUrl.trim(),
          locator: value.sourceLocator.trim(),
        };
        const fingerprint = buildSubmissionFingerprint(
          entity,
          entries,
          sourceDraft,
        );
        const attempt = resolveSubmissionAttempt(
          pendingAttemptRef.current,
          fingerprint,
        );
        pendingAttemptRef.current = attempt;
        let result: Awaited<ReturnType<typeof postApiV1Submissions>>;
        try {
          result = await postApiV1Submissions({
            idempotencyKey: attempt.idempotencyKey,
            entity,
            fields,
            source: {
              id: attempt.sourceId,
              kind: sourceDraft.kind,
              publisher: sourceDraft.publisher,
              url: sourceDraft.url,
              retrievedAt: attempt.retrievedAt,
              locator: sourceDraft.locator,
            },
          });
        } catch (error) {
          const detail =
            error instanceof ApiClientError
              ? `${error.info?.error?.code ?? error.status}: ${error.info?.error?.message ?? error.message}`
              : error instanceof Error
                ? error.message
                : "Request failed";
          throw new Error(t("submitRequestFailed", { detail }));
        }
        pendingAttemptRef.current = null;
        form.reset();
        onSubmitted(result.recordId, result.revisions.length);
      } catch (error) {
        setSubmitError(
          error instanceof Error ? error.message : t("errorTitle"),
        );
      }
    },
  });

  function handleFormSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    event.stopPropagation();
    void form.handleSubmit();
  }

  return (
    <form onSubmit={handleFormSubmit} noValidate className="mt-5 space-y-4">
      {(entity === "article" || entity === "marketObservation") && (
        <div className="grid gap-4 sm:grid-cols-2">
          <form.Field
            name="title"
            validators={{ onChange: ({ value }) => required(value) }}
          >
            {(field) => (
              <label className="block space-y-1 text-sm">
                <span className="font-medium">{t("titleLabel")}</span>
                <input
                  name={field.name}
                  value={field.state.value}
                  onBlur={field.handleBlur}
                  onChange={(event) => field.handleChange(event.target.value)}
                  className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm focus:border-primary focus:outline-none"
                />
                <FieldErrors field={field} />
              </label>
            )}
          </form.Field>
          <form.Field
            name="slug"
            validators={{
              onChange: ({ value }) =>
                required(value) ??
                (SLUG_PATTERN.test(value.trim())
                  ? undefined
                  : t("invalidSlug")),
            }}
          >
            {(field) => (
              <label className="block space-y-1 text-sm">
                <span className="font-medium">{t("slugLabel")}</span>
                <input
                  name={field.name}
                  value={field.state.value}
                  onBlur={field.handleBlur}
                  onChange={(event) => field.handleChange(event.target.value)}
                  placeholder="low-latency-interconnect-notes"
                  className="w-full rounded-lg border border-border bg-background px-3 py-2 font-mono text-sm focus:border-primary focus:outline-none"
                />
                <FieldErrors field={field} />
              </label>
            )}
          </form.Field>
        </div>
      )}

      {entity === "technology" && (
        <>
          <div className="grid gap-4 sm:grid-cols-2">
            <form.Field
              name="name"
              validators={{ onChange: ({ value }) => required(value) }}
            >
              {(field) => (
                <label className="block space-y-1 text-sm">
                  <span className="font-medium">{t("nameLabel")}</span>
                  <input
                    name={field.name}
                    value={field.state.value}
                    onBlur={field.handleBlur}
                    onChange={(event) => field.handleChange(event.target.value)}
                    className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm focus:border-primary focus:outline-none"
                  />
                  <FieldErrors field={field} />
                </label>
              )}
            </form.Field>
            <form.Field
              name="slug"
              validators={{
                onChange: ({ value }) =>
                  required(value) ??
                  (SLUG_PATTERN.test(value.trim())
                    ? undefined
                    : t("invalidSlug")),
              }}
            >
              {(field) => (
                <label className="block space-y-1 text-sm">
                  <span className="font-medium">{t("slugLabel")}</span>
                  <input
                    name={field.name}
                    value={field.state.value}
                    onBlur={field.handleBlur}
                    onChange={(event) => field.handleChange(event.target.value)}
                    placeholder="copper-interconnect"
                    className="w-full rounded-lg border border-border bg-background px-3 py-2 font-mono text-sm focus:border-primary focus:outline-none"
                  />
                  <FieldErrors field={field} />
                </label>
              )}
            </form.Field>
          </div>
          <form.Field
            name="category"
            validators={{ onChange: ({ value }) => required(value) }}
          >
            {(field) => (
              <label className="block space-y-1 text-sm">
                <span className="font-medium">{t("categoryLabel")}</span>
                <input
                  name={field.name}
                  value={field.state.value}
                  onBlur={field.handleBlur}
                  onChange={(event) => field.handleChange(event.target.value)}
                  className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm focus:border-primary focus:outline-none"
                />
                <FieldErrors field={field} />
              </label>
            )}
          </form.Field>
        </>
      )}

      {entity === "marketObservation" && (
        <form.Field
          name="topic"
          validators={{ onChange: ({ value }) => required(value) }}
        >
          {(field) => (
            <label className="block space-y-1 text-sm">
              <span className="font-medium">{t("topicLabel")}</span>
              <input
                name={field.name}
                value={field.state.value}
                onBlur={field.handleBlur}
                onChange={(event) => field.handleChange(event.target.value)}
                className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm focus:border-primary focus:outline-none"
              />
              <FieldErrors field={field} />
            </label>
          )}
        </form.Field>
      )}

      <form.Field
        name="summary"
        validators={{ onChange: ({ value }) => required(value) }}
      >
        {(field) => (
          <label className="block space-y-1 text-sm">
            <span className="font-medium">{t("summaryLabel")}</span>
            <input
              name={field.name}
              value={field.state.value}
              onBlur={field.handleBlur}
              onChange={(event) => field.handleChange(event.target.value)}
              className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm focus:border-primary focus:outline-none"
            />
            <FieldErrors field={field} />
          </label>
        )}
      </form.Field>

      {entity !== "technology" && (
        <form.Field
          name="body"
          validators={{ onChange: ({ value }) => required(value) }}
        >
          {(field) => (
            <label className="block space-y-1 text-sm">
              <span className="font-medium">{t("bodyLabel")}</span>
              <textarea
                name={field.name}
                rows={8}
                value={field.state.value}
                onBlur={field.handleBlur}
                onChange={(event) => field.handleChange(event.target.value)}
                placeholder={"## Overview\n\nWrite reviewed MDX content here…"}
                className="w-full rounded-lg border border-border bg-background px-3 py-2 font-mono text-xs focus:border-primary focus:outline-none"
              />
              <FieldErrors field={field} />
            </label>
          )}
        </form.Field>
      )}

      {entity === "article" && (
        <div className="grid gap-4 sm:grid-cols-3">
          <form.Field
            name="author"
            validators={{ onChange: ({ value }) => required(value) }}
          >
            {(field) => (
              <label className="block space-y-1 text-sm">
                <span className="font-medium">{t("authorLabel")}</span>
                <input
                  name={field.name}
                  value={field.state.value}
                  onBlur={field.handleBlur}
                  onChange={(event) => field.handleChange(event.target.value)}
                  className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm focus:border-primary focus:outline-none"
                />
                <FieldErrors field={field} />
              </label>
            )}
          </form.Field>
          <form.Field
            name="publishedOn"
            validators={{ onChange: ({ value }) => required(value) }}
          >
            {(field) => (
              <label className="block space-y-1 text-sm">
                <span className="font-medium">{t("publishedOnLabel")}</span>
                <input
                  type="date"
                  name={field.name}
                  value={field.state.value}
                  onBlur={field.handleBlur}
                  onChange={(event) => field.handleChange(event.target.value)}
                  className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm focus:border-primary focus:outline-none"
                />
                <FieldErrors field={field} />
              </label>
            )}
          </form.Field>
          <form.Field
            name="technologyId"
            validators={{
              onChange: ({ value }) =>
                !value.trim() || UUID_PATTERN.test(value.trim())
                  ? undefined
                  : t("invalidTechnologyId"),
            }}
          >
            {(field) => (
              <label className="block space-y-1 text-sm">
                <span className="font-medium">{t("technologyIdLabel")}</span>
                <input
                  name={field.name}
                  value={field.state.value}
                  onBlur={field.handleBlur}
                  onChange={(event) => field.handleChange(event.target.value)}
                  className="w-full rounded-lg border border-border bg-background px-3 py-2 font-mono text-xs focus:border-primary focus:outline-none"
                />
                <FieldErrors field={field} />
              </label>
            )}
          </form.Field>
        </div>
      )}

      {entity === "marketObservation" && (
        <div className="grid gap-4 sm:grid-cols-2">
          <form.Field
            name="analyst"
            validators={{ onChange: ({ value }) => required(value) }}
          >
            {(field) => (
              <label className="block space-y-1 text-sm">
                <span className="font-medium">{t("analystLabel")}</span>
                <input
                  name={field.name}
                  value={field.state.value}
                  onBlur={field.handleBlur}
                  onChange={(event) => field.handleChange(event.target.value)}
                  className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm focus:border-primary focus:outline-none"
                />
                <FieldErrors field={field} />
              </label>
            )}
          </form.Field>
          <form.Field
            name="observedOn"
            validators={{ onChange: ({ value }) => required(value) }}
          >
            {(field) => (
              <label className="block space-y-1 text-sm">
                <span className="font-medium">{t("observedOnLabel")}</span>
                <input
                  type="date"
                  name={field.name}
                  value={field.state.value}
                  onBlur={field.handleBlur}
                  onChange={(event) => field.handleChange(event.target.value)}
                  className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm focus:border-primary focus:outline-none"
                />
                <FieldErrors field={field} />
              </label>
            )}
          </form.Field>
        </div>
      )}

      <fieldset className="m-0 space-y-4 rounded-lg border border-border p-4">
        <legend className="px-1 text-sm font-semibold">
          {t("sourcePublisherLabel")} / {t("sourceUrlLabel")}
        </legend>
        <div className="grid gap-4 sm:grid-cols-3">
          <form.Field
            name="sourceKind"
            validators={{ onChange: ({ value }) => required(value) }}
          >
            {(field) => (
              <label className="block space-y-1 text-sm">
                <span className="font-medium">{t("sourceKindLabel")}</span>
                <select
                  name={field.name}
                  value={field.state.value}
                  onBlur={field.handleBlur}
                  onChange={(event) =>
                    field.handleChange(event.target.value as SourceKind)
                  }
                  className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm focus:border-primary focus:outline-none"
                >
                  {(
                    [
                      "official",
                      "independent",
                      "aggregator",
                      "community",
                    ] as const
                  ).map((kind) => (
                    <option key={kind} value={kind}>
                      {kind}
                    </option>
                  ))}
                </select>
              </label>
            )}
          </form.Field>
          <form.Field
            name="sourcePublisher"
            validators={{ onChange: ({ value }) => required(value) }}
          >
            {(field) => (
              <label className="block space-y-1 text-sm">
                <span className="font-medium">{t("sourcePublisherLabel")}</span>
                <input
                  name={field.name}
                  value={field.state.value}
                  onBlur={field.handleBlur}
                  onChange={(event) => field.handleChange(event.target.value)}
                  className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm focus:border-primary focus:outline-none"
                />
                <FieldErrors field={field} />
              </label>
            )}
          </form.Field>
          <form.Field
            name="sourceLocator"
            validators={{ onChange: ({ value }) => required(value) }}
          >
            {(field) => (
              <label className="block space-y-1 text-sm">
                <span className="font-medium">{t("sourceLocatorLabel")}</span>
                <input
                  name={field.name}
                  value={field.state.value}
                  onBlur={field.handleBlur}
                  onChange={(event) => field.handleChange(event.target.value)}
                  className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm focus:border-primary focus:outline-none"
                />
                <FieldErrors field={field} />
              </label>
            )}
          </form.Field>
        </div>
        <form.Field
          name="sourceUrl"
          validators={{
            onChange: ({ value }) =>
              required(value) ??
              (HTTP_URL_PATTERN.test(value.trim())
                ? undefined
                : t("invalidUrl")),
          }}
        >
          {(field) => (
            <label className="block space-y-1 text-sm">
              <span className="font-medium">{t("sourceUrlLabel")}</span>
              <input
                type="url"
                name={field.name}
                value={field.state.value}
                onBlur={field.handleBlur}
                onChange={(event) => field.handleChange(event.target.value)}
                placeholder="https://example.org/source"
                className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm focus:border-primary focus:outline-none"
              />
              <FieldErrors field={field} />
            </label>
          )}
        </form.Field>
      </fieldset>

      {submitError && (
        <div
          role="alert"
          className="rounded-lg border border-red-500/40 bg-red-500/10 px-4 py-3 text-sm text-red-700 dark:text-red-300"
        >
          <p className="font-semibold">{t("errorTitle")}</p>
          <p className="mt-1 text-xs">{submitError}</p>
        </div>
      )}

      <form.Subscribe
        selector={(state) => [state.canSubmit, state.isSubmitting] as const}
      >
        {([canSubmit, isSubmitting]) => (
          <button
            type="submit"
            disabled={!canSubmit || isSubmitting}
            className="rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground hover:opacity-90 disabled:opacity-50"
          >
            {isSubmitting ? t("submitting") : t("submit")}
          </button>
        )}
      </form.Subscribe>
    </form>
  );
}

export function SubmissionWorkbench() {
  const t = useTranslations("Submit");
  const sessionState = authClient.useSession();
  const user = sessionState.data?.user;
  const [entity, setEntity] = useState<DraftEntity>("article");
  const [submitted, setSubmitted] = useState<{
    recordId: string;
    count: number;
  } | null>(null);

  if (sessionState.isPending) {
    return (
      <Card className="mt-8 p-8 text-sm text-muted-foreground">
        {t("loading")}
      </Card>
    );
  }

  if (!user) {
    return (
      <Card className="mt-8 p-8">
        <h2 className="text-lg font-semibold">{t("signInTitle")}</h2>
        <p className="mt-2 text-sm text-muted-foreground">{t("signInBody")}</p>
        <Link
          href="/review"
          className="mt-4 inline-block rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground hover:opacity-90"
        >
          {t("signInLink")}
        </Link>
      </Card>
    );
  }

  if (submitted) {
    return (
      <Card className="mt-8 p-8">
        <h2 className="text-lg font-semibold">{t("successTitle")}</h2>
        <p className="mt-2 text-sm text-muted-foreground">
          {t("successBody", {
            count: submitted.count,
            recordId: submitted.recordId,
          })}
        </p>
        <p className="mt-2 font-mono text-xs text-muted-foreground">
          {submitted.recordId}
        </p>
        <div className="mt-4 flex flex-wrap gap-3">
          <Link
            href="/review"
            className="rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground hover:opacity-90"
          >
            {t("reviewLink")}
          </Link>
          <button
            type="button"
            onClick={() => setSubmitted(null)}
            className="rounded-lg border border-border px-4 py-2 text-sm font-semibold hover:border-primary"
          >
            {t("otherDraft")}
          </button>
        </div>
      </Card>
    );
  }

  return (
    <Card className="mt-8 p-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-lg font-semibold">{t("formTitle")}</h2>
        <p className="text-xs text-muted-foreground">{t("draftNotice")}</p>
      </div>

      <fieldset className="m-0 mt-5 rounded-xl border border-border bg-muted/30 p-3">
        <legend className="px-1 text-xs font-medium text-muted-foreground">
          {t("entityLabel")}
        </legend>
        <div className="mt-1 flex flex-wrap gap-2">
          {DRAFT_ENTITIES.map((value) => {
            const selected = entity === value;
            return (
              <button
                key={value}
                type="button"
                aria-pressed={selected}
                onClick={() => {
                  setEntity(value);
                  setSubmitted(null);
                }}
                className={`rounded-lg px-3 py-1.5 text-sm font-medium ${
                  selected
                    ? "bg-primary text-primary-foreground"
                    : "border border-border bg-card text-foreground hover:border-primary"
                }`}
              >
                {t(ENTITY_LABEL_KEYS[value])}
              </button>
            );
          })}
        </div>
        <p className="mt-2 text-xs text-muted-foreground">
          {t(ENTITY_DESCRIPTION_KEYS[entity])}
        </p>
      </fieldset>

      <SubmissionForm
        key={entity}
        entity={entity}
        onSubmitted={(recordId, count) => setSubmitted({ recordId, count })}
      />
    </Card>
  );
}

function FieldErrors({
  field,
}: {
  field: { state: { meta: { errors: unknown[] } } };
}) {
  const errors = field.state.meta.errors
    .map((error) =>
      typeof error === "string"
        ? error
        : typeof error === "object" &&
            error !== null &&
            "message" in error &&
            typeof error.message === "string"
          ? error.message
          : String(error),
    )
    .filter((error) => error && error !== "undefined");
  if (errors.length === 0) return null;
  return <span className="block text-xs text-red-600">{errors[0]}</span>;
}
