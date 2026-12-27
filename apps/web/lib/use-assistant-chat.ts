"use client";

import type {
  AssistantHistoryMessage,
  AssistantStreamMetrics,
  SearchHit,
} from "@matrix-base/schemas";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  AssistantStreamError,
  streamAssistantAnswer,
} from "./assistant-stream";

export type AssistantMessageStatus =
  "searching" | "streaming" | "complete" | "cancelled" | "error";

export interface AssistantChatMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  status: AssistantMessageStatus;
  question?: string;
  citations?: SearchHit[];
  citationsValidated?: boolean;
  referencedCitations?: number[];
  grounded?: boolean;
  errorCode?: string;
  errorStatus?: number;
  errorMessage?: string;
  metrics?: AssistantStreamMetrics;
}

const MAX_HISTORY_TURNS = 10;

function buildHistoryFromMessages(
  messages: readonly AssistantChatMessage[],
): AssistantHistoryMessage[] {
  const history: AssistantHistoryMessage[] = [];
  for (const msg of messages) {
    const trimmed = msg.content.trim();
    if (!trimmed) continue;
    if (msg.role === "user") {
      history.push({ role: "user", content: trimmed.slice(0, 4000) });
    } else if (msg.role === "assistant" && msg.status === "complete") {
      history.push({ role: "assistant", content: trimmed.slice(0, 4000) });
    }
  }
  return history.slice(-MAX_HISTORY_TURNS);
}

