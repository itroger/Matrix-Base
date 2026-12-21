"use client";

import { AssistantAnswer as AssistantAnswerSchema } from "@matrixbase/schemas";
import {
  Alert,
  AlertDescription,
  AlertTitle,
} from "@matrixbase/ui/components/alert";
import { Badge } from "@matrixbase/ui/components/badge";
import { Button } from "@matrixbase/ui/components/button";
import { Card } from "@matrixbase/ui/components/card";
import { Label } from "@matrixbase/ui/components/label";
import { Textarea } from "@matrixbase/ui/components/textarea";
import { useMutation } from "@tanstack/react-query";
import { ArrowUpRight, Bot, Send } from "lucide-react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { type FormEvent, useState } from "react";
import { ApiClientError } from "../lib/api-mutator";
import { postApiV1Assistant } from "../lib/generated/api";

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
      try {
        const body = await postApiV1Assistant({ question: input });
        const parsed = AssistantAnswerSchema.safeParse(body);
        if (!parsed.success) {
          throw new AssistantRequestError("Unexpected assistant response", 200);
        }
        return parsed.data;
      } catch (error) {
        if (error instanceof ApiClientError) {
          throw new AssistantRequestError(
            error.message,
            error.status,
            error.info?.error?.code,
          );
        }
        throw error;
      }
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
          <Label htmlFor="assistant-question" className="block">
            {t("inputLabel")}
          </Label>
          <Textarea
            id="assistant-question"
            value={question}
            onChange={(event) => setQuestion(event.target.value)}
            maxLength={500}
            rows={3}
            placeholder={t("placeholder")}
          />
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="max-w-xl text-xs text-muted-foreground">
              {t("disclaimer")}
            </p>
            <Button
              type="submit"
              disabled={mutation.isPending || !question.trim()}
            >
              <Send size={14} aria-hidden="true" />
              {mutation.isPending ? t("submitting") : t("submit")}
            </Button>
          </div>
        </form>
        <div className="mt-4 border-t border-border pt-3">
          <p className="text-xs font-medium text-muted-foreground">
            {t("exampleLabel")}
          </p>
          <div className="mt-2 flex flex-wrap gap-2">
            {[t("exampleOne"), t("exampleTwo"), t("exampleThree")].map(
              (example) => (
                <Button
                  key={example}
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    setQuestion(example);
                    mutation.mutate(example);
                  }}
                  className="h-auto whitespace-normal py-1.5 text-left text-xs font-normal text-muted-foreground hover:text-foreground"
                >
                  {example}
                </Button>
              ),
            )}
          </div>
        </div>
      </Card>

      {error ? (
        <Alert variant="destructive">
          <AlertTitle className="text-base">
            {error instanceof AssistantRequestError &&
            error.status === 503 &&
            error.code === "AI_UNAVAILABLE"
              ? t("unavailableTitle")
              : t("errorTitle")}
          </AlertTitle>
          <AlertDescription>
            {error instanceof AssistantRequestError &&
            error.status === 503 &&
            error.code === "AI_UNAVAILABLE"
              ? t("unavailableBody")
              : t("errorBody")}
          </AlertDescription>
        </Alert>
      ) : answer ? (
        <Card className="p-6">
          <div className="flex items-center gap-2.5">
            <div className="rounded-lg bg-secondary p-2 text-primary">
              <Bot size={18} aria-hidden="true" />
            </div>
            <h2 className="text-lg font-semibold tracking-tight">
              {t("answerTitle")}
            </h2>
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
                      className="group flex items-start justify-between gap-3 rounded-lg border border-border bg-background p-3.5 transition-colors hover:border-primary/60"
                    >
                      <div>
                        <div className="flex flex-wrap items-center gap-1.5">
                          <Badge variant="secondary" className="text-[11px]">
                            [{index + 1}] {tSearch(`types.${citation.type}`)}
                          </Badge>
                          <span className="text-xs text-muted-foreground">
                            {citation.subtitle}
                          </span>
                        </div>
                        <p className="mt-1 text-sm font-semibold">
                          {citation.title}
                        </p>
                        <p className="mt-1 text-xs text-muted-foreground">
                          {citation.summary}
                        </p>
                      </div>
                      <ArrowUpRight
                        size={16}
                        aria-hidden="true"
                        className="shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-primary"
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
