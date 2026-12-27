import { expect, test } from "bun:test";
import { assertProductionConfig } from "./config";

test("production config rejects placeholders and weak secrets", () => {
  expect(() =>
    assertProductionConfig({
      NODE_ENV: "production",
      DATABASE_URL: "postgres://matrix-base:CHANGE_ME@db:5432/matrix-base",
      BETTER_AUTH_SECRET: "CHANGE_ME_TO_A_HIGH_ENTROPY_SECRET",
      BETTER_AUTH_URL: "https://api.example.com",
    }),
  ).toThrow(/Invalid production configuration/);

  expect(() =>
    assertProductionConfig({
      NODE_ENV: "production",
      DATABASE_URL: "postgres://matrix-base:secret@db:5432/matrix-base",
      BETTER_AUTH_SECRET: "short",
      BETTER_AUTH_URL: "https://api.example.com",
    }),
  ).toThrow(/BETTER_AUTH_SECRET/);

  expect(() =>
    assertProductionConfig({
      NODE_ENV: "production",
      DATABASE_URL: "postgres://matrix-base:secret@db:5432/matrix-base",
      BETTER_AUTH_SECRET: "a".repeat(40),
      BETTER_AUTH_URL: "https://api.example.com",
      MEILI_URL: "http://meilisearch:7700",
    }),
  ).toThrow(/MEILI_MASTER_KEY/);
});

test("production config requires a formal Matrix-Agent embedding provider", () => {
  const base = {
    NODE_ENV: "production",
    DATABASE_URL: "postgres://matrix-base:secret@db:5432/matrix-base",
    BETTER_AUTH_SECRET: "a".repeat(40),
    BETTER_AUTH_URL: "https://api.example.com",
    MATRIX_AGENT_URL: "https://gateway.example.com",
    MATRIX_AGENT_TOKEN: "strong-agent-token",
    AI_EMBEDDING_MODEL: "openai:text-embedding-3-small",
  };
  expect(() => assertProductionConfig(base)).toThrow(/EMBEDDING_PROVIDER/);
  expect(() =>
    assertProductionConfig({ ...base, EMBEDDING_PROVIDER: "local" }),
  ).toThrow(/EMBEDDING_PROVIDER=matrix-agent is required/);
  expect(() =>
    assertProductionConfig({ ...base, EMBEDDING_PROVIDER: "matrix-agent" }),
  ).not.toThrow();
  expect(() =>
    assertProductionConfig({
      ...base,
      EMBEDDING_PROVIDER: "matrix-agent",
      AI_EMBEDDING_MODEL: "REPLACE_PROVIDER:REPLACE_EMBEDDING_MODEL",
    }),
  ).toThrow(/AI_EMBEDDING_MODEL/);
  expect(() =>
    assertProductionConfig({
      ...base,
      EMBEDDING_PROVIDER: "matrix-agent",
      MATRIX_AGENT_URL: undefined,
    }),
  ).toThrow(/MATRIX_AGENT_URL/);
});

test("production config accepts explicit high-entropy production values", () => {
  expect(() =>
    assertProductionConfig({
      NODE_ENV: "production",
      DATABASE_URL: "postgres://matrix-base:secret@db:5432/matrix-base",
      BETTER_AUTH_SECRET: "a".repeat(40),
      BETTER_AUTH_URL: "https://api.example.com",
      MEILI_URL: "http://meilisearch:7700",
      MEILI_MASTER_KEY: "strong-meili-key",
      MATRIX_AGENT_URL: "https://gateway.example.com",
      MATRIX_AGENT_TOKEN: "strong-agent-token",
      EMBEDDING_PROVIDER: "matrix-agent",
      AI_EMBEDDING_MODEL: "openai:text-embedding-3-small",
    }),
  ).not.toThrow();
  expect(() =>
    assertProductionConfig({
      NODE_ENV: "development",
      DATABASE_URL:
        "postgres://matrix-base:matrix-base@localhost:5432/matrix-base",
    }),
  ).not.toThrow();
});
