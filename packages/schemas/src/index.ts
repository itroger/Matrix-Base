import { z } from "zod";

export const HealthResponse = z.object({
  status: z.literal("ok"),
  service: z.literal("matrixbase-api"),
});

export const ApiVersion = z.literal("v1");

export type HealthResponse = z.infer<typeof HealthResponse>;
export * from "./domain";
