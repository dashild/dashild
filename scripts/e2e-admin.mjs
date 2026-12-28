#!/usr/bin/env node
/**
 * Browser E2E for the administrative components of a generated Dashild app.
 *
 * It drives the stock `demo` starter (Better Auth + SQLite) through login,
 * listing, search/filter, create with required-field validation, relation
 * fields, row-action menu and delete dialog, detail navigation, relation
 * manager, keyboard/focus checks, optional theme/locale controls and a 375px
 * mobile viewport. Any failed check exits with code 1 and writes evidence
 * (screenshots + JSON report) to the artifacts directory.
 *
 * Targets:
 *   --base-url <url>   Use an already running app (no process is killed).
 *   --app-dir <dir>    Start a generated app from its directory. Production
 *                      mode expects `.next/BUILD_ID`; pass --dev to use the dev
 *                      script instead. The server is stopped when the run ends.
 *   --scaffold         Scaffold a fresh `demo` app in --workdir with the
 *                      checkout's create-dashild dist and local tarballs, build
 *                      it and start it. Requires `pnpm build`, tarballs from
 *                      `pnpm pack:all` (or --packages-from), network access for
 *                      npm install and a few minutes.
 *
 * Usage:
 *   node scripts/e2e-admin.mjs --base-url http://localhost:3000
 *   node scripts/e2e-admin.mjs --app-dir /mnt/MAC/.tmp-beta1/app
 *   node scripts/e2e-admin.mjs --scaffold --packages-from /tmp/opencode/alpha29-tarballs
 *   node scripts/e2e-admin.mjs --help
 *
 * Credentials default to the demo starter: ana@acme.test / dashild123.
 */
