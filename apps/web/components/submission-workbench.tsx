"use client";

import { Card } from "@matrixbase/ui/components/card";
import { useForm } from "@tanstack/react-form";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { type FormEvent, useState } from "react";
import { authClient } from "../lib/auth-client";

const SLUG_PATTERN = /^[a-z0-9]+(-[a-z0-9]+)*$/;
const HTTP_URL_PATTERN = /^https?:\/\/\S+$/i;
const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

type SourceKind = "official" | "independent" | "aggregator" | "community";

function required(value: string): string | undefined {
  return value.trim() ? undefined : "This field is required.";
}

export function SubmissionWorkbench() {
  const t = useTranslations("Submit");
  const sessionState = authClient.useSession();
  const user = sessionState.data?.user;
  const [submitted, setSubmitted] = useState<{
    articleId: string;
    count: number;
  } | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);

  const form = useForm({
    defaultValues: {
      title: "",
      slug: "",
      summary: "",
      body: "",
      author: "",
      publishedOn: new Date().toISOString().slice(0, 10),
      technologyId: "",
      sourcePublisher: "",
      sourceUrl: "",
      sourceLocator: "",
      sourceKind: "official" as SourceKind,
    },
    onSubmit: async ({ value }) => {
      setSubmitError(null);
      setSubmitted(null);
      try {
        const articleId = crypto.randomUUID();
        const sourceId = crypto.randomUUID();
        const retrievedAt = new Date().toISOString();
        const source = {
          id: sourceId,
          kind: value.sourceKind,
          publisher: value.sourcePublisher.trim(),
          url: value.sourceUrl.trim(),
          retrievedAt,
          locator: value.sourceLocator.trim(),
        };
        const fieldEntries: [string, string][] = [
          ["title", value.title.trim()],
          ["slug", value.slug.trim()],
          ["summary", value.summary.trim()],
          ["body", value.body.trim()],
          ["author", value.author.trim()],
          ["publishedOn", value.publishedOn.trim()],
        ];
        if (value.technologyId.trim()) {
          fieldEntries.push(["technologyId", value.technologyId.trim()]);
        }
        const revisionIds: string[] = [];
        for (const [field, fieldValue] of fieldEntries) {
          const response = await fetch("/api/v1/revisions", {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({
              entity: "article",
              recordId: articleId,
              field,
              value: fieldValue,
              rawValue: fieldValue,
              source,
            }),
          });
          if (!response.ok) {
            let detail = `HTTP ${response.status}`;
            try {
              const body = (await response.json()) as {
                error?: { code?: string; message?: string };
              };
              detail = `${body.error?.code ?? response.status}: ${body.error?.message ?? "Request failed"}`;
            } catch {
              // Ignore non-JSON error bodies.
            }
            throw new Error(`Failed to submit ${field} — ${detail}`);
          }
          const created = (await response.json()) as { id: string };
          revisionIds.push(created.id);
        }
        setSubmitted({ articleId, count: revisionIds.length });
        form.reset();
      } catch (error) {
        setSubmitError(
          error instanceof Error ? error.message : "Submission failed",
        );
      }
    },
  });

  function handleFormSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    event.stopPropagation();
    void form.handleSubmit();
  }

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
            recordId: submitted.articleId,
          })}
        </p>
        <p className="mt-2 font-mono text-xs text-muted-foreground">
          {submitted.articleId}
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
      <form onSubmit={handleFormSubmit} noValidate className="mt-5 space-y-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <form.Field
            name="title"
            validators={{
              onChange: ({ value }) => required(value),
            }}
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
                  <span className="font-medium">
                    {t("sourcePublisherLabel")}
                  </span>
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
