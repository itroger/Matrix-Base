import { expect, test } from "bun:test";
import { buildOpenApiDocument, routes } from "./openapi";

test("OpenAPI paths and operations are generated from the shared route table", () => {
  const document = buildOpenApiDocument();
  const expected = new Set<string>();
  for (const route of Object.values(routes)) {
    const path = route.path.replace(/:(\w+)/g, "{$1}");
    expected.add(`${route.method.toLowerCase()} ${path}`);
    const operation = (
      document.paths as Record<
        string,
        Record<
          string,
          { summary?: string; responses?: Record<string, unknown> }
        >
      >
    )[path]?.[route.method.toLowerCase()];
    expect(operation?.summary).toBe(route.summary);
    const status = "status" in route ? (route.status ?? 200) : 200;
    expect(operation?.responses?.[status]).toBeDefined();
    if ("body" in route && route.body) {
      expect(
        (
          operation as {
            requestBody?: {
              content?: Record<string, { schema?: { $ref?: string } }>;
            };
          }
        ).requestBody?.content?.["application/json"]?.schema?.$ref,
      ).toBe(`#/components/schemas/${route.body}`);
    }
  }

  const actual = new Set<string>();
  for (const [path, methods] of Object.entries(
    document.paths as Record<string, Record<string, unknown>>,
  )) {
    for (const method of Object.keys(methods)) {
      actual.add(`${method} ${path}`);
    }
  }
  expect(actual).toEqual(expected);
});
