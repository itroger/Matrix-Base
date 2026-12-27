import { z } from "zod";

export const MatrixAgentHealthSchema = z.object({
  ok: z.boolean(),
  gatewayEnabled: z.boolean(),
  reason: z.string().optional(),
});

export const MatrixAgentUsageSchema = z.object({
  inputTokens: z.number().nonnegative(),
  outputTokens: z.number().nonnegative(),
  totalTokens: z.number().nonnegative(),
  cacheReadTokens: z.number().nonnegative().optional(),
  cacheWriteTokens: z.number().nonnegative().optional(),
});

export const MatrixAgentResponseSchema = z.object({
  id: z.string().min(1),
  requestId: z.string().min(1).optional(),
  provider: z.string().min(1),
  model: z.string().min(1),
  text: z.string(),
  stopReason: z.string().min(1),
  usage: MatrixAgentUsageSchema,
});

export const MatrixAgentEmbeddingSchema = z.object({
  requestId: z.string().min(1).optional(),
  provider: z.string().min(1),
  model: z.string().min(1),
  dimensions: z.number().int().positive(),
  normalized: z.boolean(),
  data: z.array(z.array(z.number())),
  usage: MatrixAgentUsageSchema.optional(),
});

export const MatrixAgentChatCapabilitiesSchema = z.object({
  streaming: z.boolean(),
  systemPrompt: z.boolean(),
  reasoning: z.boolean(),
  inputModalities: z.array(z.string()),
  maxContextTokens: z.number().int().nonnegative(),
  maxOutputTokens: z.number().int().nonnegative(),
  local: z.boolean(),
});

export const MatrixAgentEmbeddingCapabilitiesSchema = z.object({
  streaming: z.literal(false),
  maxBatchSize: z.number().int().positive(),
  maxInputLength: z.number().int().positive(),
  maxDimensions: z.number().int().positive(),
  supportsDimensions: z.boolean(),
  local: z.boolean(),
});

const MatrixAgentBaseModelSchema = z.object({
  provider: z.string().min(1),
  id: z.string().min(1),
  contextWindow: z.number().int().nonnegative().optional(),
  maxTokens: z.number().int().nonnegative().optional(),
  input: z.array(z.string()).optional(),
  reasoning: z.boolean().optional(),
});

export const MatrixAgentModelSchema = z.discriminatedUnion("type", [
  MatrixAgentBaseModelSchema.extend({
    type: z.literal("chat"),
    capabilities: MatrixAgentChatCapabilitiesSchema.optional(),
  }),
  MatrixAgentBaseModelSchema.extend({
    type: z.literal("embedding"),
    capabilities: MatrixAgentEmbeddingCapabilitiesSchema.optional(),
  }),
]);

export const MatrixAgentModelsSchema = z.object({
  requestId: z.string().min(1).optional(),
  models: z.array(MatrixAgentModelSchema),
  warning: z.string().optional(),
});

export const MatrixAgentErrorSchema = z.object({
  error: z.object({
    code: z.string().min(1),
    message: z.string(),
    requestId: z.string().min(1).optional(),
  }),
});

export type MatrixAgentHealth = z.infer<typeof MatrixAgentHealthSchema>;
export type MatrixAgentUsage = z.infer<typeof MatrixAgentUsageSchema>;
export type MatrixAgentResponse = z.infer<typeof MatrixAgentResponseSchema>;
export type MatrixAgentEmbedding = z.infer<typeof MatrixAgentEmbeddingSchema>;
export type MatrixAgentChatCapabilities = z.infer<
  typeof MatrixAgentChatCapabilitiesSchema
>;
export type MatrixAgentEmbeddingCapabilities = z.infer<
  typeof MatrixAgentEmbeddingCapabilitiesSchema
>;
export type MatrixAgentModel = z.infer<typeof MatrixAgentModelSchema>;
export type MatrixAgentModels = z.infer<typeof MatrixAgentModelsSchema>;

export const MatrixAgentStreamCreatedSchema = z.object({
  id: z.string().min(1),
  requestId: z.string().min(1).optional(),
  provider: z.string().min(1),
  model: z.string().min(1),
});

export const MatrixAgentStreamDeltaSchema = z.object({
  id: z.string().min(1),
  delta: z.string(),
});

export const MatrixAgentStreamErrorSchema = z.object({
  id: z.string().min(1).optional(),
  requestId: z.string().min(1).optional(),
  code: z.string().min(1),
  message: z.string(),
  retryable: z.boolean().optional(),
});

export const MatrixAgentStreamCancelledSchema = z.object({
  id: z.string().min(1).optional(),
  requestId: z.string().min(1).optional(),
  code: z.string().min(1).optional(),
  message: z.string().optional(),
  reason: z.string().optional(),
});

export type MatrixAgentStreamEvent =
  | {
      event: "response.created";
      data: {
        id: string;
        requestId: string;
        provider: string;
        model: string;
      };
    }
  | {
      event: "response.output_text.delta";
      data: {
        id: string;
        delta: string;
        receivedAtMs: number;
      };
    }
  | {
      event: "response.completed";
      data: MatrixAgentResponse;
    }
  | {
      event: "response.failed";
      data: {
        id: string;
        requestId: string;
        code: string;
        message: string;
        retryable: boolean;
      };
    }
  | {
      event: "response.cancelled";
      data: {
        id: string;
        requestId: string;
        code: string;
        message: string;
      };
    };
