import { z } from "zod";

export const HealthResponse = z.object({
  status: z.literal("ok"),
  service: z.literal("matrix-base-api"),
});

export const ApiVersion = z.literal("v1");

export type HealthResponse = z.infer<typeof HealthResponse>;
export * from "./api";
export * from "./domain";
export * from "./openapi";
export * from "./sse";