function makeId(prefix: string): string {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

export function useAssistantChat() {
  const [messages, setMessages] = useState<AssistantChatMessage[]>([]);
  const [isStreaming, setIsStreaming] = useState(false);
  const messagesRef = useRef<AssistantChatMessage[]>([]);
  const activeControllerRef = useRef<AbortController | null>(null);
  const activeMessageIdRef = useRef<string | null>(null);

  const commitMessages = useCallback(
    (updater: (prev: AssistantChatMessage[]) => AssistantChatMessage[]) => {
      const next = updater(messagesRef.current);
      messagesRef.current = next;
      setMessages(next);
    },
    [],
  );

  useEffect(() => {
    return () => {
      activeControllerRef.current?.abort();
      activeControllerRef.current = null;
      activeMessageIdRef.current = null;
    };
  }, []);

  const runStream = useCallback(
    async (
      assistantId: string,
      question: string,
      history: AssistantHistoryMessage[],
    ) => {
      activeControllerRef.current?.abort();
      const controller = new AbortController();
      activeControllerRef.current = controller;
      activeMessageIdRef.current = assistantId;
      setIsStreaming(true);

      const updateAssistant = (
        updater: (prev: AssistantChatMessage) => AssistantChatMessage,
      ) => {
        commitMessages((prev) =>
          prev.map((msg) => (msg.id === assistantId ? updater(msg) : msg)),
        );
      };

      try {
        await streamAssistantAnswer({
          question,
          history,
          signal: controller.signal,
          onEvent: (event) => {
            if (activeControllerRef.current !== controller) return;
            switch (event.event) {
              case "response.created": {
                updateAssistant((msg) => ({
                  ...msg,
                  status: msg.content.length > 0 ? "streaming" : "searching",
                }));
                break;
              }
              case "citations": {
                updateAssistant((msg) => ({
                  ...msg,
                  citations: event.data.citations,
                  grounded: event.data.grounded,
                  citationsValidated: event.data.validated,
                  ...(event.data.referenced
                    ? { referencedCitations: event.data.referenced }
                    : {}),
                }));
                break;
              }
              case "response.output_text.delta": {
                updateAssistant((msg) => ({
                  ...msg,
                  status: "streaming",
                  content: msg.content + event.data.delta,
                }));
                break;
              }
              case "response.completed": {
                const validation = event.data.citationValidation;
                const citationsValidated =
                  (event.data.grounded === false &&
                    event.data.citations.length === 0) ||
                  validation?.valid === true;
                updateAssistant((msg) => ({
                  ...msg,
                  status: citationsValidated ? "complete" : "error",
                  content: event.data.answer,
                  citations: event.data.citations,
                  grounded: event.data.grounded,
                  citationsValidated,
                  ...(citationsValidated && validation
                    ? { referencedCitations: validation.referenced }
                    : {}),
                  metrics: event.data.metrics,
                  ...(!citationsValidated
                    ? {
                        errorCode: "AI_CITATIONS_INVALID",
                        errorMessage:
                          "AI assistant citations could not be verified",
                      }
                    : {}),
                }));
                break;
              }
              case "response.failed": {
                const isCitationInvalid =
                  event.data.code === "AI_CITATIONS_INVALID";
                updateAssistant((msg) => ({
                  ...msg,
                  status: "error",
                  // Fail closed: clear unverified partial text when citations fail validation.
                  content: isCitationInvalid ? "" : msg.content,
                  errorCode: event.data.code,
                  errorMessage: event.data.message,
                  ...(isCitationInvalid ? { citationsValidated: false } : {}),
                }));
                break;
              }
              case "response.cancelled": {
                updateAssistant((msg) => ({
                  ...msg,
                  status: "cancelled",
                }));
                break;
              }
            }
          },
        });
      } catch (error) {
        if (controller.signal.aborted) {
          updateAssistant((msg) =>
            msg.status === "complete" || msg.status === "error"
              ? msg
              : { ...msg, status: "cancelled" },
          );
          return;
        }
        if (error instanceof AssistantStreamError) {
          updateAssistant((msg) => ({
            ...msg,
            status: "error",
            errorCode: error.code,
            errorStatus: error.status,
            errorMessage: error.message,
          }));
        } else {
          updateAssistant((msg) => ({
            ...msg,
            status: "error",
            errorCode: "NETWORK_ERROR",
            errorMessage:
              error instanceof Error
                ? error.message
                : "Stream connection interrupted",
          }));
        }
      } finally {
        if (activeControllerRef.current === controller) {
          activeControllerRef.current = null;
          activeMessageIdRef.current = null;
          setIsStreaming(false);
        }
      }
    },
    [commitMessages],
  );

  const sendMessage = useCallback(
    (rawQuestion: string) => {
      const trimmed = rawQuestion.trim();
      if (!trimmed || activeControllerRef.current) return;

      const history = buildHistoryFromMessages(messagesRef.current);
      const userMessage: AssistantChatMessage = {
        id: makeId("user"),
        role: "user",
        content: trimmed,
        status: "complete",
      };
      const assistantId = makeId("assistant");
      const assistantMessage: AssistantChatMessage = {
        id: assistantId,
        role: "assistant",
        content: "",
        status: "searching",
        question: trimmed,
      };
      commitMessages((prev) => [...prev, userMessage, assistantMessage]);
      void runStream(assistantId, trimmed, history);
    },
    [commitMessages, runStream],
  );

  const stopGenerating = useCallback(() => {
    const controller = activeControllerRef.current;
    const messageId = activeMessageIdRef.current;
    if (!controller) return;
    activeControllerRef.current = null;
    activeMessageIdRef.current = null;
    controller.abort();
    setIsStreaming(false);
    if (messageId) {
      commitMessages((prev) =>
        prev.map((msg) =>
          msg.id === messageId &&
          (msg.status === "searching" || msg.status === "streaming")
            ? { ...msg, status: "cancelled" }
            : msg,
        ),
      );
    }
  }, [commitMessages]);

  const regenerate = useCallback(
    (assistantMessageId: string) => {
      if (activeControllerRef.current) return;
      const current = messagesRef.current;
      const idx = current.findIndex(
        (m) => m.id === assistantMessageId && m.role === "assistant",
      );
      if (idx === -1) return;
      const target = current[idx];
      if (!target) return;
      const precedingUserIdx = idx > 0 ? idx - 1 : -1;
      const precedingUser =
        precedingUserIdx >= 0 ? current[precedingUserIdx] : undefined;
      const question =
        target.question ??
        (precedingUser?.role === "user" ? precedingUser.content : undefined);
      if (!question) return;

      const historySliceEnd =
        precedingUser?.role === "user" ? precedingUserIdx : idx;
      const history = buildHistoryFromMessages(
        current.slice(0, historySliceEnd),
      );

      commitMessages(() => [
        ...current.slice(0, idx),
        {
          id: assistantMessageId,
          role: "assistant" as const,
          content: "",
          status: "searching" as const,
          question,
        },
      ]);
      void runStream(assistantMessageId, question, history);
    },
    [commitMessages, runStream],
  );

  const resetConversation = useCallback(() => {
    activeControllerRef.current?.abort();
    activeControllerRef.current = null;
    activeMessageIdRef.current = null;
    setIsStreaming(false);
    commitMessages(() => []);
  }, [commitMessages]);

  return {
    messages,
    isStreaming,
    sendMessage,
    stopGenerating,
    regenerate,
    resetConversation,
  };
}
