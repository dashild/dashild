#!/usr/bin/env node
/**
 * OpenNext / Cloudflare Workers integration smoke test.
 *
 * It scaffolds a real PostgreSQL + Better Auth app with the
 * `cloudflare-opennext` deployment target, builds the OpenNext worker, serves
 * it locally in workerd (`opennextjs-cloudflare preview`), signs in through
 * Better Auth, creates a record with a Server Action, and verifies the row in
 * PostgreSQL and in the panel list.
 *
 * Requirements:
 *   - `pnpm build && pnpm pack:all` before running this script.
 *   - A reachable PostgreSQL URL in DATABASE_URL or --url.
 *   - Playwright (`pnpm add -D playwright`) and its Chromium browser, or
 *     CHROME_PATH pointing at a Chromium executable.
 *
 * Usage:
 *   node scripts/smoke-opennext.mjs --url postgresql://user:pw@host:5432/db
 *   node scripts/smoke-opennext.mjs --url "$DATABASE_URL" --port 8788 --keep
 */
import { spawn, spawnSync } from "node:child_process";
import {
  existsSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { delimiter, dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");

function parseArgs(argv) {
  const parsed = {};
  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    if (!arg.startsWith("--")) continue;
    const [key, inline] = arg.slice(2).split("=", 2);
    parsed[key] = inline ?? argv[index + 1];
    if (inline === undefined) index += 1;
  }
  return parsed;
}

const args = parseArgs(process.argv.slice(2));
const databaseUrl = args.url ?? process.env.DATABASE_URL;
const port = Number(args.port ?? 8788);
const keep = Boolean(args.keep);
const playwrightImport = args.playwright ?? "playwright";

if (!databaseUrl) {
  console.error(
    "Missing PostgreSQL URL. Pass --url postgresql://... or set DATABASE_URL.",
  );
  process.exit(1);
}
if (!/^postgres(?:ql)?:\/\//.test(databaseUrl)) {
  console.error("The OpenNext smoke test requires a PostgreSQL URL.");
  process.exit(1);
}

function run(command, commandArgs, cwd, env = {}, stdio = "inherit") {
  console.log(`\n$ ${[command, ...commandArgs].join(" ")}`);
  const result = spawnSync(command, commandArgs, {
    cwd,
    env: { ...process.env, CI: "1", ...env },
    stdio,
  });
  if (result.error) throw result.error;
  if (result.status !== 0) {
    throw new Error(
      `${command} ${commandArgs.join(" ")} exited with code ${result.status}`,
    );
  }
  return result;
}

async function waitForServer(url, timeoutMs = 120_000) {
  const started = Date.now();
  let lastError;
  while (Date.now() - started < timeoutMs) {
    try {
      const response = await fetch(url, { redirect: "manual" });
      if (response.status < 500) return;
      lastError = new Error(`HTTP ${response.status}`);
    } catch (error) {
      lastError = error;
    }
    await new Promise((resolveWait) => setTimeout(resolveWait, 1000));
  }
  throw new Error(
    `Preview did not become ready at ${url}: ${
      lastError instanceof Error ? lastError.message : String(lastError)
    }`,
  );
}

const workdir = mkdtempSync(join(tmpdir(), "dashild-opennext-"));
const project = join(workdir, "app");
let preview;
let previewLog = "";
let browser;

async function stopPreview() {
  if (!preview) return;
  const child = preview;
  preview = undefined;
  const exited = new Promise((resolveExit) => {
    if (child.exitCode !== null || child.signalCode !== null) {
      resolveExit();
      return;
    }
    child.once("exit", resolveExit);
  });
  try {
    if (process.platform === "win32") {
      child.kill("SIGTERM");
    } else {
      process.kill(-child.pid, "SIGTERM");
    }
  } catch {
    child.kill("SIGTERM");
  }
  await Promise.race([
    exited,
    new Promise((resolveWait) => setTimeout(resolveWait, 5000)),
  ]);
  try {
    if (process.platform === "win32") {
      child.kill("SIGKILL");
    } else {
      process.kill(-child.pid, "SIGKILL");
    }
  } catch {
    // Already exited.
  }
}

function removeWorkdir(path) {
  rmSync(path, {
    recursive: true,
    force: true,
    maxRetries: 10,
    retryDelay: 300,
  });
}

try {
  const artifacts = join(root, "artifacts");
  if (!existsSync(artifacts)) {
    throw new Error("Run `pnpm build && pnpm pack:all` before this smoke test.");
  }

  const baseEnv = {
    PATH: `${dirname(process.execPath)}${delimiter}${process.env.PATH ?? ""}`,
    NEXT_TELEMETRY_DISABLED: "1",
    DASHILD_PACKAGES_FROM: artifacts,
    DATABASE_URL: databaseUrl,
    DIRECT_URL: databaseUrl,
  };

  run(
    process.execPath,
    [
      join(root, "packages/create-dashild/dist/index.js"),
      "app",
      "--template",
      "demo",
      "--auth",
      "better-auth",
      "--database",
      "postgresql",
      "--database-url",
      databaseUrl,
      "--deployment",
      "cloudflare-opennext",
      "--pm",
      "pnpm",
      "--no-git",
      "--yes",
    ],
    workdir,
    baseEnv,
  );

  const schema = readFileSync(join(project, "prisma/schema.prisma"), "utf8");
  if (
    !schema.includes('provider = "prisma-client-js"') ||
    !schema.includes('provider = "dashild-prisma-generator"')
  ) {
    throw new Error(
      "The OpenNext scaffold must use prisma-client-js and the Dashild generator in one schema.",
    );
  }

  const baseUrl = `http://127.0.0.1:${port}`;
  const envPath = join(project, ".env");
  const envSource = readFileSync(envPath, "utf8").replace(
    /^BETTER_AUTH_URL=.*$/m,
    `BETTER_AUTH_URL=${JSON.stringify(baseUrl)}`,
  );
  const devVars = join(project, ".dev.vars");
  const devVarsSource = readFileSync(devVars, "utf8").replace(
    /^BETTER_AUTH_URL=.*$/m,
    `BETTER_AUTH_URL=${JSON.stringify(baseUrl)}`,
  );
  writeFileSync(envPath, envSource, "utf8");
  writeFileSync(devVars, devVarsSource, "utf8");

  run(
    process.execPath,
    ["scripts/opennext.mjs", "build"],
    project,
    { ...baseEnv, NEXT_TELEMETRY_DISABLED: "1" },
  );

  const artifactEnv = join(
    project,
    ".open-next/server-functions/default/.env",
  );
  if (existsSync(artifactEnv)) {
    throw new Error(
      "Runtime .env was copied into the OpenNext build artifact; keep deployment secrets out of the build.",
    );
  }

  preview = spawn(
    process.execPath,
    [
      "scripts/opennext.mjs",
      "preview",
      "--port",
      String(port),
      "--ip",
      "127.0.0.1",
    ],
    {
      cwd: project,
      env: {
        ...process.env,
        CI: "1",
        ...baseEnv,
        BETTER_AUTH_URL: baseUrl,
        NEXTJS_ENV: "development",
        WRANGLER_HIDE_BANNER: "true",
      },
      stdio: ["ignore", "pipe", "pipe"],
      detached: process.platform !== "win32",
    },
  );
  preview.stdout?.on("data", (chunk) => {
    previewLog += chunk.toString();
  });
  preview.stderr?.on("data", (chunk) => {
    previewLog += chunk.toString();
  });

  await waitForServer(`${baseUrl}/login`);

  let chromium;
  try {
    ({ chromium } = await import(playwrightImport));
  } catch {
    throw new Error(
      "Playwright is required for the workerd browser smoke test. Run `pnpm add -D playwright` and `pnpm exec playwright install chromium`, or pass --playwright <module>.",
    );
  }

  const executablePath = args.chrome ?? process.env.CHROME_PATH;
  browser = await chromium.launch(
    executablePath
      ? { executablePath, headless: true }
      : { headless: true },
  );
  const page = await browser.newPage();

  // 1. Sign in through Better Auth.
  await page.goto(`${baseUrl}/login`, { waitUntil: "networkidle" });
  await page.fill("#email", "ana@acme.test");
  await page.fill("#password", "dashild123");
  await page.click('button[type="submit"]');
  await page.waitForURL(/\/admin(?:\/|$)/, { timeout: 60_000 });

  // 2. Enter the native panel through navigation.
  await page.goto(`${baseUrl}/admin/labels`, { waitUntil: "networkidle" });
  await page.getByRole("heading", { name: "Labels" }).waitFor();

  // 3. Create a record with the real resource form / Server Action.
  const marker = `opennext-smoke-${Date.now()}`;
  await page.goto(`${baseUrl}/admin/labels/create`, {
    waitUntil: "networkidle",
  });
  await page.fill("#name", marker);
  await page.click('button[type="submit"]');
  await page.waitForURL(/\/admin\/labels\?flash=saved/, { timeout: 60_000 });
  await page.getByText(marker).waitFor({ timeout: 60_000 });

  // 4. Read it back from PostgreSQL directly.
  const check = join(project, "opennext-pg-check.mjs");
  writeFileSync(
    check,
    `import pg from "pg";
const client = new pg.Client({ connectionString: process.env.DATABASE_URL });
await client.connect();
const result = await client.query('select name from "Label" where name = $1', [process.env.SMOKE_MARKER]);
await client.end();
if (result.rowCount !== 1) {
  console.error("Expected one Label row, found", result.rowCount);
  process.exit(1);
}
console.log("postgres: read back", result.rows[0].name);
`,
    "utf8",
  );
  run(process.execPath, [check], project, {
    ...baseEnv,
    SMOKE_MARKER: marker,
  });
  rmSync(check, { force: true });

  console.log(
    `\nOpenNext workerd smoke passed in ${project} (${baseUrl}).`,
  );
  if (!keep) {
    await browser.close();
    browser = undefined;
    await stopPreview();
    removeWorkdir(workdir);
  }
} catch (error) {
  console.error(
    `\nOpenNext smoke failed: ${
      error instanceof Error ? error.message : String(error)
    }`,
  );
  if (preview) {
    console.error(`\nPreview output (tail):\n${previewLog.slice(-4000)}`);
  }
  console.error(`Generated app kept at ${project}`);
  process.exitCode = 1;
} finally {
  if (browser) await browser.close().catch(() => {});
  await stopPreview();
}