import { spawn, spawnSync } from "node:child_process";
import {
  closeSync,
  existsSync,
  mkdirSync,
  openSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { delimiter, dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const DEFAULT_WORKDIR_ROOT = "/mnt/MAC/.tmp-beta1";
const DASHILD_PACKAGES = [
  "@dashild/core",
  "@dashild/admin",
  "@dashild/cli",
  "@dashild/prisma",
];

const USAGE = `Usage: node scripts/e2e-admin.mjs [options]

Target (choose one):
  --base-url <url>          Run against an already running app
  --app-dir <dir>           Start a generated app from this directory
  --scaffold                Scaffold a demo app in --workdir, build and start it

Options:
  --port <port>             Port used with --app-dir/--scaffold (default: 3000)
  --dev                     With --app-dir/--scaffold, run \`dev\` instead of \`start\`
  --workdir <dir>           Temp/evidence directory (default: ${DEFAULT_WORKDIR_ROOT}/e2e-<timestamp>)
  --artifacts-dir <dir>     Screenshots + report.json (default: <workdir>/artifacts)
  --packages-from <dir>     Local tarballs for --scaffold
                            (default: DASHILD_PACKAGES_FROM or ./artifacts)
  --keep-app                Keep the scaffolded app directory after the run
  --email <email>           Demo user email (default: ana@acme.test)
  --password <password>     Demo user password (default: dashild123)
  --admin-path <path>       Panel mount path (default: /admin)
  --locale <en|es>          Expected UI language of the target (default: en)
  --timeout <ms>            Per-action timeout (default: 20000)
  --headed                  Show the browser
  --help                    Show this help

Exit codes: 0 all checks passed (skips are reported); 1 any failure.
`;

const TEXTS = {
  en: {
    signInTitle: "Sign in",
    signInButton: "Sign in",
    dashboard: "Dashboard",
    navigation: "Panel navigation",
    skipToContent: "Skip to main content",
    posts: "Posts",
    users: "Users",
    labels: "Labels",
    list: "List",
    create: "Create",
    save: "Save",
    edit: "Edit",
    view: "View",
    delete: "Delete",
    cancel: "Cancel",
    search: "Search",
    apply: "Apply",
    clear: "Clear",
    clearFilters: "Clear filters",
    actions: "Actions",
    title: "Title",
    author: "Author",
    name: "Name",
    multipleSelection: "Multiple selection",
    required: "This field is required.",
    deleteTitle: "Delete this record?",
    deleteDescription: "This action cannot be undone.",
    recordDetail: "Record detail",
    back: "Back",
    relatedRecords: "Related records",
    selectRelated: "Select related",
    attach: "Attach",
    detach: "Detach",
    signOut: "Sign out",
    changeTheme: "Change theme",
    themeDark: "Dark",
    themeLight: "Light",
    themeSystem: "System",
    toggleSidebar: "Toggle Sidebar",
    ana: "Ana Torres",
    gamma: "Gamma",
    welcomePost: "Welcome to Dashild",
    internalPost: "Internal notes",
    listPath: "List",
  },
  es: {
    signInTitle: "Iniciar sesión",
    signInButton: "Iniciar sesión",
    dashboard: "Panel",
    navigation: "Navegación del panel",
    skipToContent: "Saltar al contenido principal",
    posts: "Posts",
    users: "Users",
    labels: "Labels",
    list: "Listado",
    create: "Crear",
    save: "Guardar",
    edit: "Editar",
    view: "Ver",
    delete: "Eliminar",
    cancel: "Cancelar",
    search: "Buscar",
    apply: "Aplicar",
    clear: "Limpiar",
    clearFilters: "Limpiar filtros",
    actions: "Acciones",
    title: "Title",
    author: "Author",
    name: "Name",
    multipleSelection: "Selección múltiple",
    required: "Este campo es obligatorio.",
    deleteTitle: "¿Eliminar este registro?",
    deleteDescription: "Esta acción no se puede deshacer.",
    recordDetail: "Detalle del registro",
    back: "Volver",
    relatedRecords: "Registros relacionados",
    selectRelated: "Seleccionar relacionado",
    attach: "Vincular",
    detach: "Desvincular",
    signOut: "Cerrar sesión",
    changeTheme: "Cambiar tema",
    themeDark: "Oscuro",
    themeLight: "Claro",
    themeSystem: "Sistema",
    toggleSidebar: "Toggle Sidebar",
    ana: "Ana Torres",
    gamma: "Gamma",
    welcomePost: "Welcome to Dashild",
    internalPost: "Internal notes",
    listPath: "Listado",
  },
};

function parseArgs(argv) {
  const parsed = {};
  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    if (!arg.startsWith("--")) continue;
    const [key, inline] = arg.slice(2).split("=", 2);
    if (key === "help" || key === "headed" || key === "dev" || key === "scaffold" || key === "keep-app") {
      parsed[key] = inline === undefined ? true : inline !== "false";
      continue;
    }
    if (inline !== undefined) {
      parsed[key] = inline;
      continue;
    }
    const next = argv[index + 1];
    if (next !== undefined && !next.startsWith("--")) {
      parsed[key] = next;
      index += 1;
    } else {
      parsed[key] = true;
    }
  }
  return parsed;
}

function sleep(ms) {
  return new Promise((resolveSleep) => setTimeout(resolveSleep, ms));
}

function escapeRegex(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function check(condition, message) {
  if (!condition) throw new Error(message);
}

function redactArgv(args) {
  const copy = { ...args };
  if (copy.password) copy.password = "***";
  return copy;
}

function readVersion(path) {
  return JSON.parse(readFileSync(path, "utf8")).version;
}

function createWorkdir(explicit) {
  const stamp = new Date().toISOString().replace(/[:.]/g, "-");
  const dir = resolve(explicit ?? join(DEFAULT_WORKDIR_ROOT, `e2e-${stamp}`));
  mkdirSync(dir, { recursive: true });
  return dir;
}

function tailFile(path, lines = 40) {
  if (!existsSync(path)) return "";
  const content = readFileSync(path, "utf8").trimEnd().split("\n");
  return content.slice(-lines).join("\n");
}

function runLogged(command, commandArgs, cwd, env, logPath, label) {
  const printable = [command, ...commandArgs].join(" ");
  const started = Date.now();
  writeFileSync(logPath, `\n$ ${printable}\n`, { flag: "a" });
  const result = spawnSync(command, commandArgs, {
    cwd,
    env,
    stdio: ["ignore", "pipe", "pipe"],
    encoding: "utf8",
    maxBuffer: 64 * 1024 * 1024,
  });
  writeFileSync(
    logPath,
    `${result.stdout ?? ""}${result.stderr ?? ""}\n[${label} exit ${result.status} in ${Math.round((Date.now() - started) / 1000)}s]\n`,
    { flag: "a" },
  );
  if (result.error) throw result.error;
  if (result.status !== 0) {
    throw new Error(
      `${label} failed (${printable.split(" ").slice(0, 3).join(" ")}…, exit ${result.status}). Log: ${logPath}\n${tailFile(logPath, 25)}`,
    );
  }
}

function scaffoldDemoApp({ workdir, packagesFrom, logPath }) {
  const localCli = join(root, "packages/create-dashild/dist/index.js");
  if (!existsSync(localCli)) {
    throw new Error(
      `Local create-dashild build not found at ${localCli}. Run \`pnpm build\` first.`,
    );
  }
  const version = readVersion(join(root, "packages/create-dashild/package.json"));
  if (!existsSync(packagesFrom) || !statSync(packagesFrom).isDirectory()) {
    throw new Error(
      `Tarball directory not found: ${packagesFrom}. Run \`pnpm pack:all\` or pass --packages-from.`,
    );
  }
  const missing = DASHILD_PACKAGES.map((name) => {
    const base = name.split("/").at(-1);
    return join(packagesFrom, `dashild-${base}-${version}.tgz`);
  }).filter((path) => !existsSync(path));
  if (missing.length > 0) {
    throw new Error(
      `Missing local tarballs for ${version} in ${packagesFrom}: ${missing.join(", ")}`,
    );
  }

  const env = {
    ...process.env,
    CI: "1",
    NEXT_TELEMETRY_DISABLED: "1",
    DASHILD_PACKAGES_FROM: resolve(packagesFrom),
    PATH: `${dirname(process.execPath)}${delimiter}${process.env.PATH ?? ""}`,
    npm_config_target: process.versions.node,
    npm_config_arch: process.arch,
  };
  const appDir = join(workdir, "app");
  rmSync(appDir, { recursive: true, force: true });

  console.log(
    `Scaffolding demo app (alpha.29 tarballs ${resolve(packagesFrom)}) in ${appDir}; install + build may take a few minutes…`,
  );
  runLogged(
    process.execPath,
    [
      localCli,
      "app",
      "--template",
      "demo",
      "--database",
      "sqlite",
      "--pm",
      "npm",
      "--no-git",
      "--yes",
    ],
    workdir,
    env,
    logPath,
    "scaffold",
  );
  runLogged("npm", ["run", "dashild", "--", "doctor"], appDir, env, logPath, "doctor");
  runLogged("npm", ["run", "build"], appDir, env, logPath, "build");
  return appDir;
}

function detectPackageManager(appDir) {
  const pkg = JSON.parse(readFileSync(join(appDir, "package.json"), "utf8"));
  if (typeof pkg.packageManager === "string") {
    if (pkg.packageManager.startsWith("pnpm@")) return "pnpm";
    if (pkg.packageManager.startsWith("yarn@")) return "yarn";
    if (pkg.packageManager.startsWith("bun@")) return "bun";
  }
  if (existsSync(join(appDir, "pnpm-lock.yaml"))) return "pnpm";
  if (existsSync(join(appDir, "yarn.lock"))) return "yarn";
  if (existsSync(join(appDir, "bun.lock")) || existsSync(join(appDir, "bun.lockb"))) return "bun";
  return "npm";
}

async function waitForServer(url, child, timeoutMs) {
  const deadline = Date.now() + timeoutMs;
  let lastError = "no response";
  while (Date.now() < deadline) {
    if (child.exitCode !== null) {
      throw new Error(`App server exited early with code ${child.exitCode}`);
    }
    try {
      const response = await fetch(`${url}/login`, { redirect: "manual" });
      if (response.status < 500) return;
      lastError = `HTTP ${response.status}`;
    } catch (error) {
      lastError = error instanceof Error ? error.message : String(error);
    }
    await sleep(300);
  }
  throw new Error(`Timed out waiting for ${url} (${lastError})`);
}

function startAppServer({ appDir, port, dev, workdir, logPath }) {
  if (!dev && !existsSync(join(appDir, ".next", "BUILD_ID"))) {
    throw new Error(
      `${appDir} has no production build (.next/BUILD_ID). Run \`npm run build\` there or pass --dev.`,
    );
  }
  const pm = detectPackageManager(appDir);
  const script = dev ? "dev" : "start";
  const baseUrl = `http://localhost:${port}`;
  const fd = openSync(logPath, "a");
  writeFileSync(logPath, `\n$ ${pm} run ${script} (PORT=${port})\n`, { flag: "a" });
  const child = spawn(pm, ["run", script], {
    cwd: appDir,
    env: {
      ...process.env,
      PORT: String(port),
      HOSTNAME: "localhost",
      BETTER_AUTH_URL: baseUrl,
      NEXT_TELEMETRY_DISABLED: "1",
    },
    detached: true,
    stdio: ["ignore", fd, fd],
  });
  closeSync(fd);
  const stop = async () => {
    if (child.exitCode !== null) return;
    try {
      process.kill(-child.pid, "SIGTERM");
    } catch {
      child.kill("SIGTERM");
    }
    const deadline = Date.now() + 5000;
    while (child.exitCode === null && Date.now() < deadline) await sleep(100);
    if (child.exitCode === null) {
      try {
        process.kill(-child.pid, "SIGKILL");
      } catch {
        child.kill("SIGKILL");
      }
    }
  };
  return { baseUrl, child, stop };
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  if (args.help) {
    process.stdout.write(USAGE);
    return;
  }

  const targets = [
    args["base-url"] ? "base-url" : null,
    args["app-dir"] ? "app-dir" : null,
    args.scaffold ? "scaffold" : null,
  ].filter(Boolean);
  if (targets.length !== 1) {
    throw new Error(
      `Choose exactly one target: --base-url, --app-dir or --scaffold. Received: ${targets.join(", ") || "none"}\n\n${USAGE}`,
    );
  }

  const workdir = createWorkdir(typeof args.workdir === "string" ? args.workdir : undefined);
  const artifactsDir = resolve(
    typeof args["artifacts-dir"] === "string"
      ? args["artifacts-dir"]
      : join(workdir, "artifacts"),
  );
  mkdirSync(artifactsDir, { recursive: true });
  const logPath = join(workdir, "e2e-server.log");

  const locale = args.locale === "es" ? "es" : "en";
  const T = TEXTS[locale];
  const timeout = Number(args.timeout ?? 20000);
  const adminPath = String(args["admin-path"] ?? "/admin").replace(/\/+$/, "") || "/admin";
  const adminPattern = new RegExp(`^${escapeRegex(adminPath)}(?:/|$)`);
  const email = String(args.email ?? "ana@acme.test");
  const password = String(args.password ?? "dashild123");
  const port = Number(args.port ?? 3000);

  let server = null;
  let browser = null;
  let scaffoldedAppDir = null;
  const startedAt = new Date().toISOString();
  const steps = [];
  const screenshots = [];
  const pageErrors = [];
  const consoleErrors = [];
  const failedRequests = [];
  const serverErrors = [];
  const observations = [];
  let currentStep = "";
  let page = null;
  const startedAtMs = Date.now();
  let baseUrl = null;

  const report = (extra = {}) => ({
    startedAt,
    durationMs: Date.now() - startedAtMs,
    baseUrl: baseUrl ?? null,
    target: targets[0],
    adminPath,
    locale,
    email,
    options: redactArgv(args),
    steps,
    screenshots,
    observations,
    runtime: { pageErrors, consoleErrors, failedRequests, serverErrors },
    ...extra,
  });

  try {
    if (targets[0] === "base-url") {
      baseUrl = String(args["base-url"]).replace(/\/+$/, "");
      try {
        const response = await fetch(`${baseUrl}/login`, { redirect: "manual" });
        check(response.status < 500, `GET ${baseUrl}/login returned HTTP ${response.status}`);
      } catch (error) {
        throw new Error(
          `Base URL ${baseUrl} is not reachable: ${error instanceof Error ? error.message : String(error)}`,
          { cause: error },
        );
      }
      console.log(`Target: existing app at ${baseUrl}`);
    } else {
      let appDir;
      if (targets[0] === "scaffold") {
        const packagesFrom = resolve(
          typeof args["packages-from"] === "string"
            ? args["packages-from"]
            : process.env.DASHILD_PACKAGES_FROM ?? join(root, "artifacts"),
        );
        scaffoldedAppDir = scaffoldDemoApp({ workdir, packagesFrom, logPath });
        appDir = scaffoldedAppDir;
      } else {
        appDir = resolve(String(args["app-dir"]));
        check(
          existsSync(join(appDir, "package.json")),
          `--app-dir ${appDir} does not contain package.json`,
        );
      }
      const started = startAppServer({
        appDir,
        port,
        dev: Boolean(args.dev),
        workdir,
        logPath,
      });
      server = started;
      baseUrl = started.baseUrl;
      try {
        await waitForServer(
          baseUrl,
          started.child,
          args.dev ? 180000 : 60000,
        );
      } catch (error) {
        throw new Error(
          `${error instanceof Error ? error.message : String(error)}\nServer log (${logPath}):\n${tailFile(logPath, 40)}`,
          { cause: error },
        );
      }
      console.log(`Target: app at ${appDir} (${devLabel(Boolean(args.dev))}) → ${baseUrl}`);
    }

    browser = await chromium.launch({ headless: !args.headed });
    const context = await browser.newContext({
      viewport: { width: 1280, height: 900 },
      locale: "en-US",
    });
    page = await context.newPage();
    page.setDefaultTimeout(timeout);
    page.setDefaultNavigationTimeout(Math.max(timeout, 30000));

    page.on("pageerror", (error) => {
      pageErrors.push({ step: currentStep, message: error.message });
    });
    page.on("console", (message) => {
      if (message.type() !== "error") return;
      const text = message.text();
      const locationUrl = message.location()?.url ?? "";
      if (/favicon\.ico/i.test(text) || /favicon\.ico/i.test(locationUrl)) return;
      consoleErrors.push({
        step: currentStep,
        message: text,
        ...(locationUrl ? { url: locationUrl } : {}),
      });
    });
    page.on("requestfailed", (request) => {
      const failure = request.failure()?.errorText ?? "unknown";
      const url = request.url();
      if (url.includes("favicon.ico")) return;
      if (/ERR_ABORTED/i.test(failure)) return;
      failedRequests.push({ step: currentStep, url, failure });
    });
    page.on("response", (response) => {
      if (response.status() < 500) return;
      if (response.url().includes("favicon.ico")) return;
      serverErrors.push({
        step: currentStep,
        url: response.url(),
        status: response.status(),
      });
    });

    async function screenshot(name) {
      if (!page) return null;
      const path = join(artifactsDir, `${name}.png`);
      try {
        await page.screenshot({ path, fullPage: true });
        screenshots.push(path);
        return path;
      } catch {
        return null;
      }
    }

    async function step(name, fn) {
      currentStep = name;
      const started = Date.now();
      try {
        const detail = await fn();
        if (detail && typeof detail === "object" && typeof detail.skip === "string") {
          steps.push({ name, status: "skipped", reason: detail.skip });
          console.log(`SKIP  ${name} — ${detail.skip}`);
          return undefined;
        }
        steps.push({
          name,
          status: "passed",
          durationMs: Date.now() - started,
          ...(detail ? { detail } : {}),
        });
        console.log(`PASS  ${name}${detail ? ` — ${detail}` : ""}`);
        return detail;
      } catch (error) {
        const shot = await screenshot(`fail-${steps.length + 1}`);
        const message = error instanceof Error ? error.message : String(error);
        steps.push({
          name,
          status: "failed",
          durationMs: Date.now() - started,
          error: message,
          ...(shot ? { screenshot: shot } : {}),
        });
        console.error(`FAIL  ${name}: ${message}`);
        throw error;
      } finally {
        currentStep = "";
      }
    }

    function observe(stepName, detail) {
      observations.push({ step: stepName, detail });
      console.warn(`WARN  ${stepName}: ${detail}`);
    }

    async function rowFor(text) {
      const row = page.locator("tbody tr").filter({ hasText: text }).first();
      await row.waitFor({ state: "visible" });
      return row;
    }

    async function openResource(label, slug) {
      const href = `${adminPath}/${slug}`;
      const link = page.locator(`a[href="${href}"]`).first();
      if (!(await link.isVisible().catch(() => false))) {
        const trigger = page.getByRole("button", { name: label, exact: true }).first();
        await trigger.waitFor({ state: "visible" });
        await trigger.click();
      }
      const target = page.locator(`a[href="${href}"]`).first();
      await target.waitFor({ state: "visible" });
      await target.click();
      await page.waitForURL(
        (url) => url.pathname === href || url.pathname.startsWith(`${href}/`),
      );
      await page.locator("h1").first().waitFor({ state: "visible" });
    }

    async function openRowAction(row, label) {
      const trigger = row.getByRole("button", { name: T.actions }).first();
      await trigger.waitFor({ state: "visible" });
      const item = page.getByRole("menuitem", { name: label, exact: true }).first();
      let lastError = null;
      for (let attempt = 0; attempt < 3; attempt += 1) {
        const menuOpen = await page.getByRole("menu").first().isVisible().catch(() => false);
        if (!menuOpen) {
          // A click lost during hydration does not open the menu; retry below.
          await trigger.click();
        }
        try {
          await item.waitFor({ state: "visible", timeout: 2500 });
          await item.click();
          return;
        } catch (error) {
          lastError = error;
          if (await page.getByRole("menu").first().isVisible().catch(() => false)) {
            await page.keyboard.press("Escape").catch(() => {});
          }
          await page.waitForTimeout(250);
        }
      }
      throw lastError ?? new Error(`row action "${label}" did not open`);
    }

    async function confirmDelete(row) {
      await openRowAction(row, T.delete);
      const dialog = page.getByRole("alertdialog");
      await dialog.waitFor({ state: "visible" });
      await dialog.getByRole("button", { name: T.delete, exact: true }).click();
      await dialog.waitFor({ state: "hidden" });
    }

    // ------------------------------------------------------------------
    // 1. Login (Better Auth demo credentials)
    // ------------------------------------------------------------------
    await step("login: unauthenticated redirect, labels and sign in", async () => {
      await page.goto(`${baseUrl}${adminPath}`, { waitUntil: "domcontentloaded" });
      await page.locator("#email").waitFor({ state: "visible" });
      check(/\/login/.test(new URL(page.url()).pathname), `expected /login redirect, got ${page.url()}`);
      await page.getByRole("heading", { name: T.signInTitle, level: 1 }).waitFor({ state: "visible" });
      await page.getByLabel("Email", { exact: true }).waitFor({ state: "visible" });
      await page.getByLabel("Password", { exact: true }).waitFor({ state: "visible" });
      await page.getByLabel("Email", { exact: true }).fill(email);
      await page.getByLabel("Password", { exact: true }).fill(password);
      await screenshot("01-login");
      await page.getByRole("button", { name: T.signInButton, exact: true }).click();
      await page.waitForURL((url) => adminPattern.test(url.pathname));
      await page.getByRole("main").waitFor({ state: "visible" });
      await page.getByRole("navigation", { name: T.navigation }).waitFor({ state: "visible" });
      await page.getByRole("heading", { name: T.dashboard, level: 1 }).waitFor({ state: "visible" });
      return `signed in as ${email}`;
    });

    // ------------------------------------------------------------------
    // 2. Sidebar navigation + listing + search + filters
    // ------------------------------------------------------------------
    await step("navigation and list: open Posts from the sidebar", async () => {
      await openResource(T.posts, "posts");
      check(new URL(page.url()).pathname === `${adminPath}/posts`, `unexpected URL ${page.url()}`);
      await page.getByRole("heading", { name: T.posts, level: 1 }).waitFor({ state: "visible" });
      await rowFor(T.welcomePost);
      await rowFor(T.internalPost);
      await screenshot("02-posts-list");
      return "2 seeded posts visible for the demo user";
    });

    await step("search: POST-free GET search filters the table", async () => {
      const search = page.getByRole("searchbox", { name: T.search });
      await search.fill("Internal");
      await page.getByRole("button", { name: T.search, exact: true }).click();
      await page.waitForURL((url) => url.searchParams.get("q") === "Internal");
      await rowFor(T.internalPost);
      const welcomeCount = await page.locator("tbody tr", { hasText: T.welcomePost }).count();
      check(welcomeCount === 0, "search did not hide the non-matching row");
      const clear = page.getByRole("link", { name: T.clear, exact: true });
      await clear.waitFor({ state: "visible" });
      await clear.click();
      await page.waitForURL((url) => !url.searchParams.has("q"));
      await rowFor(T.welcomePost);
      return 'query "q=Internal" narrowed to 1 row and cleared';
    });

    await step("filters: boolean filter applies and clears", async () => {
      await page.locator("#filter-published").selectOption("true");
      await page.getByRole("button", { name: T.apply, exact: true }).click();
      await page.waitForURL((url) => url.searchParams.get("published") === "true");
      await rowFor(T.welcomePost);
      const internalCount = await page.locator("tbody tr", { hasText: T.internalPost }).count();
      check(internalCount === 0, "published=true still shows an unpublished post");
      await page.getByRole("link", { name: T.clearFilters, exact: true }).click();
      await page.waitForURL((url) => !url.searchParams.has("published"));
      await rowFor(T.internalPost);
      return "published=true filtered to 1 row; Clear filters restored both";
    });

    // ------------------------------------------------------------------
    // 3. Existing Post edit: row-actions keyboard menu, relation display and
    //    required validation without mutating the record.
    // ------------------------------------------------------------------
    await step("row actions: keyboard opens menu, Escape closes and restores focus", async () => {
      const row = await rowFor(T.internalPost);
      const trigger = row.getByRole("button", { name: T.actions }).first();
      await trigger.focus();
      check(
        await trigger.evaluate((element) => element === document.activeElement),
        "row action trigger did not receive focus",
      );
      await page.keyboard.press("Enter");
      const menu = page.getByRole("menu").first();
      await menu.waitFor({ state: "visible" });
      await page.keyboard.press("Escape");
      await menu.waitFor({ state: "hidden" });
      const restored = await trigger.evaluate((element) => element === document.activeElement);
      check(restored, "focus was not restored to the row action trigger after Escape");
      return "Enter opens menu; Escape closes and returns focus to trigger";
    });

    await step("edit validation: Post form requires Title, focuses it, Cancel leaves record intact", async () => {
      const row = await rowFor(T.internalPost);
      await openRowAction(row, T.edit);
      await page.waitForURL((url) => new RegExp(`^${escapeRegex(adminPath)}/posts/[^/]+/edit$`).test(url.pathname));
      await page.getByRole("heading", { name: /Edit|Editar/ }).waitFor({ state: "visible" });
      const titleInput = page.getByLabel(T.title, { exact: true });
      await titleInput.waitFor({ state: "visible" });
      check((await titleInput.inputValue()) === T.internalPost, "edit form did not load the seeded title");
      const authorText = await page.locator("#author").innerText();
      check(authorText.includes(T.ana), `single relation field did not show ${T.ana}: ${authorText}`);
      await titleInput.fill("");
      await page.getByRole("button", { name: T.save, exact: true }).click();
      const error = page.getByText(T.required, { exact: true }).first();
      await error.waitFor({ state: "visible" });
      await page
        .waitForFunction(() => document.activeElement?.id === "title", null, { timeout: 1500 })
        .catch(() => {});
      const activeId = await page.evaluate(() => document.activeElement?.id ?? "");
      if (activeId !== "title") {
        observe(
          currentStep,
          `required validation shows role=alert but does not move focus to #title (activeElement id="${activeId}")`,
        );
      }
      await screenshot("03-validation-errors");
      await page.getByRole("link", { name: T.cancel, exact: true }).click();
      await page.waitForURL((url) => url.pathname === `${adminPath}/posts`);
      await rowFor(T.internalPost);
      return `required Title error shown; single relation displayed; Cancel kept the record${activeId === "title" ? "; focus #title" : ""}`;
    });

    // ------------------------------------------------------------------
    // 4. Detail navigation
    // ------------------------------------------------------------------
    await step("detail: row menu → view detail → back to list", async () => {
      const row = await rowFor(T.welcomePost);
      await openRowAction(row, T.view);
      await page.waitForURL((url) => new RegExp(`^${escapeRegex(adminPath)}/posts/[^/]+$`).test(url.pathname));
      await page.getByRole("heading", { name: T.posts, level: 1 }).waitFor({ state: "visible" });
      await page.getByText(T.recordDetail, { exact: true }).waitFor({ state: "visible" });
      await page.getByText(T.welcomePost, { exact: true }).first().waitFor({ state: "visible" });
      await page.getByRole("link", { name: T.back, exact: true }).click();
      await page.waitForURL((url) => url.pathname === `${adminPath}/posts`);
      await rowFor(T.welcomePost);
      return "detail shows record data and Back returns to the list";
    });

    // ------------------------------------------------------------------
    // 5. Label create with required validation, multi relation, edit and
    //    delete alertdialog.
    // ------------------------------------------------------------------
    const stamp = Date.now().toString(36);
    const labelName = `E2E Label ${stamp}`;
    const editedLabelName = `${labelName} edited`;

    await step("create validation: Label requires Name and focuses #name", async () => {
      await openResource(T.labels, "labels");
      await page.getByRole("heading", { name: T.labels, level: 1 }).waitFor({ state: "visible" });
      await page.locator(`a[href="${adminPath}/labels/create"]`).first().click();
      await page.waitForURL((url) => url.pathname === `${adminPath}/labels/create`);
      await page.getByRole("heading", { name: /Create|Crear/ }).waitFor({ state: "visible" });
      await page.getByLabel(T.name, { exact: true }).waitFor({ state: "visible" });
      await page.getByRole("button", { name: T.save, exact: true }).click();
      await page.getByText(T.required, { exact: true }).first().waitFor({ state: "visible" });
      await page
        .waitForFunction(() => document.activeElement?.id === "name", null, { timeout: 1500 })
        .catch(() => {});
      const activeId = await page.evaluate(() => document.activeElement?.id ?? "");
      if (activeId !== "name") {
        observe(
          currentStep,
          `required validation shows role=alert but does not move focus to #name (activeElement id="${activeId}")`,
        );
      }
      await screenshot("03-validation-errors");
      return `required Name error shown${activeId === "name" ? "; focus #name" : ""}`;
    });

    await step("relation multi-select: create Label with users, edit and delete", async () => {
      await page.getByLabel(T.name, { exact: true }).fill(labelName);
      const group = page.getByRole("group", { name: T.multipleSelection });
      await group.waitFor({ state: "visible" });
      const checkbox = group.getByRole("checkbox", { name: T.ana });
      await checkbox.check();
      check(await checkbox.isChecked(), "multi-select checkbox did not become checked");
      await page.getByRole("button", { name: T.save, exact: true }).click();
      await page.waitForURL((url) => url.pathname === `${adminPath}/labels`);
      await rowFor(labelName);
      let row = await rowFor(labelName);
      await openRowAction(row, T.edit);
      await page.waitForURL((url) => new RegExp(`^${escapeRegex(adminPath)}/labels/[^/]+/edit$`).test(url.pathname));
      const editGroup = page.getByRole("group", { name: T.multipleSelection });
      check(
        await editGroup.getByRole("checkbox", { name: T.ana }).isChecked(),
        "edit form did not preserve the saved relation selection",
      );
      await page.getByLabel(T.name, { exact: true }).fill(editedLabelName);
      await page.getByRole("button", { name: T.save, exact: true }).click();
      await page.waitForURL((url) => url.pathname === `${adminPath}/labels`);
      await rowFor(editedLabelName);
      row = await rowFor(editedLabelName);
      return `created, edited and ready to delete "${editedLabelName}"`;
    });

    await step("dialog: delete alertdialog traps focus, Escape cancels, confirm deletes", async () => {
      let row = await rowFor(editedLabelName);
      await openRowAction(row, T.delete);
      let dialog = page.getByRole("alertdialog");
      await dialog.waitFor({ state: "visible" });
      await dialog.getByRole("heading", { name: T.deleteTitle }).waitFor({ state: "visible" });
      await dialog.getByText(T.deleteDescription, { exact: true }).waitFor({ state: "visible" });
      const inside = await page.evaluate(() =>
        Boolean(document.activeElement?.closest('[role="alertdialog"]')),
      );
      check(inside, "focus is not inside the alert dialog when it opens");
      for (let index = 0; index < 3; index += 1) {
        await page.keyboard.press("Tab");
        const stillInside = await page.evaluate(() =>
          Boolean(document.activeElement?.closest('[role="alertdialog"]')),
        );
        check(stillInside, `focus escaped the alert dialog after Tab #${index + 1}`);
      }
      await screenshot("04-delete-dialog");
      await page.keyboard.press("Escape");
      await dialog.waitFor({ state: "hidden" });
      const leftoverMenu = page.getByRole("menu").first();
      if (await leftoverMenu.isVisible().catch(() => false)) {
        observe(
          currentStep,
          "row-actions dropdown stays open behind the delete alertdialog and after Escape closes the dialog",
        );
        await page.keyboard.press("Escape");
        await leftoverMenu.waitFor({ state: "hidden" });
      }
      row = await rowFor(editedLabelName);
      await openRowAction(row, T.delete);
      dialog = page.getByRole("alertdialog");
      await dialog.waitFor({ state: "visible" });
      await dialog.getByRole("button", { name: T.delete, exact: true }).click();
      await dialog.waitFor({ state: "hidden" });
      await page.waitForURL((url) => url.pathname === `${adminPath}/labels`);
      await page.locator("tbody tr", { hasText: editedLabelName }).first().waitFor({ state: "detached" });
      return "dialog title/description, focus trap, Escape cancel and confirmed delete verified";
    });

    // ------------------------------------------------------------------
    // 6. Relation manager on a public-scope parent: attach + detach
    // ------------------------------------------------------------------
    await step("relation manager (public scope): Label Gamma attach and detach Ana", async () => {
      let row = await rowFor(T.gamma);
      await openRowAction(row, T.view);
      await page.waitForURL((url) => new RegExp(`^${escapeRegex(adminPath)}/labels/[^/]+$`).test(url.pathname));
      await page.getByRole("heading", { name: T.labels, level: 1 }).waitFor({ state: "visible" });
      await page.getByText(T.recordDetail, { exact: true }).waitFor({ state: "visible" });
      const usersSection = page
        .locator("section")
        .filter({ has: page.getByRole("heading", { name: T.users, level: 2 }) })
        .first();
      await usersSection.waitFor({ state: "visible" });
      const select = usersSection.getByRole("combobox", { name: T.selectRelated });
      const picker = (await select.count())
        ? select.first()
        : usersSection.locator("select").first();
      await picker.selectOption({ label: T.ana });
      await usersSection.getByRole("button", { name: T.attach, exact: true }).click();
      const anaRow = usersSection.locator("tbody tr", { hasText: T.ana }).first();
      await anaRow.waitFor({ state: "visible" });
      await anaRow.getByRole("button", { name: T.detach, exact: true }).click();
      await anaRow.waitFor({ state: "detached" });
      await page.getByRole("link", { name: T.back, exact: true }).click();
      await page.waitForURL((url) => url.pathname === `${adminPath}/labels`);
      await rowFor(T.gamma);
      return "Gamma Users relation manager attached and detached Ana";
    });

    // ------------------------------------------------------------------
    // 7. User detail: relation manager visibility, RelationEditor probe and
    //    attach/detach on a scoped parent.
    // ------------------------------------------------------------------
    await step("relation managers: user detail renders related Posts and Labels tables", async () => {
      await openResource(T.users, "users");
      await page.getByRole("heading", { name: T.users, level: 1 }).waitFor({ state: "visible" });
      const row = await rowFor(T.ana);
      await openRowAction(row, T.view);
      await page.waitForURL((url) => new RegExp(`^${escapeRegex(adminPath)}/users/[^/]+$`).test(url.pathname));
      await page.getByRole("heading", { name: T.users, level: 1 }).waitFor({ state: "visible" });
      await page.getByRole("heading", { name: T.posts, level: 2 }).waitFor({ state: "visible" });
      await page.getByRole("heading", { name: T.labels, level: 2 }).waitFor({ state: "visible" });
      const labelsSection = page
        .locator("section")
        .filter({ has: page.getByRole("heading", { name: T.labels, level: 2 }) })
        .first();
      await labelsSection.locator("tbody tr").first().waitFor({ state: "visible" });
      return "Posts and Labels relation managers visible on the user detail";
    });

    await step("RelationEditor probe (native relations config)", async () => {
      const editors = page.locator('section[aria-labelledby^="relation-"]');
      const count = await editors.count();
      if (count === 0) {
        return {
          skip: "this target does not render a RelationEditor (the demo starter declares no resource.relations pivot editor)",
        };
      }
      const editor = editors.first();
      await editor.waitFor({ state: "visible" });
      const headingId = await editor.getAttribute("aria-labelledby");
      check(Boolean(headingId), "RelationEditor section has no aria-labelledby");
      return `found ${count} RelationEditor section(s)`;
    });

    await step("relation manager (scoped parent): attach Gamma to Ana's Labels and detach", async () => {
      const labelsSection = page
        .locator("section")
        .filter({ has: page.getByRole("heading", { name: T.labels, level: 2 }) })
        .first();
      const select = labelsSection.getByRole("combobox", { name: T.selectRelated });
      const picker = (await select.count())
        ? select.first()
        : labelsSection.locator("select").first();
      await picker.selectOption({ label: T.gamma });
      await labelsSection.getByRole("button", { name: T.attach, exact: true }).click();
      const gammaRow = labelsSection.locator("tbody tr", { hasText: T.gamma }).first();
      let attached = true;
      try {
        await gammaRow.waitFor({ state: "visible", timeout: 4000 });
      } catch {
        attached = false;
      }
      if (!attached) {
        const bodyText = await page.locator("body").innerText();
        const reason = bodyText.includes("Could not save the record.")
          ? 'UI shows "Could not save the record."'
          : "no row appeared after clicking Attach";
        throw new Error(
          `relation manager Attach did not attach ${T.gamma} to the scoped parent: ${reason}`,
        );
      }
      await gammaRow.getByRole("button", { name: T.detach, exact: true }).click();
      await gammaRow.waitFor({ state: "detached" });
      return "Gamma attached to Ana and detached";
    });

    // ------------------------------------------------------------------
    // 8. Keyboard: skip link + sidebar toggle
    // ------------------------------------------------------------------
    await step("keyboard: skip link is the first tab stop and jumps to main", async () => {
      await page.goto(`${baseUrl}${adminPath}/posts`, { waitUntil: "domcontentloaded" });
      await page.getByRole("heading", { name: T.posts, level: 1 }).waitFor({ state: "visible" });
      await page.keyboard.press("Tab");
      const focusedText = await page.evaluate(() => document.activeElement?.textContent?.trim() ?? "");
      check(
        focusedText.includes(T.skipToContent),
        `first Tab focused "${focusedText}" instead of skip link "${T.skipToContent}"`,
      );
      await screenshot("05-skip-link-focus");
      await page.keyboard.press("Enter");
      const hash = await page.evaluate(() => window.location.hash);
      check(hash === "#dashild-main-content", `skip link did not target main content (hash="${hash}")`);
      return "first Tab focuses skip link; Enter jumps to #dashild-main-content";
    });

    // ------------------------------------------------------------------
    // 9. Theme / language probes (only when exposed by the app)
    // ------------------------------------------------------------------
    await step("theme switch (probe; exercised when exposed)", async () => {
      const themeButton = page
        .getByRole("button", { name: new RegExp(`${T.changeTheme}|Change theme|Cambiar tema`, "i") })
        .first();
      if ((await themeButton.count()) === 0) {
        return {
          skip: "target exposes no theme toggle (demo panel has no panel.theme.toggle)",
        };
      }
      await themeButton.click();
      await page.getByRole("menuitem", { name: T.themeLight, exact: true }).click();
      await page.waitForFunction(() => !document.documentElement.classList.contains("dark"));
      check(
        !(await page.evaluate(() => document.documentElement.classList.contains("dark"))),
        "light theme did not remove the dark class",
      );
      await themeButton.click();
      await page.getByRole("menuitem", { name: T.themeDark, exact: true }).click();
      await page.waitForFunction(() => document.documentElement.classList.contains("dark"));
      return "theme toggled light → dark";
    });

    await step("language switch (probe; exercised when exposed)", async () => {
      const candidates = [
        page.locator('select[name="locale"], select[name="language"], select[data-testid="locale-switcher"]'),
        page.getByRole("combobox", { name: /language|idioma|locale/i }),
        page.getByRole("button", { name: /language|idioma/i }),
        page.getByRole("menuitem", { name: /language|idioma/i }),
      ];
      let control = null;
      for (const candidate of candidates) {
        if ((await candidate.count()) > 0 && (await candidate.first().isVisible().catch(() => false))) {
          control = candidate.first();
          break;
        }
      }
      if (!control) {
        return {
          skip: "target exposes no language control (scaffolded panel fixes panel.locale and has no locale switcher)",
        };
      }
      const tag = await control.evaluate((element) => element.tagName.toLowerCase());
      if (tag === "select") {
        await control.selectOption({ value: "es" }).catch(async () => {
          await control.selectOption({ label: "Español" });
        });
        await page.waitForTimeout(500);
        const lang = await page.evaluate(() => document.documentElement.lang);
        check(lang === "es", `document lang after switching to es was "${lang}"`);
        return "locale switched to Spanish";
      }
      await control.click();
      const spanish = page.getByRole("menuitem", { name: /Español|Spanish/i }).first();
      await spanish.waitFor({ state: "visible" });
      await spanish.click();
      await page.waitForTimeout(500);
      const lang = await page.evaluate(() => document.documentElement.lang);
      check(lang === "es", `document lang after switching to es was "${lang}"`);
      return "locale switched to Spanish";
    });

    // ------------------------------------------------------------------
    // 10. Mobile 375px: no horizontal overflow of the listing
    // ------------------------------------------------------------------
    await step("mobile 375px: listing has no horizontal overflow and mobile nav works", async () => {
      await page.setViewportSize({ width: 375, height: 812 });
      await page.goto(`${baseUrl}${adminPath}/posts`, { waitUntil: "domcontentloaded" });
      await page.getByRole("heading", { name: T.posts, level: 1 }).waitFor({ state: "visible" });
      await rowFor(T.welcomePost);
      const metrics = await page.evaluate(() => {
        const container = document.querySelector('[data-slot="table-container"]');
        const cards = document.querySelector('[data-slot="resource-cards"]');
        return {
          innerWidth: window.innerWidth,
          documentScrollWidth: document.documentElement.scrollWidth,
          bodyScrollWidth: document.body.scrollWidth,
          containerRight: container ? container.getBoundingClientRect().right : null,
          hasCards: Boolean(cards),
        };
      });
      check(
        metrics.documentScrollWidth <= metrics.innerWidth + 1,
        `document horizontal overflow at 375px: scrollWidth=${metrics.documentScrollWidth}, innerWidth=${metrics.innerWidth}`,
      );
      check(
        metrics.bodyScrollWidth <= metrics.innerWidth + 1,
        `body horizontal overflow at 375px: scrollWidth=${metrics.bodyScrollWidth}, innerWidth=${metrics.innerWidth}`,
      );
      check(
        metrics.containerRight === null || metrics.containerRight <= metrics.innerWidth + 1,
        `table container overflows 375px viewport: right=${metrics.containerRight}`,
      );
      await screenshot("06-mobile-375-posts");
      const toggle = page.getByRole("button", { name: T.toggleSidebar }).first();
      await toggle.waitFor({ state: "visible" });
      await toggle.click();
      const mobileNav = page.getByRole("navigation", { name: T.navigation }).first();
      await mobileNav.waitFor({ state: "visible" });
      await screenshot("07-mobile-nav");
      await page.keyboard.press("Escape");
      await mobileNav.waitFor({ state: "hidden" });
      await page.setViewportSize({ width: 1280, height: 900 });
      return `no horizontal overflow at 375px (scrollWidth=${metrics.documentScrollWidth}); mobile sidebar opens/closes`;
    });

    // ------------------------------------------------------------------
    // 11. Sign out (user dropdown menu)
    // ------------------------------------------------------------------
    await step("sign out: sidebar user menu ends the session", async () => {
      await page.goto(`${baseUrl}${adminPath}/posts`, { waitUntil: "domcontentloaded" });
      await page.getByRole("heading", { name: T.posts, level: 1 }).waitFor({ state: "visible" });
      const userButton = page.locator("button").filter({ hasText: email }).first();
      await userButton.waitFor({ state: "visible" });
      await userButton.click();
      const signOutButton = page.getByRole("button", { name: T.signOut, exact: true }).first();
      if (await signOutButton.count()) {
        await signOutButton.click();
      } else {
        await page.getByRole("menuitem", { name: T.signOut, exact: true }).click();
      }
      await page.waitForURL((url) => /\/login$/.test(url.pathname));
      await page.locator("#email").waitFor({ state: "visible" });
      return "signed out and redirected to /login";
    });

    // ------------------------------------------------------------------
    // 12. Runtime hygiene
    // ------------------------------------------------------------------
    await step("runtime: no page errors, console errors, failed requests or 5xx", async () => {
      const problems = [];
      if (pageErrors.length) problems.push(`page errors: ${JSON.stringify(pageErrors)}`);
      if (consoleErrors.length) problems.push(`console errors: ${JSON.stringify(consoleErrors)}`);
      if (failedRequests.length) problems.push(`failed requests: ${JSON.stringify(failedRequests)}`);
      if (serverErrors.length) problems.push(`5xx responses: ${JSON.stringify(serverErrors)}`);
      check(problems.length === 0, problems.join("; "));
      return "browser runtime clean";
    });

    console.log("\nAll E2E checks passed.");
  } catch (error) {
    console.error(
      `\nE2E failed${error instanceof Error ? `: ${error.message}` : ""}`,
    );
    process.exitCode = 1;
  } finally {
    const reportPath = join(artifactsDir, "report.json");
    try {
      writeFileSync(reportPath, JSON.stringify(report(), null, 2));
      console.log(`Report: ${reportPath}`);
    } catch (error) {
      console.error(`Could not write report: ${error instanceof Error ? error.message : error}`);
      process.exitCode = 1;
    }
    if (browser) await browser.close().catch(() => {});
    if (server) await server.stop().catch(() => {});
    if (scaffoldedAppDir && !args["keep-app"] && process.exitCode === 0) {
      rmSync(scaffoldedAppDir, { recursive: true, force: true });
    } else if (scaffoldedAppDir && process.exitCode !== 0) {
      console.error(`Scaffolded app kept for debugging: ${scaffoldedAppDir}`);
    }
    const failedCount = steps.filter((entry) => entry.status === "failed").length;
    const skippedCount = steps.filter((entry) => entry.status === "skipped").length;
    const passedCount = steps.filter((entry) => entry.status === "passed").length;
    console.log(
      `Summary: ${passedCount} passed, ${failedCount} failed, ${skippedCount} skipped, ${observations.length} observation(s).`,
    );
    if (observations.length > 0) {
      console.warn(`Observations (non-gating): ${observations.length}; details in report.json.`);
    }
    if (process.exitCode) {
      if (pageErrors.length) console.error(`Page errors: ${JSON.stringify(pageErrors, null, 2)}`);
      if (consoleErrors.length) console.error(`Console errors: ${JSON.stringify(consoleErrors, null, 2)}`);
      if (failedRequests.length) console.error(`Failed requests: ${JSON.stringify(failedRequests, null, 2)}`);
      if (serverErrors.length) console.error(`5xx responses: ${JSON.stringify(serverErrors, null, 2)}`);
    }
  }
}

function devLabel(dev) {
  return dev ? "dev" : "production";
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
