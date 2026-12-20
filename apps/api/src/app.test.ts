import { expect, test } from "bun:test";
import { HealthResponse } from "@matrixbase/schemas";
import { createApp } from "./app";

test("GET /health returns a valid liveness response", async () => {
  const response = await app.request("/health");
  expect(response.status).toBe(200);
  expect(HealthResponse.safeParse(await response.json()).success).toBe(true);
});

test("GET /api/v1 exposes the API version", async () => {
  const response = await app.request("/api/v1");
  expect(response.status).toBe(200);
  expect(await response.json()).toEqual({
    service: "MatrixBase",
    version: "v1",
  });
});

test("unknown route returns a JSON 404", async () => {
  const response = await app.request("/missing");
  expect(response.status).toBe(404);
  expect(await response.json()).toMatchObject({ error: { code: "NOT_FOUND" } });
});

const app = createApp(async () => false);
test("readiness requires a successful database probe", async () => {
  expect((await app.request("/ready")).status).toBe(503);
  const healthy = createApp(async () => true);
  expect((await healthy.request("/ready")).status).toBe(200);
  const broken = createApp(async () => {
    throw new Error("private");
  });
  const response = await broken.request("/ready");
  expect(response.status).toBe(503);
  expect(await response.json()).toEqual({ status: "unavailable" });
});
