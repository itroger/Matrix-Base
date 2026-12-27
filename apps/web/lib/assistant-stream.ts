import {
  type AssistantHistoryMessage,
  type AssistantStreamCancelledEvent,
  AssistantStreamCancelledEvent as AssistantStreamCancelledEventSchema,
  type AssistantStreamCitationsEvent,
  AssistantStreamCitationsEvent as AssistantStreamCitationsEventSchema,
  type AssistantStreamCompletedEvent,
  AssistantStreamCompletedEvent as AssistantStreamCompletedEventSchema,
  type AssistantStreamCreatedEvent,
  AssistantStreamCreatedEvent as AssistantStreamCreatedEventSchema,
  type AssistantStreamDeltaEvent,
  AssistantStreamDeltaEvent as AssistantStreamDeltaEventSchema,
  type AssistantStreamFailedEvent,
  AssistantStreamFailedEvent as AssistantStreamFailedEventSchema,
} from "@matrix-base/schemas";

export class AssistantStreamError extends Error {
  readonly status: number;
  readonly code: string;
  readonly retryable: boolean;

  constructor(
    message: string,
    status: number,
    code = "AI_UNAVAILABLE",
    retryable = true,
  ) {
    super(message);
    this.name = "AssistantStreamError";
    this.status = status;
    this.code = code;
    this.retryable = retryable;
  }
}

export type AssistantClientStreamEvent =
  | { event: "response.created"; data: AssistantStreamCreatedEvent }
  | { event: "citations"; data: AssistantStreamCitationsEvent }
  | { event: "response.output_text.delta"; data: AssistantStreamDeltaEvent }
  | { event: "response.completed"; data: AssistantStreamCompletedEvent }
  | { event: "response.failed"; data: AssistantStreamFailedEvent }
  | { event: "response.cancelled"; data: AssistantStreamCancelledEvent };

const MAX_SSE_BUFFER_CHARS = 2 * 1024 * 1024;

export interface StreamAssistantOptions {
  question: string;
  history?: AssistantHistoryMessage[];
  signal?: AbortSignal;
  onEvent: (event: AssistantClientStreamEvent) => void;
}

function parseEventFrame(
  eventName: string,
  rawData: string,
): AssistantClientStreamEvent | null {
  let payload: unknown;
  try {
    payload = JSON.parse(rawData);
  } catch {
    throw new AssistantStreamError(
      "Malformed SSE event payload",
      502,
      "INVALID_RESPONSE",
      true,
    );
  }

  switch (eventName) {
    case "response.created": {
      const parsed = AssistantStreamCreatedEventSchema.safeParse(payload);
      if (!parsed.success) {
        throw new AssistantStreamError(
          "Invalid creation event payload",
          502,
          "INVALID_RESPONSE",
          true,
        );
      }
      return { event: "response.created", data: parsed.data };
    }
    case "citations": {
      const parsed = AssistantStreamCitationsEventSchema.safeParse(payload);
      if (!parsed.success) {
        throw new AssistantStreamError(
          "Invalid citations event payload",
          502,
          "INVALID_RESPONSE",
          true,
        );
      }
      return { event: "citations", data: parsed.data };
    }
    case "response.output_text.delta": {
      const parsed = AssistantStreamDeltaEventSchema.safeParse(payload);
      if (!parsed.success) {
        throw new AssistantStreamError(
          "Invalid delta event payload",
          502,
          "INVALID_RESPONSE",
          true,
        );
      }
      return { event: "response.output_text.delta", data: parsed.data };
    }
    case "response.completed": {
      const parsed = AssistantStreamCompletedEventSchema.safeParse(payload);
      if (!parsed.success) {
        throw new AssistantStreamError(
          "Invalid completion event payload",
          502,
          "INVALID_RESPONSE",
          true,
        );
      }
      return { event: "response.completed", data: parsed.data };
    }
    case "response.failed": {
      const parsed = AssistantStreamFailedEventSchema.safeParse(payload);
      if (!parsed.success) {
        throw new AssistantStreamError(
          "Invalid failure event payload",
          502,
          "INVALID_RESPONSE",
          true,
        );
      }
      return { event: "response.failed", data: parsed.data };
    }
    case "response.cancelled": {
      const parsed = AssistantStreamCancelledEventSchema.safeParse(payload);
      if (!parsed.success) {
        throw new AssistantStreamError(
          "Invalid cancellation event payload",
          502,
          "INVALID_RESPONSE",
          true,
        );
      }
      return { event: "response.cancelled", data: parsed.data };
    }
    default:
      return null;
  }
}

