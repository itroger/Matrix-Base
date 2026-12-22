"use client";

import {
  type AssistantAnswer,
  AssistantAnswer as AssistantAnswerSchema,
} from "@matrixbase/schemas";
import { Badge } from "@matrixbase/ui/components/badge";
import { useMutation } from "@tanstack/react-query";
import {
  ArrowUpRight,
  Loader2,
  RotateCcw,
  Sparkles,
  X,
} from "lucide-react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { useEffect, useRef, useState } from "react";
import { ApiClientError } from "../lib/api-mutator";
import { getApiV1Search, postApiV1Assistant } from "../lib/generated/api";
import { AssistantComposer } from "./assistant-composer";

class AssistantRequestError extends Error {
  readonly status: number;
  readonly code?: string;
  constructor(message: string, status: number, code?: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

interface ChatMessage {
  id: string;
  role: "user" | "assistant" | "error";
  content: string;
  citations?: AssistantAnswer["citations"];
  errorTitle?: string;
}

interface AssistantDrawerProps {
  open: boolean;
  onClose: () => void;
}

export function AssistantDrawer({ open, onClose }: AssistantDrawerProps) {
  const t = useTranslations("Assistant");
  const tNav = useTranslations("Nav");
  const tSearch = useTranslations("Search");

  const [input, setInput] = useState("");
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const scrollRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);

  const mutation = useMutation({
    mutationFn: async (question: string) => {
      try {
        const body = await postApiV1Assistant({ question });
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
    onSuccess: (data) => {
      setMessages((prev) => [
        ...prev,
        {
          id: `${Date.now()}-assistant`,
          role: "assistant",
          content: data.answer,
          citations: data.citations,
        },
      ]);
    },
    onError: (error) => {
      const isUnavailable =
        error instanceof AssistantRequestError &&
        error.status === 503 &&
        error.code === "AI_UNAVAILABLE";
      setMessages((prev) => [
        ...prev,
        {
          id: `${Date.now()}-error`,
          role: "error",
          errorTitle: isUnavailable ? t("unavailableTitle") : t("errorTitle"),
          content: isUnavailable ? t("unavailableBody") : t("errorBody"),
        },
      ]);
    },
  });

  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (event: globalThis.KeyboardEvent) => {
      if (event.key === "Escape") {
        onClose();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    const timer = window.setTimeout(() => inputRef.current?.focus(), 80);
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
      window.clearTimeout(timer);
    };
  }, [open, onClose]);

  const [preview, setPreview] = useState<AssistantAnswer["citations"]>([]);
  const pendingQuestion = mutation.isPending ? mutation.variables : undefined;
  useEffect(() => {
    if (mutation.isError) return;
    setPreview([]);
    if (!pendingQuestion || !open) return;
    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      try {
        const result = await getApiV1Search(
          { q: pendingQuestion.slice(0, 200), limit: 2, offset: 0 },
          { signal: controller.signal },
        );
        if (!controller.signal.aborted) setPreview(result.items);
      } catch {
        // A preview failure must not interrupt the assistant request.
      }
    }, 500);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [pendingQuestion, open, mutation.isError]);

  useEffect(() => {
    if (!scrollRef.current) return;
    scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
  }, [messages, mutation.isPending, preview]);

  function sendQuestion(raw: string) {
    const trimmed = raw.trim();
    if (!trimmed || mutation.isPending) return;
    setMessages((prev) => [
      ...prev,
      { id: `${Date.now()}-user`, role: "user", content: trimmed },
    ]);
    setInput("");
    mutation.mutate(trimmed);
  }

  if (!open) return null;

  return (
    <aside
      aria-label={tNav("assistant")}
      className="fixed inset-0 z-50 flex h-screen w-full shrink-0 flex-col border-l border-border bg-background lg:sticky lg:inset-auto lg:top-0 lg:z-30 lg:w-[400px] xl:w-[420px]"
    >
      {/* Header */}
      <div className="flex h-16 shrink-0 items-center justify-between px-4">
        <div className="flex items-center gap-2">
          <svg
            xmlns="http://www.w3.org/2000/svg"
            viewBox="0 0 120 120"
            className="h-5 w-5 shrink-0"
            fill="none"
            aria-hidden="true"
          >
            <path
              className="fill-foreground"
              d="M42 20H26C21.5817 20 18 23.5817 18 28V92C18 96.4183 21.5817 100 26 100H42V88H30V32H42V20Z"
            />
            <path
              className="fill-foreground"
              d="M78 20H94C98.4183 20 102 23.5817 102 28V92C102 96.4183 98.4183 100 94 100H78V88H90V32H78V20Z"
            />
            <rect
              className="fill-foreground"
              x="42"
              y="42"
              width="15"
              height="15"
              rx="3"
            />
            <rect
              className="fill-[#c86242] dark:fill-[#d97757]"
              x="63"
              y="42"
              width="15"
              height="15"
              rx="3"
            />
            <rect
              className="fill-foreground"
              x="42"
              y="63"
              width="15"
              height="15"
              rx="3"
            />
            <rect
              className="fill-foreground"
              x="63"
              y="63"
              width="15"
              height="15"
              rx="3"
            />
          </svg>
          <span className="text-sm font-semibold tracking-tight text-foreground">
            Matrix
          </span>
        </div>

          <div className="flex items-center gap-1">
            {messages.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  setMessages([]);
                  mutation.reset();
                }}
                title="Reset"
                className="inline-flex h-8 w-8 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
              >
                <RotateCcw size={14} aria-hidden="true" />
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Close"
              className="inline-flex h-8 w-8 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
            >
              <X size={16} aria-hidden="true" />
            </button>
          </div>
        </div>

        {messages.length === 0 ? (
          <div className="flex flex-1 flex-col items-center justify-center px-5 pb-20">
            <div className="mb-6 flex flex-col items-center text-center">
              <div className="flex items-center justify-center gap-2.5">
                <svg
                  xmlns="http://www.w3.org/2000/svg"
                  viewBox="0 0 120 120"
                  className="h-7 w-7 shrink-0"
                  fill="none"
                  aria-hidden="true"
                >
                  <path
                    className="fill-foreground"
                    d="M42 20H26C21.5817 20 18 23.5817 18 28V92C18 96.4183 21.5817 100 26 100H42V88H30V32H42V20Z"
                  />
                  <path
                    className="fill-foreground"
                    d="M78 20H94C98.4183 20 102 23.5817 102 28V92C102 96.4183 98.4183 100 94 100H78V88H90V32H78V20Z"
                  />
                  <rect
                    className="fill-foreground"
                    x="42"
                    y="42"
                    width="15"
                    height="15"
                    rx="3"
                  />
                  <rect
                    className="fill-[#c86242] dark:fill-[#d97757]"
                    x="63"
                    y="42"
                    width="15"
                    height="15"
                    rx="3"
                  />
                  <rect
                    className="fill-foreground"
                    x="42"
                    y="63"
                    width="15"
                    height="15"
                    rx="3"
                  />
                  <rect
                    className="fill-foreground"
                    x="63"
                    y="63"
                    width="15"
                    height="15"
                    rx="3"
                  />
                </svg>
                <h2 className="font-serif text-[24px] font-normal tracking-[-0.02em] text-foreground">
                  {t("heroGreeting")}
                </h2>
              </div>
            </div>
            <AssistantComposer
              variant="hero"
              value={input}
              onChange={setInput}
              onSubmit={() => sendQuestion(input)}
              isPending={mutation.isPending}
              placeholder={t("placeholder")}
              submitLabel={t("submit")}
              submittingLabel={t("submitting")}
              ariaLabel={t("inputLabel")}
              inputRef={inputRef}
            />
          </div>
        ) : (
          <>
            {/* Messages */}
            <div ref={scrollRef} className="flex-1 overflow-y-auto px-4 py-5">
              <div className="space-y-5">
                {messages.map((msg) => {
                  if (msg.role === "user") {
                    return (
                      <div key={msg.id} className="flex justify-end">
                        <div className="max-w-[85%] rounded-2xl rounded-tr-sm bg-foreground px-3.5 py-2.5 text-sm leading-relaxed text-background">
                          {msg.content}
                        </div>
                      </div>
                    );
                  }

                  if (msg.role === "error") {
                    return (
                      <div
                        key={msg.id}
                        className="rounded-xl border border-destructive/30 bg-destructive/5 p-3.5 text-xs"
                      >
                        {msg.errorTitle && (
                          <p className="font-semibold text-destructive">
                            {msg.errorTitle}
                          </p>
                        )}
                        <p className="mt-1 text-muted-foreground">
                          {msg.content}
                        </p>
                      </div>
                    );
                  }

                  return (
                    <div key={msg.id} className="space-y-3">
                      <div className="flex items-start gap-2.5">
                        <div className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-md border border-border bg-secondary text-foreground">
                          <Sparkles size={12} aria-hidden="true" />
                        </div>
                        <div className="min-w-0 flex-1 space-y-3">
                          <p className="whitespace-pre-wrap text-sm leading-relaxed text-foreground">
                            {msg.content}
                          </p>
                          {msg.citations && msg.citations.length > 0 && (
                            <div className="space-y-1.5 pt-1">
                              <p className="text-[11px] font-medium text-muted-foreground">
                                {t("citationsTitle")}
                              </p>
                              <ul className="space-y-1.5">
                                {msg.citations.map((citation, index) => (
                                  <li
                                    key={`${citation.type}:${citation.recordId}`}
                                  >
                                    <Link
                                      href={citation.href}
                                      onClick={onClose}
                                      className="group flex items-start justify-between gap-2 rounded-lg border border-border bg-secondary/40 p-2.5 transition-colors hover:bg-secondary"
                                    >
                                      <div className="min-w-0">
                                        <div className="flex items-center gap-1.5">
                                          <Badge
                                            variant="secondary"
                                            className="h-4 px-1.5 text-[10px]"
                                          >
                                            [{index + 1}]{" "}
                                            {tSearch(`types.${citation.type}`)}
                                          </Badge>
                                          <span className="truncate text-[11px] text-muted-foreground">
                                            {citation.subtitle}
                                          </span>
                                        </div>
                                        <p className="mt-1 truncate text-xs font-medium text-foreground">
                                          {citation.title}
                                        </p>
                                      </div>
                                      <ArrowUpRight
                                        size={13}
                                        aria-hidden="true"
                                        className="mt-0.5 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-foreground"
                                      />
                                    </Link>
                                  </li>
                                ))}
                              </ul>
                            </div>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}

                {(mutation.isPending || mutation.isError) && preview.length > 0 && (
                  <div className="space-y-2 text-sm" aria-live="polite">
                    <p className="text-xs text-muted-foreground">{t(mutation.isError ? "previewFallback" : "previewTitle")}</p>
                    {preview.map((item) => (
                      <Link key={item.href} href={item.href} onClick={onClose} className="block rounded-lg border p-3 hover:bg-accent">
                        <span className="font-medium">{item.title}</span>
                        <span className="block text-xs text-muted-foreground">{item.subtitle}</span>
                        <span className="line-clamp-2">{item.summary}</span>
                      </Link>
                    ))}
                  </div>
                )}
                {mutation.isPending && (
                  <div className="flex items-center gap-2.5 text-xs text-muted-foreground">
                    <div className="flex h-6 w-6 items-center justify-center rounded-md border border-border bg-secondary text-foreground">
                      <Loader2 size={12} className="animate-spin" />
                    </div>
                    <span>{t("submitting")}</span>
                  </div>
                )}
              </div>
            </div>

            {/* Sticky Composer */}
            <div
              className="shrink-0 bg-background px-4 pt-2 pb-4"
              style={{ paddingBottom: "max(1rem, env(safe-area-inset-bottom))" }}
            >
              <AssistantComposer
                variant="docked"
                value={input}
                onChange={setInput}
                onSubmit={() => sendQuestion(input)}
                isPending={mutation.isPending}
                placeholder={t("placeholder")}
                submitLabel={t("submit")}
                submittingLabel={t("submitting")}
                ariaLabel={t("inputLabel")}
                inputRef={inputRef}
              />
            </div>
          </>
        )}
      </aside>
  );
}
