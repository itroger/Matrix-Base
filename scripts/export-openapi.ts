import { writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { buildOpenApiDocument } from "../packages/schemas/src/openapi";

const target = resolve(import.meta.dir, "../openapi.json");
const document = buildOpenApiDocument();
await writeFile(target, `${JSON.stringify(document, null, 2)}\n`, "utf8");
console.log(`Wrote OpenAPI 3.1 contract to ${target}`);