export async function streamAssistantAnswer(
  options: StreamAssistantOptions,
): Promise<void> {
  const { question, history, signal, onEvent } = options;

  let response: Response;
  try {
    response = await fetch("/api/v1/assistant/stream", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Accept: "text/event-stream",
      },
      body: JSON.stringify({
        question,
        ...(history && history.length > 0 ? { history } : {}),
      }),
      cache: "no-store",
      ...(signal ? { signal } : {}),
    });
  } catch (error) {
    if (signal?.aborted) {
      return;
    }
    throw new AssistantStreamError(
      error instanceof Error ? error.message : "Network connection failed",
      0,
      "NETWORK_ERROR",
      true,
    );
  }

  if (!response.ok) {
    let code = "AI_UNAVAILABLE";
    let message = `Request failed (${response.status})`;
    try {
      const info = (await response.json()) as {
        error?: { code?: string; message?: string };
      };
      if (info?.error?.code) code = info.error.code;
      if (info?.error?.message) message = info.error.message;
    } catch {
      // keep fallback message
    }
    throw new AssistantStreamError(
      message,
      response.status,
      code,
      response.status >= 500 || response.status === 429,
    );
  }

  const contentType = response.headers.get("content-type")?.toLowerCase();
  if (!contentType?.includes("text/event-stream") || !response.body) {
    throw new AssistantStreamError(
      "Expected an SSE stream from the assistant API",
      502,
      "INVALID_RESPONSE",
      true,
    );
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder("utf-8");
  const onAbort = () => {
    void reader.cancel().catch(() => undefined);
  };
  if (signal?.aborted) {
    onAbort();
    reader.releaseLock();
    return;
  }
  signal?.addEventListener("abort", onAbort, { once: true });

  let buffer = "";
  let currentEvent = "message";
  let dataLines: string[] = [];
  let frameDataChars = 0;
  let sawTerminal = false;
  let streamDone = false;

  const assertBufferWithinLimit = (length: number) => {
    if (length > MAX_SSE_BUFFER_CHARS) {
      throw new AssistantStreamError(
        "SSE frame exceeded maximum buffer size",
        502,
        "INVALID_RESPONSE",
        true,
      );
    }
  };

  const flushFrame = () => {
    if (dataLines.length === 0) {
      currentEvent = "message";
      frameDataChars = 0;
      return;
    }
    const eventName = currentEvent;
    const rawData = dataLines.join("\n");
    currentEvent = "message";
    dataLines = [];
    frameDataChars = 0;
    const parsed = parseEventFrame(eventName, rawData);
    if (!parsed) return;
    if (
      parsed.event === "response.completed" ||
      parsed.event === "response.failed" ||
      parsed.event === "response.cancelled"
    ) {
      sawTerminal = true;
    }
    onEvent(parsed);
  };

  try {
    while (true) {
      let chunk: Awaited<ReturnType<typeof reader.read>>;
      try {
        chunk = await reader.read();
      } catch (error) {
        if (signal?.aborted) {
          return;
        }
        throw new AssistantStreamError(
          error instanceof Error
            ? error.message
            : "Stream connection interrupted",
          0,
          "NETWORK_ERROR",
          true,
        );
      }

      if (chunk.done) {
        streamDone = true;
        buffer += decoder.decode();
        assertBufferWithinLimit(buffer.length);
        break;
      }

      buffer += decoder.decode(chunk.value, { stream: true });
      assertBufferWithinLimit(buffer.length);
      while (true) {
        const newlineIdx = buffer.indexOf("\n");
        if (newlineIdx === -1) break;
        let line = buffer.slice(0, newlineIdx);
        buffer = buffer.slice(newlineIdx + 1);
        if (line.endsWith("\r")) {
          line = line.slice(0, -1);
        }
        if (line === "") {
          flushFrame();
          if (sawTerminal) return;
          continue;
        }
        if (line.startsWith(":")) continue;
        const colonIdx = line.indexOf(":");
        const field = colonIdx === -1 ? line : line.slice(0, colonIdx);
        let value = colonIdx === -1 ? "" : line.slice(colonIdx + 1);
        if (value.startsWith(" ")) value = value.slice(1);
        if (field === "event") {
          currentEvent = value || "message";
        } else if (field === "data") {
          frameDataChars += value.length;
          assertBufferWithinLimit(frameDataChars);
          dataLines.push(value);
        }
      }
    }

    if (buffer.length > 0) {
      let trailing = buffer;
      if (trailing.endsWith("\r")) trailing = trailing.slice(0, -1);
      if (trailing && !trailing.startsWith(":")) {
        const colonIdx = trailing.indexOf(":");
        const field = colonIdx === -1 ? trailing : trailing.slice(0, colonIdx);
        let value = colonIdx === -1 ? "" : trailing.slice(colonIdx + 1);
        if (value.startsWith(" ")) value = value.slice(1);
        if (field === "event") {
          currentEvent = value || "message";
        } else if (field === "data") {
          frameDataChars += value.length;
          assertBufferWithinLimit(frameDataChars);
          dataLines.push(value);
        }
      }
    }
    flushFrame();

    if (!sawTerminal && !signal?.aborted) {
      throw new AssistantStreamError(
        "Stream connection interrupted",
        0,
        "NETWORK_ERROR",
        true,
      );
    }
  } finally {
    signal?.removeEventListener("abort", onAbort);
    if (!streamDone) {
      void reader.cancel().catch(() => undefined);
    }
    reader.releaseLock();
  }
}
