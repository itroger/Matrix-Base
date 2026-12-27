"use client";

import { Button } from "@matrix-base/ui/components/button";
import { RotateCcw } from "lucide-react";
import { useTranslations } from "next-intl";
import { useEffect, useRef, useState } from "react";
import { useAssistantChat } from "../lib/use-assistant-chat";
import { AssistantComposer } from "./assistant-composer";
import { AssistantMessageList } from "./assistant-message-list";

export function AssistantPanel() {
  const t = useTranslations("Assistant");
  const [question, setQuestion] = useState("");
  const endRef = useRef<HTMLDivElement>(null);
  const {
    messages,
    isStreaming,
    sendMessage,
    stopGenerating,
    regenerate,
    resetConversation,
  } = useAssistantChat();

  const lastMessage = messages.at(-1);
  const lastScrollToken = lastMessage
    ? `${messages.length}:${lastMessage.status}:${lastMessage.content.length}`
    : "";
  useEffect(() => {
    if (!lastScrollToken) return;
    const justSentUserMessage = lastMessage?.role === "user";
    const distanceFromBottom =
      document.documentElement.scrollHeight -
      window.scrollY -
      window.innerHeight;
    if (!justSentUserMessage && distanceFromBottom >= 160) return;
    endRef.current?.scrollIntoView({
      behavior: justSentUserMessage ? "smooth" : "auto",
      block: "end",
    });
  }, [lastScrollToken, lastMessage?.role]);

  function handleSubmit() {
    const trimmed = question.trim();
    if (!trimmed || isStreaming) return;
    sendMessage(trimmed);
    setQuestion("");
  }

  return (
    <div className="mt-8 space-y-6">
      {messages.length > 0 && (
        <div className="space-y-4">
          <div className="flex justify-end">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={resetConversation}
              className="gap-1.5 text-xs text-muted-foreground hover:text-foreground"
            >
              <RotateCcw size={13} aria-hidden="true" />
              {t("newChat")}
            </Button>
          </div>
          <AssistantMessageList
            messages={messages}
            isStreaming={isStreaming}
            variant="full"
            onRegenerate={regenerate}
          />
          <div ref={endRef} />
        </div>
      )}

      <div className="space-y-4">
        <AssistantComposer
          variant={messages.length === 0 ? "hero" : "docked"}
          id="assistant-question"
          ariaLabel={t("inputLabel")}
          value={question}
          onChange={setQuestion}
          onSubmit={handleSubmit}
          onStop={stopGenerating}
          isPending={isStreaming}
          placeholder={t("placeholder")}
          minLength={3}
          minLengthHint={t("minLengthHint", { min: 3 })}
          submitLabel={t("submit")}
          submittingLabel={t("submitting")}
          stopLabel={t("stop")}
          footerLeft={
            <p className="truncate text-[11px] text-muted-foreground/80">
              {t("disclaimer")}
            </p>
          }
        />

        {messages.length === 0 && (
          <div className="pt-1">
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
                      setQuestion("");
                      sendMessage(example);
                    }}
                    className="h-auto max-w-full shrink whitespace-normal py-1.5 text-left text-xs font-normal text-muted-foreground hover:text-foreground"
                  >
                    {example}
                  </Button>
                ),
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
