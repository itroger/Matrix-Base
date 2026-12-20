import { HealthResponse } from "@matrixbase/schemas";
import { Hono } from "hono";

export const app = new Hono()
  .get("/health", (c) =>
    c.json(HealthResponse.parse({ status: "ok", service: "matrixbase-api" })),
  )
  .get("/api/v1", (c) => c.json({ service: "MatrixBase", version: "v1" }));

app.notFound((c) =>
  c.json({ error: { code: "NOT_FOUND", message: "Route not found" } }, 404),
);

export type AppType = typeof app;
