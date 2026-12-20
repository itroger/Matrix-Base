"use client";

import { AssistantAnswer as AssistantAnswerSchema } from "@matrixbase/schemas";
import { Card } from "@matrixbase/ui/components/card";
import { useMutation } from "@tanstack/react-query";
import { ArrowUpRight, Bot, Send } from "lucide-react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { type FormEvent, useState } from "react";

class AssistantRequestError extends Error {
  readonly status: number;
  readonly code?: string;
  constructor(message: string, status: number, code?: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

export function AssistantPanel() {
  const t = useTranslations("Assistant");
  const tSearch = useTranslations("Search");
  const [question, setQuestion] = useState("");
  const mutation = useMutation({
    mutationFn: async (input: string) => {
      const response = await fetch("/api/v1/assistant", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ question: input }),
      });
      if (!response.ok) {
        let code: string | undefined;
        try {
          const body = (await response.json()) as {
            error?: { code?: string; message?: string };
          };
          code = body.error?.code;
        } catch {
          // Ignore non-JSON error bodies.
        }
        throw new AssistantRequestError(
          `Assistant request failed (${response.status})`,
          response.status,
          code,
        );
      }
      const parsed = AssistantAnswerSchema.safeParse(await response.json());
      if (!parsed.success) {
        throw new AssistantRequestError(
          "Unexpected assistant response",
          response.status,
        );
      }
      return parsed.data;
    },
  });

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    const trimmed = question.trim();
    if (!trimmed) return;
    mutation.mutate(trimmed);
  }

  const answer = mutation.data;
  const error = mutation.error;

  return (
    <div className="mt-8 space-y-5">
      <Card className="p-6">
        <form onSubmit={handleSubmit} className="space-y-3">
          <label
            htmlFor="assistant-question"
            className="block text-sm font-medium"
          >
            {t("inputLabel")}
          </label>
          <textarea
            id="assistant-question"
            value={question}
            onChange={(event) => setQuestion(event.target.value)}
            maxLength={500}
            rows={3}
            placeholder={t("placeholder")}
            className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm focus:border-primary focus:outline-none"
          />
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="max-w-xl text-xs text-muted-foreground">
              {t("disclaimer")}
            </p>
            <button
              type="submit"
              disabled={mutation.isPending || !question.trim()}
              className="inline-flex items-center gap-1.5 rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground hover:opacity-90 disabled:opacity-50"
            >
              <Send size={14} aria-hidden="true" />
              {mutation.isPending ? t("submitting") : t("submit")}
            </button>
          </div>
        </form>
        <div className="mt-4 border-t border-border pt-3">
          <p className="text-xs font-medium text-muted-foreground">
            {t("exampleLabel")}
          </p>
          <div className="mt-2 flex flex-wrap gap-2">
            {[t("exampleOne"), t("exampleTwo"), t("exampleThree")].map(
              (example) => (
                <button
                  key={example}
                  type="button"
                  onClick={() => {
                    setQuestion(example);
                    mutation.mutate(example);
                  }}
                  className="rounded-lg border border-border bg-card px-2.5 py-1.5 text-xs text-muted-foreground hover:border-primary hover:text-foreground"
                >
                  {example}
                </button>
              ),
            )}
          </div>
        </div>
      </Card>

      {error ? (
        <Card className="p-6">
          <h2 className="text-lg font-semibold">
            {error instanceof AssistantRequestError &&
            error.status === 503 &&
            error.code === "AI_UNAVAILABLE"
              ? t("unavailableTitle")
              : t("errorTitle")}
          </h2>
          <p className="mt-2 text-sm text-muted-foreground">
            {error instanceof AssistantRequestError &&
            error.status === 503 &&
            error.code === "AI_UNAVAILABLE"
              ? t("unavailableBody")
              : t("errorBody")}
          </p>
        </Card>
      ) : answer ? (
        <Card className="p-6">
          <div className="flex items-center gap-2">
            <div className="rounded-lg bg-muted p-2 text-primary">
              <Bot size={18} aria-hidden="true" />
            </div>
            <h2 className="text-lg font-semibold">{t("answerTitle")}</h2>
          </div>
          <p className="mt-4 whitespace-pre-wrap text-sm leading-relaxed">
            {answer.answer}
          </p>
          <div className="mt-6 border-t border-border pt-4">
            <h3 className="text-sm font-semibold">{t("citationsTitle")}</h3>
            {answer.citations.length === 0 ? (
              <p className="mt-2 text-xs text-muted-foreground">
                {t("noCitations")}
              </p>
            ) : (
              <ul className="mt-3 space-y-2">
                {answer.citations.map((citation, index) => (
                  <li key={`${citation.type}:${citation.recordId}`}>
                    <Link
                      href={citation.href}
                      className="group flex items-start justify-between gap-3 rounded-lg border border-border bg-background p-3 hover:border-primary"
                    >
                      <div>
                        <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                          [{index + 1}] {tSearch(`types.${citation.type}`)} ·{" "}
                          {citation.subtitle}
                        </p>
                        <p className="mt-0.5 text-sm font-semibold">
                          {citation.title}
                        </p>
                        <p className="mt-1 text-xs text-muted-foreground">
                          {citation.summary}
                        </p>
                      </div>
                      <ArrowUpRight
                        size={16}
                        aria-hidden="true"
                        className="shrink-0 text-muted-foreground group-hover:text-primary"
                      />
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </Card>
      ) : null}
    </div>
  );
}
