"use client";

import {
  Alert,
  AlertDescription,
  AlertTitle,
} from "@matrix-base/ui/components/alert";
import { Badge } from "@matrix-base/ui/components/badge";
import { cn } from "@matrix-base/ui/lib/utils";
import {
  ArrowUpRight,
  Bot,
  Check,
  Copy,
  Loader2,
  RefreshCw,
  Sparkles,
} from "lucide-react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { useEffect, useRef, useState } from "react";
import type { AssistantChatMessage } from "../lib/use-assistant-chat";
import { AssistantMarkdown } from "./assistant-markdown";

export interface AssistantMessageListProps {
  messages: AssistantChatMessage[];
  isStreaming: boolean;
  variant?: "full" | "compact";
  onRegenerate: (assistantMessageId: string) => void;
  onNavigate?: () => void;
}

function CopyAnswerButton({
  text,
  copyLabel,
  copiedLabel,
}: {
  text: string;
  copyLabel: string;
  copiedLabel: string;
}) {
  const [copied, setCopied] = useState(false);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, []);

  async function handleCopy() {
    if (!navigator.clipboard?.writeText) return;
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      if (timerRef.current) clearTimeout(timerRef.current);
      timerRef.current = setTimeout(() => setCopied(false), 2_000);
    } catch {
      // Clipboard API may be unavailable in restricted contexts.
    }
  }

  return (
    <button
      type="button"
      onClick={() => void handleCopy()}
      aria-label={copied ? copiedLabel : copyLabel}
      className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-medium text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
    >
      {copied ? (
        <>
          <Check size={12} aria-hidden="true" />
          <span>{copiedLabel}</span>
        </>
      ) : (
        <>
          <Copy size={12} aria-hidden="true" />
          <span>{copyLabel}</span>
        </>
      )}
    </button>
  );
}

