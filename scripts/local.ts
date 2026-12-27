/** Local development lifecycle for macOS and Linux. */
import { type ChildProcess, spawn } from "node:child_process";
import {
  closeSync,
  existsSync,
  mkdirSync,
  openSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { createServer } from "node:net";
import { join, resolve } from "node:path";

const ROOT = resolve(import.meta.dir, "..");
const STATE = join(ROOT, ".matrix-base");

function parsePort(value: string | undefined, fallback: number): number {
  const trimmed = value?.trim();
  return trimmed && /^\d+$/.test(trimmed) ? Number(trimmed) : fallback;
}

function readDotEnv(): Record<string, string> {
  const path = join(ROOT, ".env");
  if (!existsSync(path)) return {};
  const values: Record<string, string> = {};
  for (const line of readFileSync(path, "utf8").split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const index = trimmed.indexOf("=");
    if (index <= 0) continue;
    const key = trimmed.slice(0, index).trim();
    let value = trimmed.slice(index + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    values[key] = value;
  }
  return values;
}

const DOTENV = readDotEnv();
const CONFIG_ENV = { ...DOTENV, ...process.env };

const SERVICES = {
  api: parsePort(CONFIG_ENV.API_PORT, 3080),
  web: parsePort(CONFIG_ENV.WEB_PORT, 3000),
} as const;

type ServiceName = keyof typeof SERVICES;

function isLocalServiceUrl(value: string | undefined): boolean {
  const trimmed = value?.trim();
  if (!trimmed) return false;
  try {
    const hostname = new URL(trimmed).hostname.toLowerCase();
    return (
      hostname === "localhost" ||
      hostname === "127.0.0.1" ||
      hostname === "::1" ||
      hostname === "[::1]"
    );
  } catch {
    return false;
  }
}

process.env.API_BASE_URL ??= `http://127.0.0.1:${SERVICES.api}`;
process.env.NO_PROXY = process.env.NO_PROXY
  ? `${process.env.NO_PROXY},127.0.0.1`
  : "127.0.0.1";

function run(...cmd: string[]): void {
  const result = Bun.spawnSync(cmd, {
    cwd: ROOT,
    stdin: "inherit",
    stdout: "inherit",
    stderr: "inherit",
  });
  if (result.exitCode !== 0) {
    throw new Error(`Command failed (${result.exitCode}): ${cmd.join(" ")}`);
  }
}

function owner(name: ServiceName): number | null {
  const path = join(STATE, name);
  if (!existsSync(path)) {
    return null;
  }
  const pid = Number.parseInt(readFileSync(path, "utf8").trim(), 10);
  if (!Number.isInteger(pid) || pid <= 1) {
    throw new Error(`Invalid PID in ${path}`);
  }
  // Verify both the process group and the checkout-specific marker before signaling.
  const result = Bun.spawnSync(
    ["ps", "-ww", "-p", String(pid), "-o", "pgid=,command="],
    { stdout: "pipe", stderr: "ignore" },
  );
  const output = result.stdout.toString().trim();
  if (!output) {
    return null;
  }
  const match = output.match(/^(\d+)\s+([\s\S]+)$/);
  if (!match) {
    return null;
  }
  const [, group, command] = match;
  if (group !== String(pid) || !command?.endsWith(` ${path}`)) {
    throw new Error(
      `Unrecognized PID ${pid}. Inspect ${path} before retrying.`,
    );
  }
  return pid;
}

async function stopApp(name: ServiceName): Promise<void> {
  const pid = owner(name);
  if (pid) {
    try {
      process.kill(-pid, "SIGTERM");
      for (let i = 0; i < 100; i++) {
        await Bun.sleep(100);
        process.kill(-pid, 0);
      }
      throw new Error(`${name} did not exit. Check ${STATE}/${name}.log`);
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== "ESRCH") {
        throw error;
      }
    }
  }
  rmSync(join(STATE, name), { force: true });
}

function launch(name: ServiceName): ChildProcess {
  const path = join(STATE, name);
  let command = "bun run dev";
  if (name === "web") {
    command += ` --hostname 127.0.0.1 --port ${SERVICES[name]}`;
  }
  const logFd = openSync(`${path}.log`, "w");
  try {
    // Keep a stable group leader while Bun and Next restart their workers.
    const child = spawn("sh", ["-c", `${command}; exit $?`, path], {
      cwd: join(ROOT, "apps", name),
      detached: true,
      stdio: ["ignore", logFd, logFd],
    });
    if (!child.pid) {
      throw new Error(`Failed to spawn ${name}`);
    }
    writeFileSync(path, String(child.pid));
    child.unref();
    return child;
  } finally {
    closeSync(logFd);
  }
}

function assertPortAvailable(port: number): Promise<void> {
  return new Promise((resolvePromise, reject) => {
    const server = createServer();
    server.unref();
    server.once("error", reject);
    server.listen(port, "127.0.0.1", () => {
      server.close((error) => {
        if (error) {
          reject(error);
        } else {
          resolvePromise();
        }
      });
    });
  });
}

function openBrowser(url: string): void {
  const opener = process.platform === "darwin" ? "open" : "xdg-open";
  const child = spawn(opener, [url], {
    detached: true,
    stdio: "ignore",
  });
  child.unref();
}

async function start(): Promise<void> {
  if (!existsSync(join(ROOT, ".env"))) {
    throw new Error("Create .env from .env.example first.");
  }
  const serviceNames = Object.keys(SERVICES) as ServiceName[];
  const missing = serviceNames.filter((name) => !owner(name));
  for (const name of missing) {
    await assertPortAvailable(SERVICES[name]);
  }
  const dockerCheck = Bun.spawnSync(["docker", "info"], {
    stdout: "ignore",
    stderr: "ignore",
  });
  if (dockerCheck.exitCode !== 0) {
    run("orb", "start");
  }
  run("bun", "run", "db:up");
  if (isLocalServiceUrl(CONFIG_ENV.VALKEY_URL)) run("bun", "run", "cache:up");
  else if (CONFIG_ENV.VALKEY_URL?.trim())
    console.log("Valkey URL is not local; skipping local cache container");
  if (isLocalServiceUrl(CONFIG_ENV.MEILI_URL)) run("bun", "run", "search:up");
  else if (CONFIG_ENV.MEILI_URL?.trim())
    console.log(
      "Meilisearch URL is not local; skipping local search container",
    );
  run("bun", "run", "db:check");

  const children: Partial<Record<ServiceName, ChildProcess>> = {};
  try {
    for (const name of missing) {
      children[name] = launch(name);
    }
    for (const name of serviceNames) {
      const port = SERVICES[name];
      const url = `http://127.0.0.1:${port}/${name === "api" ? "ready" : ""}`;
      const deadline = Date.now() + 90_000;
      let ready = false;
      while (Date.now() < deadline) {
        const child = children[name];
        if (child && child.exitCode !== null) {
          break;
        }
        try {
          const response = await fetch(url, {
            signal: AbortSignal.timeout(10_000),
          });
          if (response.status === 200 && owner(name)) {
            console.log(`${name} ready: ${url}`);
            ready = true;
            break;
          }
        } catch {
          // Service is still starting up.
        }
        await Bun.sleep(500);
      }
      const child = children[name];
      if (child && child.exitCode !== null) {
        throw new Error(`${name} exited. See ${STATE}/${name}.log`);
      }
      if (!ready) {
        throw new Error(`Timeout waiting for ${url}. See ${STATE}/${name}.log`);
      }
    }
  } catch (error) {
    for (const name of Object.keys(children) as ServiceName[]) {
      const child = children[name];
      if (child && child.exitCode === null) {
        await stopApp(name);
      }
    }
    throw error;
  }

  openBrowser(`http://127.0.0.1:${SERVICES.web}/`);
}

function acquireLock(): () => void {
  const lockPath = join(STATE, "lock");
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const fd = openSync(lockPath, "wx");
      writeFileSync(fd, String(process.pid));
      closeSync(fd);
      return () => rmSync(lockPath, { force: true });
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== "EEXIST") {
        throw error;
      }
      const existingPid = Number.parseInt(
        readFileSync(lockPath, "utf8").trim(),
        10,
      );
      if (Number.isInteger(existingPid) && existingPid > 1) {
        try {
          process.kill(existingPid, 0);
          throw new Error(
            `Another Matrix-Base command is running (PID ${existingPid}).`,
          );
        } catch (killError) {
          if ((killError as NodeJS.ErrnoException).code !== "ESRCH") {
            throw killError;
          }
        }
      }
      rmSync(lockPath, { force: true });
    }
  }
  throw new Error(`Could not acquire lock ${lockPath}`);
}

async function main(): Promise<void> {
  mkdirSync(STATE, { recursive: true, mode: 0o700 });
  const releaseLock = acquireLock();
  try {
    const args = process.argv.slice(2);
    if (args.length === 1 && args[0] === "start") {
      await start();
    } else if (args.length === 1 && args[0] === "stop") {
      const serviceNames = (Object.keys(SERVICES) as ServiceName[]).reverse();
      for (const service of serviceNames) {
        await stopApp(service);
      }
      run("bun", "run", "db:down");
      console.log("Matrix-Base stopped. Data volumes preserved.");
    } else {
      console.error("Expected start or stop");
      process.exit(1);
    }
  } finally {
    releaseLock();
  }
}

main().catch((error: unknown) => {
  const message = error instanceof Error ? error.message : String(error);
  console.error(`Matrix-Base: ${message}`);
  process.exit(1);
});
