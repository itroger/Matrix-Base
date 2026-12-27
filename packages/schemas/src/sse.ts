export type SseParserErrorCode = "BUFFER_LIMIT";

export class SseParserError extends Error {
  readonly code: SseParserErrorCode;

  constructor(code: SseParserErrorCode, message: string) {
    super(message);
    this.name = "SseParserError";
    this.code = code;
  }
}

export interface SseFrame {
  event: string;
  data: string;
  id?: string;
}

export interface SseParserOptions {
  maxBufferChars?: number;
}

const DEFAULT_MAX_BUFFER_CHARS = 2 * 1024 * 1024;

/**
 * Incremental Server-Sent Events parser shared by the web client and API
 * gateway client. Handles CRLF/CR/LF line endings, multi-line data fields,
 * comments, empty events and bounded buffering.
 */
export class SseParser {
  private readonly maxBufferChars: number;
  private buffer = "";
  private currentEvent = "message";
  private currentId: string | undefined;
  private dataLines: string[] = [];
  private frameDataChars = 0;

  constructor(options: SseParserOptions = {}) {
    this.maxBufferChars = options.maxBufferChars ?? DEFAULT_MAX_BUFFER_CHARS;
  }

  private assertWithinLimit(length: number): void {
    if (length > this.maxBufferChars) {
      throw new SseParserError(
        "BUFFER_LIMIT",
        "SSE frame exceeded maximum buffer size",
      );
    }
  }

  private flushFrame(): SseFrame | null {
    if (this.dataLines.length === 0) {
      this.currentEvent = "message";
      this.frameDataChars = 0;
      return null;
    }
    const frame: SseFrame = {
      event: this.currentEvent,
      data: this.dataLines.join("\n"),
      ...(this.currentId !== undefined ? { id: this.currentId } : {}),
    };
    this.currentEvent = "message";
    this.dataLines = [];
    this.frameDataChars = 0;
    return frame;
  }

  private processLine(line: string, frames: SseFrame[]): void {
    if (line === "") {
      const frame = this.flushFrame();
      if (frame) frames.push(frame);
      return;
    }
    if (line.startsWith(":")) return;
    const colonIdx = line.indexOf(":");
    const field = colonIdx === -1 ? line : line.slice(0, colonIdx);
    let value = colonIdx === -1 ? "" : line.slice(colonIdx + 1);
    if (value.startsWith(" ")) value = value.slice(1);
    if (field === "event") {
      this.currentEvent = value || "message";
    } else if (field === "data") {
      this.frameDataChars += value.length;
      this.assertWithinLimit(this.frameDataChars);
      this.dataLines.push(value);
    } else if (field === "id" && !value.includes("\0")) {
      this.currentId = value;
    }
  }

  private drain(final: boolean): SseFrame[] {
    const frames: SseFrame[] = [];
    while (true) {
      let delimiterIndex = -1;
      let delimiterLength = 0;
      for (let index = 0; index < this.buffer.length; index += 1) {
        const char = this.buffer[index];
        if (char === "\n") {
          delimiterIndex = index;
          delimiterLength = 1;
          break;
        }
        if (char === "\r") {
          if (index === this.buffer.length - 1 && !final) {
            delimiterIndex = -1;
            delimiterLength = 0;
            break;
          }
          delimiterIndex = index;
          delimiterLength = this.buffer[index + 1] === "\n" ? 2 : 1;
          break;
        }
      }
      if (delimiterIndex === -1) {
        if (final && this.buffer.length > 0) {
          const line = this.buffer;
          this.buffer = "";
          this.processLine(line, frames);
        }
        break;
      }
      const line = this.buffer.slice(0, delimiterIndex);
      this.buffer = this.buffer.slice(delimiterIndex + delimiterLength);
      this.processLine(line, frames);
      this.assertWithinLimit(this.buffer.length);
    }
    return frames;
  }

  push(chunk: string): SseFrame[] {
    this.buffer += chunk;
    this.assertWithinLimit(this.buffer.length);
    return this.drain(false);
  }

  finish(): SseFrame[] {
    const frames = this.drain(true);
    const trailing = this.flushFrame();
    if (trailing) frames.push(trailing);
    return frames;
  }
}

/**
 * UTF-8 incremental decoder combined with SseParser so multi-byte characters
 * split across network chunks are decoded correctly.
 */
export class SseStreamDecoder {
  private readonly textDecoder = new TextDecoder("utf-8");
  private readonly parser: SseParser;

  constructor(options: SseParserOptions = {}) {
    this.parser = new SseParser(options);
  }

  push(chunk: Uint8Array): SseFrame[] {
    return this.parser.push(this.textDecoder.decode(chunk, { stream: true }));
  }

  finish(): SseFrame[] {
    return [
      ...this.parser.push(this.textDecoder.decode()),
      ...this.parser.finish(),
    ];
  }
}
