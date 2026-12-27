import { defineConfig } from "orval";

export default defineConfig({
  "matrix-base": {
    input: { target: "./openapi.json" },
    output: {
      mode: "single",
      clean: true,
      target: "./apps/web/lib/generated/api.ts",
      schemas: "./apps/web/lib/generated/model",
      client: "fetch",
      override: {
        mutator: {
          path: "./apps/web/lib/api-mutator.ts",
          name: "apiClient",
        },
        fetch: {
          includeHttpResponseReturnType: false,
        },
      },
    },
  },
});