export function AssistantMessageList({
  messages,
  isStreaming,
  variant = "full",
  onRegenerate,
  onNavigate,
}: AssistantMessageListProps) {
  const t = useTranslations("Assistant");
  const tSearch = useTranslations("Search");
  const isCompact = variant === "compact";

  function resolveErrorCopy(msg: AssistantChatMessage): {
    title: string;
    body: string;
  } {
    switch (msg.errorCode) {
      case "AI_UNAVAILABLE":
        return { title: t("unavailableTitle"), body: t("unavailableBody") };
      case "AI_TIMEOUT":
        return { title: t("timeoutTitle"), body: t("timeoutBody") };
      case "AI_CITATIONS_INVALID":
        return {
          title: t("citationInvalidTitle"),
          body: t("citationInvalidBody"),
        };
      case "AI_CONTEXT_LIMIT":
        return { title: t("contextLimitTitle"), body: t("contextLimitBody") };
      case "NETWORK_ERROR":
        return { title: t("networkErrorTitle"), body: t("networkErrorBody") };
      case "VALIDATION_ERROR":
        return {
          title: t("validationErrorTitle"),
          body: t("validationErrorBody"),
        };
      case "RATE_LIMITED":
        return { title: t("rateLimitTitle"), body: t("rateLimitBody") };
      default:
        return { title: t("errorTitle"), body: t("errorBody") };
    }
  }

  return (
    <div className={cn(isCompact ? "space-y-5" : "space-y-6")}>
      {messages.map((msg) => {
        if (msg.role === "user") {
          return (
            <div key={msg.id} className="flex justify-end">
              <div
                className={cn(
                  "max-w-[85%] rounded-2xl rounded-tr-sm bg-foreground text-sm leading-relaxed text-background",
                  isCompact ? "px-3.5 py-2.5" : "px-4 py-2.5",
                )}
              >
                {msg.content}
              </div>
            </div>
          );
        }

        const isActive =
          msg.status === "searching" || msg.status === "streaming";
        const hasContent = msg.content.trim().length > 0;
        const referencedSet = msg.referencedCitations
          ? new Set(msg.referencedCitations)
          : undefined;
        const errorCopy = msg.status === "error" ? resolveErrorCopy(msg) : null;

        return (
          <div
            key={msg.id}
            className={cn(
              isCompact
                ? "space-y-3"
                : "rounded-xl border border-border bg-card p-6",
            )}
          >
            <div
              className={cn("flex items-start gap-2.5", !isCompact && "gap-3")}
            >
              {isCompact ? (
                <div className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-md border border-border bg-secondary text-foreground">
                  <Sparkles size={12} aria-hidden="true" />
                </div>
              ) : (
                <div className="mt-0.5 shrink-0 rounded-lg bg-secondary p-2 text-primary">
                  <Bot size={18} aria-hidden="true" />
                </div>
              )}

              <div className="min-w-0 flex-1 space-y-3">
                {!isCompact && (
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="text-base font-semibold tracking-tight">
                      {t("answerTitle")}
                    </h2>
                    {msg.status === "cancelled" && (
                      <Badge variant="outline" className="text-[11px]">
                        {t("stopped")}
                      </Badge>
                    )}
                  </div>
                )}

                {isCompact && msg.status === "cancelled" && (
                  <Badge variant="outline" className="text-[10px]">
                    {t("stopped")}
                  </Badge>
                )}

                {msg.status === "searching" && (
                  <div
                    role="status"
                    className="flex items-center gap-2 text-xs text-muted-foreground"
                  >
                    <Loader2
                      size={13}
                      className="animate-spin"
                      aria-hidden="true"
                    />
                    <span>{t("searchingRecords")}</span>
                  </div>
                )}

                {msg.status === "streaming" && !hasContent && (
                  <div
                    role="status"
                    className="flex items-center gap-2 text-xs text-muted-foreground"
                  >
                    <Loader2
                      size={13}
                      className="animate-spin"
                      aria-hidden="true"
                    />
                    <span>{t("generating")}</span>
                  </div>
                )}

                {hasContent && (
                  <div className="min-w-0">
                    <AssistantMarkdown isStreaming={isActive}>
                      {msg.content}
                    </AssistantMarkdown>
                  </div>
                )}

                {msg.status === "cancelled" && hasContent && (
                  <p className="text-[11px] text-muted-foreground">
                    {t("cancelledPartial")}
                  </p>
                )}

                {errorCopy && (
                  <Alert variant="destructive">
                    <AlertTitle className={isCompact ? "text-xs" : "text-sm"}>
                      {errorCopy.title}
                    </AlertTitle>
                    <AlertDescription className={isCompact ? "text-xs" : ""}>
                      {errorCopy.body}
                    </AlertDescription>
                  </Alert>
                )}

                {msg.citations && msg.citations.length > 0 && (
                  <div
                    className={cn(
                      "space-y-2",
                      !isCompact && "mt-4 border-t border-border pt-4",
                    )}
                  >
                    <div className="flex items-center gap-2">
                      <h3
                        className={cn(
                          "font-semibold",
                          isCompact
                            ? "text-[11px] text-muted-foreground"
                            : "text-sm",
                        )}
                      >
                        {msg.citationsValidated === false
                          ? t("verifyingSources")
                          : t("citationsTitle")}
                      </h3>
                      {msg.citationsValidated === true && (
                        <Badge variant="secondary" className="text-[10px]">
                          {t("verifiedSources")}
                        </Badge>
                      )}
                    </div>
                    <ul className={cn(isCompact ? "space-y-1.5" : "space-y-2")}>
                      {msg.citations.map((citation, index) => {
                        const marker = index + 1;
                        const isReferenced =
                          referencedSet === undefined ||
                          referencedSet.has(marker);
                        return (
                          <li key={`${citation.type}:${citation.recordId}`}>
                            <Link
                              href={citation.href}
                              onClick={onNavigate}
                              className={cn(
                                "group flex items-start justify-between gap-2 rounded-lg border transition-colors",
                                isCompact
                                  ? "border-border bg-secondary/40 p-2.5 hover:bg-secondary"
                                  : "border-border bg-background p-3.5 hover:border-primary/60",
                                !isReferenced && "opacity-65",
                              )}
                            >
                              <div className="min-w-0">
                                <div className="flex flex-wrap items-center gap-1.5">
                                  <Badge
                                    variant={
                                      referencedSet?.has(marker)
                                        ? "default"
                                        : "secondary"
                                    }
                                    className={cn(
                                      isCompact
                                        ? "h-4 px-1.5 text-[10px]"
                                        : "text-[11px]",
                                    )}
                                  >
                                    [{marker}]{" "}
                                    {tSearch(`types.${citation.type}`)}
                                  </Badge>
                                  <span
                                    className={cn(
                                      "text-muted-foreground",
                                      isCompact
                                        ? "truncate text-[11px]"
                                        : "text-xs",
                                    )}
                                  >
                                    {citation.subtitle}
                                  </span>
                                </div>
                                <p
                                  className={cn(
                                    "mt-1 font-semibold",
                                    isCompact ? "truncate text-xs" : "text-sm",
                                  )}
                                >
                                  {citation.title}
                                </p>
                                {!isCompact && (
                                  <p className="mt-1 text-xs text-muted-foreground">
                                    {citation.summary}
                                  </p>
                                )}
                              </div>
                              <ArrowUpRight
                                size={isCompact ? 13 : 16}
                                aria-hidden="true"
                                className="mt-0.5 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-primary"
                              />
                            </Link>
                          </li>
                        );
                      })}
                    </ul>
                  </div>
                )}

                {msg.status === "complete" &&
                  msg.citations &&
                  msg.citations.length === 0 &&
                  !isCompact && (
                    <p className="border-t border-border pt-3 text-xs text-muted-foreground">
                      {t("noCitations")}
                    </p>
                  )}

                {(hasContent || !isStreaming) && (
                  <div className="flex flex-wrap items-center gap-1 pt-1">
                    {hasContent && (
                      <CopyAnswerButton
                        text={msg.content}
                        copyLabel={t("copy")}
                        copiedLabel={t("copied")}
                      />
                    )}
                    {!isStreaming && !isActive && (
                      <button
                        type="button"
                        onClick={() => onRegenerate(msg.id)}
                        className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-medium text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
                      >
                        <RefreshCw size={12} aria-hidden="true" />
                        <span>{t("regenerate")}</span>
                      </button>
                    )}
                  </div>
                )}
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}
