"use client";

import { RotateCcw, X } from "lucide-react";
import { useTranslations } from "next-intl";
import { useEffect, useRef, useState } from "react";
import { useAssistantChat } from "../lib/use-assistant-chat";
import { AssistantComposer } from "./assistant-composer";
import { AssistantMessageList } from "./assistant-message-list";

interface AssistantDrawerProps {
  open: boolean;
  onClose: () => void;
}

export function AssistantDrawer({ open, onClose }: AssistantDrawerProps) {
  const t = useTranslations("Assistant");
  const tNav = useTranslations("Nav");

  const [input, setInput] = useState("");
  const scrollRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const {
    messages,
    isStreaming,
    sendMessage,
    stopGenerating,
    regenerate,
    resetConversation,
  } = useAssistantChat();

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

  const lastMessage = messages.at(-1);
  const lastContentLength = lastMessage?.content.length ?? 0;
  useEffect(() => {
    const container = scrollRef.current;
    if (!container || messages.length === 0) return;
    if (lastContentLength < 0) return;
    const nearBottom =
      container.scrollHeight - container.scrollTop - container.clientHeight <
      140;
    if (nearBottom || lastMessage?.role === "user") {
      container.scrollTop = container.scrollHeight;
    }
  }, [messages.length, lastContentLength, lastMessage?.role]);

  function sendQuestion(raw: string) {
    const trimmed = raw.trim();
    if (!trimmed || isStreaming) return;
    sendMessage(trimmed);
    setInput("");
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
              onClick={resetConversation}
              aria-label={t("newChat")}
              title={t("newChat")}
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
            onStop={stopGenerating}
            isPending={isStreaming}
            placeholder={t("placeholder")}
            minLength={3}
            minLengthHint={t("minLengthHint", { min: 3 })}
            submitLabel={t("submit")}
            submittingLabel={t("submitting")}
            stopLabel={t("stop")}
            ariaLabel={t("inputLabel")}
            inputRef={inputRef}
          />
        </div>
      ) : (
        <>
          <div ref={scrollRef} className="flex-1 overflow-y-auto px-4 py-5">
            <AssistantMessageList
              messages={messages}
              isStreaming={isStreaming}
              variant="compact"
              onRegenerate={regenerate}
              onNavigate={onClose}
            />
          </div>

          <div
            className="shrink-0 bg-background px-4 pt-2 pb-4"
            style={{ paddingBottom: "max(1rem, env(safe-area-inset-bottom))" }}
          >
            <AssistantComposer
              variant="docked"
              value={input}
              onChange={setInput}
              onSubmit={() => sendQuestion(input)}
              onStop={stopGenerating}
              isPending={isStreaming}
              placeholder={t("placeholder")}
              minLength={3}
              minLengthHint={t("minLengthHint", { min: 3 })}
              submitLabel={t("submit")}
              submittingLabel={t("submitting")}
              stopLabel={t("stop")}
              ariaLabel={t("inputLabel")}
              inputRef={inputRef}
            />
          </div>
        </>
      )}
    </aside>
  );
}
