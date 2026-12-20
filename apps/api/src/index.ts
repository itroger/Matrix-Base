import { app } from "./app";

const port = Number(Bun.env.API_PORT ?? 4000);
if (!Number.isInteger(port) || port < 1 || port > 65535) {
  throw new Error("API_PORT must be a valid TCP port");
}

Bun.serve({ port, hostname: "127.0.0.1", fetch: app.fetch });
console.log(`MatrixBase API listening at http://localhost:${port}`);
