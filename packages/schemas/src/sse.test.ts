import { expect, test } from "bun:test";
import { SseParser, SseParserError, SseStreamDecoder } from "./sse";

test("parses CRLF, CR, multi-line data, comments and empty events", () => {
  const parser = new SseParser();
  const frames = [
    ...parser.push(": comment\r\n"),
    ...parser.push("event: delta\r\ndata: line1\r\ndata: line2\r\n\r\n"),
    ...parser.push("data: bare\r\r"),
    ...parser.push("event:\ndata: default\n"),
    ...parser.finish(),
  ];
  expect(frames).toEqual([
    { event: "delta", data: "line1\nline2" },
    { event: "message", data: "bare" },
    { event: "message", data: "default" },
  ]);
});

test("decodes multi-byte UTF-8 characters split across chunks", () => {
  const bytes = new TextEncoder().encode(
    'event: delta\ndata: {"text":"中文模型🚀"}\n\n',
  );
  const decoder = new SseStreamDecoder();
  const frames = [];
  for (const byte of bytes) {
    frames.push(...decoder.push(Uint8Array.of(byte)));
  }
  frames.push(...decoder.finish());
  expect(frames).toEqual([{ event: "delta", data: '{"text":"中文模型🚀"}' }]);
});

test("handles CRLF split across chunk boundaries without phantom events", () => {
  const decoder = new SseStreamDecoder();
  const first = decoder.push(
    new TextEncoder().encode("event: a\r\ndata: one\r"),
  );
  const second = decoder.push(new TextEncoder().encode("\n\r\ndata: two\n\n"));
  const final = decoder.finish();
  expect(first).toEqual([]);
  expect(second).toEqual([
    { event: "a", data: "one" },
    { event: "message", data: "two" },
  ]);
  expect(final).toEqual([]);
});

test("enforces a bounded frame buffer", () => {
  const parser = new SseParser({ maxBufferChars: 16 });
  expect(() => parser.push(`data: ${"x".repeat(32)}\n`)).toThrow(
    SseParserError,
  );
});

test("flushes a trailing frame without a terminating blank line", () => {
  const parser = new SseParser();
  expect(parser.push("event: done\ndata: tail")).toEqual([]);
  expect(parser.finish()).toEqual([{ event: "done", data: "tail" }]);
});
