import { HealthResponse } from "@matrixbase/schemas";
import { Hono } from "hono";

export function createApp(probe: () => Promise<boolean>) {
  const app = new Hono()
    .get("/ready", async (c) => {
      try {
        if (await probe()) return c.json({ status: "ready" } as const, 200);
      } catch {
        // Never expose driver details to clients.
      }
      return c.json({ status: "unavailable" } as const, 503);
    })
    .get("/health", (c) =>
      c.json(HealthResponse.parse({ status: "ok", service: "matrixbase-api" })),
    )
    .get("/api/v1", (c) => c.json({ service: "MatrixBase", version: "v1" }));

  app.notFound((c) =>
    c.json({ error: { code: "NOT_FOUND", message: "Route not found" } }, 404),
  );

  return app;
}
export type AppType = ReturnType<typeof createApp>;
