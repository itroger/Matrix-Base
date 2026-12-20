import { expect, test } from "bun:test";
import { HealthResponse } from "./index";

test("health responses conform to the shared contract", () => {
  expect(
    HealthResponse.safeParse({ status: "ok", service: "matrixbase-api" })
      .success,
  ).toBe(true);
  expect(
    HealthResponse.safeParse({ status: "unknown", service: "matrixbase-api" })
      .success,
  ).toBe(false);
});
