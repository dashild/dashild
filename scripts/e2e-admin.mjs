#!/usr/bin/env node
/**
 * Browser E2E for the administrative components of a generated Dashild app.
 *
 * It drives the stock `demo` starter (Better Auth + SQLite) through login,
 * listing, search/filter, create with required-field validation, relation
 * fields, row-action menu and delete dialog, detail navigation, relation
 * manager, keyboard/focus checks, localized EN/ES labels, theme load/toggle
 * and persistence, and a 375px mobile viewport. Any failed check exits with
 * code 1 and writes evidence (screenshots + JSON report) to the artifacts
 * directory. Pass --locale en|es and --theme light|dark to assert the target's
 * configured language and initial theme.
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
 *   node scripts/e2e-admin.mjs --app-dir /mnt/MAC/.tmp-beta1/app --locale es --theme dark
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
  --action-probe <label>    Accessible name of a custom header action used to
                            verify the action success toast (optional; skipped
                            when the fixture declares no such action)
  --locale <en|es>          Expected UI language of the target (default: en)
  --theme <light|dark>      Expected initial theme of the target; asserts the
                            html.dark class and color-scheme on load and toggle
  --timeout <ms>            Per-action timeout (default: 20000)
  --headed                  Show the browser
  --help                    Show this help

Exit codes: 0 all checks passed (skips are reported); 1 any failure.
`;

const TEXTS = {
  en: {
    signInTitle: "Sign in",
    signInButton: "Sign in",
    loginEmail: "Email",
    loginPassword: "Password",
    dashboard: "Dashboard",
    navigation: "Panel navigation",
    breadcrumb: "Breadcrumb",
    skipToContent: "Skip to main content",
    posts: "Posts",
    users: "Users",
    labels: "Labels",
    created: "Created",
    from: "From",
    to: "To",
    list: "List",
    listFor: "List",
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
    actionsFor: "Actions for",
    title: "Title",
    author: "Author",
    name: "Name",
    multipleSelection: "Multiple selection",
    required: "This field is required.",
    deleteTitle: "Delete this record?",
    deleteDescription: "This action cannot be undone.",
    actionDone: "Action completed.",
    relationCancel: "Cancel",
    relationDelete: "Remove",
    relationDeleteConfirm: "Remove this relation?",
    recordDetail: "Record detail",
    back: "Back",
    relatedRecords: "Related records",
    relationKindM2M: "Many-to-many relation.",
    relationKindO2M: "One-to-many relation.",
    selectRelated: "Select related",
    selectPlaceholder: "Select…",
    createRelated: "Create related",
    attach: "Attach",
    detach: "Detach",
    associate: "Associate",
    dissociate: "Dissociate",
    signOut: "Sign out",
    changeTheme: "Change theme",
    theme: "Theme",
    themeDark: "Dark",
    themeLight: "Light",
    themeSystem: "System",
    toggleSidebar: "Toggle sidebar",
    sidebar: "Sidebar",
    sidebarDescription: "Displays the mobile sidebar.",
    close: "Close",
    wireHelper: "Sidebar",
    ana: "Ana Torres",
    gamma: "Gamma",
    welcomePost: "Welcome to Dashild",
    internalPost: "Internal notes",
    widgetTableCaption: "Widget table",
  },
  es: {
    // Better Auth login pages are generated with fixed English copy.
    signInTitle: "Sign in",
    signInButton: "Sign in",
    loginEmail: "Email",
    loginPassword: "Password",
    dashboard: "Dashboard",
    navigation: "Navegación del panel",
    breadcrumb: "Migas de pan",
    skipToContent: "Saltar al contenido principal",
    posts: "Posts",
    users: "Users",
    labels: "Labels",
    created: "Created",
    from: "Desde",
    to: "Hasta",
    list: "Listado",
    listFor: "Listado de",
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
    actionsFor: "Acciones para",
    title: "Title",
    author: "Author",
    name: "Name",
    multipleSelection: "Selección múltiple",
    required: "Este campo es obligatorio.",
    deleteTitle: "¿Eliminar este registro?",
    deleteDescription: "Esta acción no se puede deshacer.",
    actionDone: "Acción completada.",
    relationCancel: "Cancelar",
    relationDelete: "Quitar",
    relationDeleteConfirm: "¿Quitar esta relación?",
    recordDetail: "Detalle del registro",
    back: "Volver",
    relatedRecords: "Registros relacionados",
    relationKindM2M: "Relación muchos a muchos.",
    relationKindO2M: "Relación uno a muchos.",
    selectRelated: "Seleccionar relacionado",
    selectPlaceholder: "Selecciona…",
    createRelated: "Crear relacionado",
    attach: "Vincular",
    detach: "Desvincular",
    associate: "Asociar",
    dissociate: "Desasociar",
    signOut: "Cerrar sesión",
    changeTheme: "Cambiar tema",
    theme: "Tema",
    themeDark: "Oscuro",
    themeLight: "Claro",
    themeSystem: "Sistema",
    toggleSidebar: "Mostrar u ocultar barra lateral",
    sidebar: "Barra lateral",
    sidebarDescription: "Muestra la barra lateral móvil.",
    close: "Cerrar",
    wireHelper: "Barra lateral",
    ana: "Ana Torres",
    gamma: "Gamma",
    welcomePost: "Welcome to Dashild",
    internalPost: "Internal notes",
    widgetTableCaption: "Tabla del widget",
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

function colorToRgb(value) {
  if (Array.isArray(value)) return value;
  const hex = /^#([0-9a-f]{6})$/i.exec(value.trim());
  if (hex) {
    return [0, 2, 4].map((index) =>
      Number.parseInt(hex[1].slice(index, index + 2), 16),
    );
  }
  const rgb = /^rgba?\(\s*([\d.]+)[,\s]+([\d.]+)[,\s]+([\d.]+)/i.exec(
    value.trim(),
  );
  if (rgb) return [Number(rgb[1]), Number(rgb[2]), Number(rgb[3])];
  return null;
}

function contrastRatio(left, right) {
  const a = colorToRgb(left);
  const b = colorToRgb(right);
  if (!a || !b) return null;
  const luminance = ([r, g, bValue]) => {
    const channels = [r, g, bValue].map((channel) => {
      const value = channel / 255;
      return value <= 0.03928
        ? value / 12.92
        : ((value + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * channels[0] + 0.7152 * channels[1] + 0.0722 * channels[2];
  };
  const l1 = luminance(a);
  const l2 = luminance(b);
  return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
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
  if (args.locale && args.locale !== "en" && args.locale !== "es") {
    throw new Error(`--locale must be en or es, received: ${args.locale}`);
  }
  const expectedTheme =
    args.theme === "light" || args.theme === "dark" ? args.theme : null;
  if (args.theme && !expectedTheme) {
    throw new Error(`--theme must be light or dark, received: ${args.theme}`);
  }
  const T = TEXTS[locale];
  const timeout = Number(args.timeout ?? 20000);
  const adminPath = String(args["admin-path"] ?? "/admin").replace(/\/+$/, "") || "/admin";
  const adminPattern = new RegExp(`^${escapeRegex(adminPath)}(?:/|$)`);
  const email = String(args.email ?? "ana@acme.test");
  const password = String(args.password ?? "dashild123");
  const actionProbe =
    typeof args["action-probe"] === "string" ? args["action-probe"] : null;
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
    theme: expectedTheme,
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
      const nav = page.getByRole("navigation", { name: T.navigation }).first();
      const scope = (await nav.count()) ? nav : page;
      const link = scope.locator(`a[href="${href}"]`).first();
      if (!(await link.isVisible().catch(() => false))) {
        const trigger = scope
          .getByRole("button", { name: label, exact: true })
          .first();
        await trigger.waitFor({ state: "visible" });
        await trigger.click();
      }
      const target = scope.locator(`a[href="${href}"]`).first();
      await target.waitFor({ state: "visible" });
      await target.click();
      await page.waitForURL(
        (url) => url.pathname === href || url.pathname.startsWith(`${href}/`),
      );
      await page.locator("h1").first().waitFor({ state: "visible" });
    }

    async function rowActionTrigger(row, rowLabel) {
      const name = rowLabel ? `${T.actionsFor} ${rowLabel}` : T.actions;
      const trigger = row.getByRole("button", { name, exact: true }).first();
      await trigger.waitFor({ state: "visible" });
      return trigger;
    }

    async function openRowAction(row, label, rowLabel) {
      const trigger = await rowActionTrigger(row, rowLabel);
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

    async function confirmDelete(row, rowLabel) {
      await openRowAction(row, T.delete, rowLabel);
      const dialog = page.getByRole("alertdialog");
      await dialog.waitFor({ state: "visible" });
      await dialog.getByRole("button", { name: T.delete, exact: true }).click();
      await dialog.waitFor({ state: "hidden" });
    }

    async function waitForTheme(theme) {
      const deadline = Date.now() + Math.max(timeout, 10000);
      let last = "";
      while (Date.now() < deadline) {
        try {
          const state = await page.evaluate(() => ({
            dark: document.documentElement.classList.contains("dark"),
            colorScheme: document.documentElement.style.colorScheme,
          }));
          last = JSON.stringify(state);
          if (
            state.dark === (theme === "dark") &&
            state.colorScheme === theme
          ) {
            return state;
          }
        } catch (error) {
          last = error instanceof Error ? error.message : String(error);
        }
        await sleep(100);
      }
      throw new Error(`theme did not become ${theme} (last state: ${last})`);
    }

    // ------------------------------------------------------------------
    // 1. Login (Better Auth demo credentials)
    // ------------------------------------------------------------------
    await step("login: unauthenticated redirect, labels and sign in", async () => {
      await page.goto(`${baseUrl}${adminPath}`, { waitUntil: "domcontentloaded" });
      await page.locator("#email").waitFor({ state: "visible" });
      check(/\/login/.test(new URL(page.url()).pathname), `expected /login redirect, got ${page.url()}`);
      await page.getByRole("heading", { name: T.signInTitle, level: 1 }).waitFor({ state: "visible" });
      await page.getByLabel(T.loginEmail, { exact: true }).waitFor({ state: "visible" });
      await page.getByLabel(T.loginPassword, { exact: true }).waitFor({ state: "visible" });
      await page.getByLabel(T.loginEmail, { exact: true }).fill(email);
      await page.getByLabel(T.loginPassword, { exact: true }).fill(password);
      await screenshot("01-login");
      await page.getByRole("button", { name: T.signInButton, exact: true }).click();
      await page.waitForURL((url) => adminPattern.test(url.pathname));
      await page.getByRole("main").waitFor({ state: "visible" });
      await page.getByRole("navigation", { name: T.navigation }).waitFor({ state: "visible" });
      await page.getByRole("heading", { name: T.dashboard, level: 1 }).waitFor({ state: "visible" });
      await page
        .waitForFunction(
          (expected) => document.documentElement.lang === expected,
          locale,
          { timeout: Math.max(timeout, 5000) },
        )
        .catch(() => {});
      const htmlLang = await page.evaluate(() => document.documentElement.lang);
      check(
        htmlLang === locale,
        `expected <html lang="${locale}"> for --locale ${locale}, got "${htmlLang}"`,
      );
      return `signed in as ${email} (document lang=${htmlLang})`;
    });

    await step("A10: resolved locale applied to shell container and documentElement", async () => {
      await page
        .waitForFunction(
          (expected) => document.documentElement.lang === expected,
          locale,
          { timeout: Math.max(timeout, 5000) },
        )
        .catch(() => {});
      const state = await page.evaluate(() => {
        const shell = document.querySelector('[data-slot="admin-shell"]');
        const main = document.querySelector("main");
        return {
          htmlLang: document.documentElement.lang,
          shellExists: Boolean(shell),
          shellLang: shell?.getAttribute("lang") ?? null,
          mainLang: main?.getAttribute("lang") ?? null,
        };
      });
      check(
        state.htmlLang === locale,
        `expected documentElement.lang "${locale}", got "${state.htmlLang}"`,
      );
      check(state.shellExists, '[data-slot="admin-shell"] container is missing');
      check(
        state.shellLang === locale,
        `expected admin shell lang "${locale}", got "${state.shellLang}"`,
      );
      return `documentElement.lang=${state.htmlLang}; shell lang=${state.shellLang}; main lang=${state.mainLang ?? "inherited"}`;
    });

    await step("theme: configured initial mode is active on load", async () => {
      if (!expectedTheme) {
        return { skip: "--theme not provided; initial theme not asserted" };
      }
      const state = await page.evaluate(() => ({
        dark: document.documentElement.classList.contains("dark"),
        colorScheme: document.documentElement.style.colorScheme,
      }));
      check(
        state.dark === (expectedTheme === "dark"),
        `expected initial ${expectedTheme} theme on load, but html.dark=${state.dark}`,
      );
      check(
        state.colorScheme === expectedTheme,
        `expected initial color-scheme ${expectedTheme}, got "${state.colorScheme}"`,
      );
      return `initial ${expectedTheme} active on load (html.dark=${state.dark}, color-scheme=${state.colorScheme})`;
    });

    await step("localized labels: dashboard widget table caption fallback", async () => {
      const caption = page.locator("main table caption").first();
      if ((await caption.count()) === 0) {
        return { skip: "no dashboard widget table exposed by this target" };
      }
      const text = (await caption.textContent())?.trim() ?? "";
      check(
        text === T.widgetTableCaption,
        `expected localized widget caption "${T.widgetTableCaption}", got "${text}"`,
      );
      return `widget caption "${text}"`;
    });

    // ------------------------------------------------------------------
    // 2. Sidebar navigation + listing + search + filters
    // ------------------------------------------------------------------
    await step("navigation and list: sidebar, breadcrumb, Create affordance and localized names", async () => {
      await openResource(T.posts, "posts");
      check(new URL(page.url()).pathname === `${adminPath}/posts`, `unexpected URL ${page.url()}`);
      await page.getByRole("heading", { name: T.posts, level: 1 }).waitFor({ state: "visible" });
      await page.getByRole("navigation", { name: T.breadcrumb }).waitFor({ state: "visible" });
      const postsLink = page
        .getByRole("navigation", { name: T.navigation })
        .locator(`a[href="${adminPath}/posts"]`)
        .first();
      const listLabel = await postsLink.getAttribute("aria-label");
      check(
        listLabel === `${T.listFor} ${T.posts}`,
        `expected list link aria-label "${T.listFor} ${T.posts}", got "${listLabel}"`,
      );
      check(
        (await postsLink.getAttribute("aria-current")) === "page",
        "active sidebar list link is missing aria-current=page",
      );
      await page.getByRole("button", { name: T.toggleSidebar }).first().waitFor({ state: "visible" });
      const createLink = page.locator(`a[href="${adminPath}/posts/create"]`).first();
      await createLink.waitFor({ state: "visible" });
      const welcomeRow = await rowFor(T.welcomePost);
      await rowActionTrigger(welcomeRow, T.welcomePost);
      await rowFor(T.internalPost);
      await screenshot("02-posts-list");
      return "sidebar, breadcrumb, contextual list/action names, Create link and 2 seeded posts visible";
    });

    await step("A13: current breadcrumb is plain text with aria-current and no link role", async () => {
      const state = await page.evaluate(() => {
        const nav =
          document.querySelector('nav[data-slot="breadcrumb"]') ??
          document.querySelector("nav[aria-label]");
        const current =
          document.querySelector('[data-slot="breadcrumb-page"]') ??
          nav?.querySelector('[aria-current="page"]') ??
          null;
        return {
          navFound: Boolean(nav),
          tag: current ? current.tagName.toLowerCase() : null,
          role: current?.getAttribute("role") ?? null,
          ariaDisabled: current?.getAttribute("aria-disabled") ?? null,
          ariaCurrent: current?.getAttribute("aria-current") ?? null,
          text: (current?.textContent ?? "").trim(),
        };
      });
      check(state.navFound, "breadcrumb navigation not found");
      check(
        state.ariaCurrent === "page",
        `current breadcrumb aria-current is "${state.ariaCurrent}"`,
      );
      check(
        state.role !== "link",
        `current breadcrumb must not expose role="link" (got "${state.role}")`,
      );
      check(
        state.ariaDisabled === null,
        `current breadcrumb must not expose aria-disabled (got "${state.ariaDisabled}")`,
      );
      check(state.text.length > 0, "current breadcrumb text is empty");
      return `current breadcrumb <${state.tag}> "${state.text}" aria-current="page"; role=${state.role ?? "none"}, aria-disabled=${state.ariaDisabled ?? "none"}`;
    });

    await step("A6: Posts DataTable caption, scoped headers and aria-sort on sort", async () => {
      const readTable = () =>
        page.evaluate(() => {
          const table = document.querySelector("main table");
          if (!table) return null;
          const caption = table.querySelector("caption");
          return {
            caption: caption ? (caption.textContent ?? "").trim() : null,
            headers: Array.from(table.querySelectorAll("thead th")).map((th) => ({
              text: (th.textContent ?? "").trim(),
              scope: th.getAttribute("scope"),
              ariaSort: th.getAttribute("aria-sort"),
            })),
          };
        });
      await page.goto(`${baseUrl}${adminPath}/posts`, { waitUntil: "domcontentloaded" });
      await page.getByRole("heading", { name: T.posts, level: 1 }).waitFor({ state: "visible" });
      await rowFor(T.welcomePost);
      let table = await readTable();
      check(Boolean(table), "Posts table not found");
      check(
        Boolean(table.caption && table.caption.length > 0),
        "Posts table has no non-empty caption",
      );
      check(table.headers.length > 0, "Posts table has no header cells");
      const unscoped = table.headers.filter((header) => header.scope !== "col");
      check(
        unscoped.length === 0,
        `Posts table headers without scope=col: ${JSON.stringify(unscoped)}`,
      );
      const sortable = table.headers.filter((header) => header.ariaSort !== null);
      check(
        sortable.length >= 3 &&
          sortable.every((header) => header.ariaSort === "none"),
        `initial sortable headers should be aria-sort=none: ${JSON.stringify(table.headers)}`,
      );
      const titleLink = page
        .locator("main table thead")
        .getByRole("link", { name: T.title, exact: true })
        .first();
      await titleLink.click();
      await page.waitForURL(
        (url) =>
          url.searchParams.get("sort") === "title" &&
          url.searchParams.get("dir") === "asc",
      );
      await page.waitForFunction(
        (label) =>
          Array.from(document.querySelectorAll("main table thead th")).some(
            (th) =>
              (th.textContent ?? "").includes(label) &&
              th.getAttribute("aria-sort") === "ascending",
          ),
        T.title,
        { timeout },
      );
      table = await readTable();
      check(
        table.headers.filter((header) => header.ariaSort === "ascending").length === 1 &&
          table.headers.filter((header) => header.ariaSort === "descending").length === 0 &&
          table.headers
            .filter((header) => header.text.includes(T.title))
            .every((header) => header.ariaSort === "ascending"),
        `expected exactly Title aria-sort=ascending after first sort: ${JSON.stringify(table.headers)}`,
      );
      await page
        .locator("main table thead")
        .getByRole("link", { name: T.title, exact: true })
        .first()
        .click();
      await page.waitForURL(
        (url) =>
          url.searchParams.get("sort") === "title" &&
          url.searchParams.get("dir") === "desc",
      );
      await page.waitForFunction(
        (label) =>
          Array.from(document.querySelectorAll("main table thead th")).some(
            (th) =>
              (th.textContent ?? "").includes(label) &&
              th.getAttribute("aria-sort") === "descending",
          ),
        T.title,
        { timeout },
      );
      table = await readTable();
      check(
        table.headers.filter((header) => header.ariaSort === "descending").length === 1 &&
          table.headers.filter((header) => header.ariaSort === "ascending").length === 0 &&
          table.headers
            .filter((header) => header.text.includes(T.title))
            .every((header) => header.ariaSort === "descending"),
        `expected exactly Title aria-sort=descending after second sort: ${JSON.stringify(table.headers)}`,
      );
      await page.goto(`${baseUrl}${adminPath}/posts`, { waitUntil: "domcontentloaded" });
      await page.getByRole("heading", { name: T.posts, level: 1 }).waitFor({ state: "visible" });
      await rowFor(T.welcomePost);
      return `caption "${table.caption}"; ${table.headers.length} th scope=col; Title sort ascending→descending with one active aria-sort`;
    });

    await step("A13: custom action success toast uses actionDone copy (probe)", async () => {
      if (!actionProbe) {
        return { skip: "--action-probe not provided (fixture may declare no custom action)" };
      }
      const button = page.getByRole("button", { name: actionProbe, exact: true }).first();
      if ((await button.count()) === 0) {
        return { skip: `no custom action "${actionProbe}" exposed by this target` };
      }
      await button.waitFor({ state: "visible" });
      await button.click();
      const toast = page
        .locator("[data-sonner-toast]")
        .filter({ hasText: T.actionDone })
        .first();
      try {
        await toast.waitFor({ state: "visible", timeout: 5000 });
      } catch (error) {
        const seen = await page
          .locator("[data-sonner-toast]")
          .allInnerTexts()
          .catch(() => []);
        throw new Error(
          `expected action toast "${T.actionDone}", saw: ${JSON.stringify(seen)}`,
          { cause: error },
        );
      }
      return `toast "${T.actionDone}" shown after "${actionProbe}"`;
    });

    await step("search: POST-free GET search filters the table", async () => {
      const searchLandmark = page.getByRole("search", { name: T.search }).first();
      await searchLandmark.waitFor({ state: "visible" });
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
      return `landmark role=search "${T.search}"; query "q=Internal" narrowed to 1 row and cleared`;
    });

    await step("filters: boolean filter applies and date-range labels are localized", async () => {
      await page.locator("#filter-published").selectOption("true");
      await page.getByRole("button", { name: T.apply, exact: true }).click();
      await page.waitForURL((url) => url.searchParams.get("published") === "true");
      await rowFor(T.welcomePost);
      const internalCount = await page.locator("tbody tr", { hasText: T.internalPost }).count();
      check(internalCount === 0, "published=true still shows an unpublished post");
      await page.getByRole("link", { name: T.clearFilters, exact: true }).click();
      await page.waitForURL((url) => !url.searchParams.has("published"));
      await rowFor(T.internalPost);
      const rangeFrom = page.locator('input[name="createdAtFrom"]');
      let rangeDetail = "no date-range filter exposed";
      if ((await rangeFrom.count()) > 0) {
        const expectedFrom = `${T.created} ${T.from}`;
        const expectedTo = `${T.created} ${T.to}`;
        check(
          (await rangeFrom.first().getAttribute("aria-label")) === expectedFrom,
          `expected date-range From aria-label "${expectedFrom}", got "${await rangeFrom.first().getAttribute("aria-label")}"`,
        );
        const rangeTo = page.locator('input[name="createdAtTo"]').first();
        check(
          (await rangeTo.getAttribute("aria-label")) === expectedTo,
          `expected date-range To aria-label "${expectedTo}", got "${await rangeTo.getAttribute("aria-label")}"`,
        );
        check(
          (await rangeTo.getAttribute("id")) === "filter-createdAt-to",
          `expected date-range To id "filter-createdAt-to", got "${await rangeTo.getAttribute("id")}"`,
        );
        rangeDetail = `date-range labels "${expectedFrom}"/"${expectedTo}" and id filter-createdAt-to`;
      }
      return `published=true filtered to 1 row; Clear filters restored both; ${rangeDetail}`;
    });

    await step("focus visible: A1 ring style and contrast in the active theme", async () => {
      const search = page.getByRole("searchbox", { name: T.search });
      await search.focus();
      const data = await page.evaluate(() => {
        const element = document.activeElement;
        const style = element ? getComputedStyle(element) : null;
        const rootStyle = getComputedStyle(document.documentElement);
        const canvas = document.createElement("canvas");
        canvas.width = 1;
        canvas.height = 1;
        const ctx = canvas.getContext("2d", { willReadFrequently: true });
        const toRgb = (value) => {
          if (!ctx) return null;
          ctx.clearRect(0, 0, 1, 1);
          ctx.fillStyle = "#000000";
          ctx.fillStyle = value;
          ctx.fillRect(0, 0, 1, 1);
          const [r, g, b, a] = ctx.getImageData(0, 0, 1, 1).data;
          return { rgb: [r, g, b], alpha: a };
        };
        const ring = rootStyle.getPropertyValue("--ring").trim();
        const background = getComputedStyle(document.body).backgroundColor;
        const boxShadow = style?.boxShadow ?? "";
        const ringMatch = /((?:rgba?|lab|lch|oklch|color)\([^)]*\))\s+0px 0px 0px 3px/i.exec(
          boxShadow,
        );
        return {
          boxShadow,
          outline: style?.outline ?? "",
          ring,
          background,
          ringColor: toRgb(ring),
          backgroundRgb: toRgb(background),
          ringShadowColor: ringMatch?.[1] ?? null,
        };
      });
      check(data.ring.length > 0, "CSS --ring token is empty");
      check(
        Boolean(data.ringShadowColor),
        `focused input has no 3px focus ring box-shadow: "${data.boxShadow}"`,
      );
      check(
        !/rgba\([^)]*,\s*0\s*\)/.test(data.ringShadowColor) &&
          !/transparent/i.test(data.ringShadowColor),
        `focus ring box-shadow color is transparent: "${data.ringShadowColor}"`,
      );
      const ratio =
        data.ringColor && data.backgroundRgb
          ? contrastRatio(data.ringColor.rgb, data.backgroundRgb.rgb)
          : null;
      check(
        ratio !== null && ratio >= 3,
        `CSS --ring contrast against page background is ${ratio === null ? "unparseable" : ratio.toFixed(2) + ":1"} (ring=${JSON.stringify(data.ringColor)} bg=${JSON.stringify(data.backgroundRgb)})`,
      );
      return `input ring "${data.ringShadowColor} 3px"; --ring (${data.ringColor.rgb.join(",")}) on page background (${data.backgroundRgb.rgb.join(",")}) = ${ratio.toFixed(2)}:1`;
    });

    // ------------------------------------------------------------------
    // 3. Row actions, edit validation and Post create/delete
    // ------------------------------------------------------------------
    const stamp = Date.now().toString(36);
    const postTitle = `E2E Post ${stamp}`;

    await step("row actions: contextual accessible name + keyboard open/Escape/focus restore", async () => {
      const row = await rowFor(T.internalPost);
      const trigger = await rowActionTrigger(row, T.internalPost);
      await trigger.focus();
      check(
        await trigger.evaluate((element) => element === document.activeElement),
        "row action trigger did not receive focus",
      );
      await page.keyboard.press("Enter");
      const menu = page.getByRole("menu").first();
      await menu.waitFor({ state: "visible" });
      await page.getByRole("menuitem", { name: T.edit, exact: true }).waitFor({ state: "visible" });
      await page.getByRole("menuitem", { name: T.delete, exact: true }).waitFor({ state: "visible" });
      await page.keyboard.press("Escape");
      await menu.waitFor({ state: "hidden" });
      const restored = await trigger.evaluate((element) => element === document.activeElement);
      check(restored, "focus was not restored to the row action trigger after Escape");
      return `trigger name "${T.actionsFor} ${T.internalPost}"; Enter opens, Escape closes and restores focus`;
    });

    await step("edit validation: required Title, aria-invalid/describedby, Cancel keeps record", async () => {
      const row = await rowFor(T.internalPost);
      await openRowAction(row, T.edit, T.internalPost);
      await page.waitForURL((url) => new RegExp(`^${escapeRegex(adminPath)}/posts/[^/]+/edit$`).test(url.pathname));
      await page.getByRole("heading", { name: /Edit|Editar/ }).waitFor({ state: "visible" });
      const titleInput = page.getByLabel(T.title, { exact: true });
      await titleInput.waitFor({ state: "visible" });
      check((await titleInput.inputValue()) === T.internalPost, "edit form did not load the seeded title");
      const authorText = await page.locator("#author").innerText();
      check(authorText.includes(T.ana), `single relation field did not show ${T.ana}: ${authorText}`);
      await titleInput.fill("");
      await page.getByRole("button", { name: T.save, exact: true }).click();
      await page.locator("#title-error").waitFor({ state: "visible" });
      const errorText = (await page.locator("#title-error").textContent())?.trim() ?? "";
      check(errorText === T.required, `expected error "${T.required}", got "${errorText}"`);
      check(
        (await titleInput.getAttribute("aria-invalid")) === "true",
        "invalid Title input is missing aria-invalid=true",
      );
      check(
        (await titleInput.getAttribute("aria-describedby")) === "title-error",
        `invalid Title input aria-describedby is "${await titleInput.getAttribute("aria-describedby")}"`,
      );
      await page
        .waitForFunction(() => document.activeElement?.id === "title", null, { timeout: 1500 })
        .catch(() => {});
      const activeId = await page.evaluate(() => document.activeElement?.id ?? "");
      if (activeId !== "title") {
        observe(
          currentStep,
          `validation error is associated (aria-invalid/aria-describedby) but focus stays on #${activeId || "(none)"} instead of #title`,
        );
      }
      await screenshot("03-validation-errors");
      await page.getByRole("link", { name: T.cancel, exact: true }).click();
      await page.waitForURL((url) => url.pathname === `${adminPath}/posts`);
      await rowFor(T.internalPost);
      return `required Title error associated via aria; Cancel kept record${activeId === "title" ? "; focus #title" : ""}`;
    });

    await step("create Post: required validation, author relation, save and delete", async () => {
      await page.locator(`a[href="${adminPath}/posts/create"]`).first().click();
      await page.waitForURL((url) => url.pathname === `${adminPath}/posts/create`);
      await page.getByRole("heading", { name: /Create|Crear/ }).waitFor({ state: "visible" });
      const titleInput = page.getByLabel(T.title, { exact: true });
      await titleInput.waitFor({ state: "visible" });
      await page.getByRole("button", { name: T.save, exact: true }).click();
      await page.locator("#title-error").waitFor({ state: "visible" });
      await page.locator("#author-error").waitFor({ state: "visible" });
      check(
        (await titleInput.getAttribute("aria-invalid")) === "true" &&
          (await titleInput.getAttribute("aria-describedby")) === "title-error",
        "Title error is not wired with aria-invalid/aria-describedby on create",
      );
      const authorTrigger = page.locator("#author");
      check(
        (await authorTrigger.getAttribute("aria-invalid")) === "true" &&
          (await authorTrigger.getAttribute("aria-describedby")) === "author-error",
        "Author relation error is not wired with aria-invalid/aria-describedby on create",
      );
      const titleError = (await page.locator("#title-error").textContent())?.trim() ?? "";
      const authorError = (await page.locator("#author-error").textContent())?.trim() ?? "";
      check(titleError === T.required, `create Title error "${titleError}" != "${T.required}"`);
      check(authorError === T.required, `create Author error "${authorError}" != "${T.required}"`);
      await page
        .waitForFunction(() => document.activeElement?.id === "title", null, { timeout: 1500 })
        .catch(() => {});
      const activeId = await page.evaluate(() => document.activeElement?.id ?? "");
      if (activeId !== "title") {
        observe(
          currentStep,
          `create validation hides required errors from focus: focus stays on #${activeId || "(none)"} instead of #title`,
        );
      }
      await titleInput.fill(postTitle);
      await authorTrigger.click();
      await page.getByRole("option", { name: T.ana, exact: true }).click();
      check(
        (await authorTrigger.innerText()).includes(T.ana),
        `relation select did not show ${T.ana}`,
      );
      await page.getByRole("button", { name: T.save, exact: true }).click();
      await page.waitForURL((url) => url.pathname === `${adminPath}/posts`);
      const createdRow = await rowFor(postTitle);
      await confirmDelete(createdRow, postTitle);
      await page.locator("tbody tr", { hasText: postTitle }).first().waitFor({ state: "detached" });
      await page.waitForURL((url) => url.pathname === `${adminPath}/posts`);
      return `required Title+Author errors associated via aria; created "${postTitle}" with ${T.ana} and deleted it`;
    });

    // ------------------------------------------------------------------
    // 4. Detail navigation
    // ------------------------------------------------------------------
    await step("detail: row menu → view detail → back to list", async () => {
      const row = await rowFor(T.welcomePost);
      await openRowAction(row, T.view, T.welcomePost);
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
    const labelName = `E2E Label ${stamp}`;
    const editedLabelName = `${labelName} edited`;

    await step("create validation: Label requires Name, aria-invalid/describedby", async () => {
      await openResource(T.labels, "labels");
      await page.getByRole("heading", { name: T.labels, level: 1 }).waitFor({ state: "visible" });
      await page.locator(`a[href="${adminPath}/labels/create"]`).first().click();
      await page.waitForURL((url) => url.pathname === `${adminPath}/labels/create`);
      await page.getByRole("heading", { name: /Create|Crear/ }).waitFor({ state: "visible" });
      const nameInput = page.getByLabel(T.name, { exact: true });
      await nameInput.waitFor({ state: "visible" });
      await page.getByRole("button", { name: T.save, exact: true }).click();
      await page.locator("#name-error").waitFor({ state: "visible" });
      check(
        (await nameInput.getAttribute("aria-invalid")) === "true" &&
          (await nameInput.getAttribute("aria-describedby")) === "name-error",
        "Name error is not wired with aria-invalid/aria-describedby",
      );
      const errorText = (await page.locator("#name-error").textContent())?.trim() ?? "";
      check(errorText === T.required, `Label Name error "${errorText}" != "${T.required}"`);
      await page
        .waitForFunction(() => document.activeElement?.id === "name", null, { timeout: 1500 })
        .catch(() => {});
      const activeId = await page.evaluate(() => document.activeElement?.id ?? "");
      if (activeId !== "name") {
        observe(
          currentStep,
          `Label required error is associated via aria but focus stays on #${activeId || "(none)"} instead of #name`,
        );
      }
      return `required Name error associated via aria${activeId === "name" ? "; focus #name" : ""}`;
    });

    await step("A9: PhoneField and ColorField accessible names (fixture probe)", async () => {
      const probe = await page.evaluate(() => {
        const colourLabels = Array.from(
          document.querySelectorAll("button[aria-label]"),
        )
          .map((element) => element.getAttribute("aria-label") ?? "")
          .filter((label) => /choose color|elegir color/i.test(label));
        const telInputs = document.querySelectorAll('input[type="tel"]').length;
        const groups = Array.from(document.querySelectorAll('[role="group"]')).map(
          (element) => ({
            labelledby: element.getAttribute("aria-labelledby"),
            label: element.getAttribute("aria-label"),
          }),
        );
        return { colourLabels, telInputs, groups };
      });
      if (probe.colourLabels.length === 0 && probe.telInputs === 0) {
        return {
          skip: "fixture exposes neither PhoneField nor ColorField (demo starter has no phone/color fields); names remain covered by SSR tests",
        };
      }
      if (probe.colourLabels.length > 0) {
        for (const label of probe.colourLabels) {
          check(
            /choose color:|elegir color:/i.test(label) &&
              label.split(":")[0].trim().length > 0,
            `ColorField trigger aria-label lacks the field name: "${label}"`,
          );
        }
      }
      if (probe.telInputs > 0) {
        const namedPhoneGroup = probe.groups.some(
          (group) =>
            Boolean(group.labelledby) ||
            Boolean(group.label && !/multiple selection|selección múltiple/i.test(group.label)),
        );
        check(namedPhoneGroup, "PhoneField tel input present but no named field group");
      }
      return `ColorField triggers: ${probe.colourLabels.join(" | ") || "none"}; tel inputs: ${probe.telInputs}`;
    });

    await step("relation multi-select: create Label with users, edit and delete", async () => {
      await page.getByLabel(T.name, { exact: true }).fill(labelName);
      const group = page.getByRole("group", { name: T.users });
      await group.waitFor({ state: "visible" });
      const groupMeta = await group.evaluate((element) => ({
        labelledby: element.getAttribute("aria-labelledby"),
        label: element.getAttribute("aria-label"),
      }));
      check(
        Boolean(groupMeta.labelledby) || groupMeta.label === T.users,
        `Label users group is not named by the field label: ${JSON.stringify(groupMeta)}`,
      );
      const genericGroups = await page
        .getByRole("group", { name: T.multipleSelection })
        .count();
      check(
        genericGroups === 0,
        'Label users group still exposes the generic "Multiple selection" name',
      );
      const checkbox = group.getByRole("checkbox", { name: T.ana });
      await checkbox.check();
      check(await checkbox.isChecked(), "multi-select checkbox did not become checked");
      await page.getByRole("button", { name: T.save, exact: true }).click();
      await page.waitForURL((url) => url.pathname === `${adminPath}/labels`);
      await rowFor(labelName);
      let row = await rowFor(labelName);
      await openRowAction(row, T.edit, labelName);
      await page.waitForURL((url) => new RegExp(`^${escapeRegex(adminPath)}/labels/[^/]+/edit$`).test(url.pathname));
      const editGroup = page.getByRole("group", { name: T.users });
      check(
        await editGroup.getByRole("checkbox", { name: T.ana }).isChecked(),
        "edit form did not preserve the saved relation selection",
      );
      await page.getByLabel(T.name, { exact: true }).fill(editedLabelName);
      await page.getByRole("button", { name: T.save, exact: true }).click();
      await page.waitForURL((url) => url.pathname === `${adminPath}/labels`);
      await rowFor(editedLabelName);
      row = await rowFor(editedLabelName);
      return `users group named "${T.users}" (labelledby=${groupMeta.labelledby ?? "none"}); created, edited and ready to delete "${editedLabelName}"`;
    });

    await step("dialog: delete alertdialog traps focus, Escape cancels, confirm deletes", async () => {
      let row = await rowFor(editedLabelName);
      await openRowAction(row, T.delete, editedLabelName);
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
      await openRowAction(row, T.delete, editedLabelName);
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
      await openRowAction(row, T.view, T.gamma);
      await page.waitForURL((url) => new RegExp(`^${escapeRegex(adminPath)}/labels/[^/]+$`).test(url.pathname));
      await page.getByRole("heading", { name: T.labels, level: 1 }).waitFor({ state: "visible" });
      await page.getByText(T.recordDetail, { exact: true }).waitFor({ state: "visible" });
      const usersSection = page
        .locator("section")
        .filter({ has: page.getByRole("heading", { name: T.users, level: 2 }) })
        .first();
      await usersSection.waitFor({ state: "visible" });
      await usersSection.getByText(T.relationKindM2M, { exact: true }).waitFor({ state: "visible" });
      await usersSection.getByRole("link", { name: T.createRelated, exact: true }).waitFor({ state: "visible" });
      const select = usersSection.getByRole("combobox", { name: T.selectRelated });
      const picker = (await select.count())
        ? select.first()
        : usersSection.locator("select").first();
      await picker.waitFor({ state: "visible" });
      const placeholder = ((await picker.locator("option").first().textContent()) ?? "").trim();
      check(
        placeholder === T.selectPlaceholder,
        `expected relation placeholder "${T.selectPlaceholder}", got "${placeholder}"`,
      );
      await picker.selectOption({ label: T.ana });
      await usersSection.getByRole("button", { name: T.attach, exact: true }).click();
      const anaRow = usersSection.locator("tbody tr", { hasText: T.ana }).first();
      await anaRow.waitFor({ state: "visible" });
      const detachButton = anaRow.getByRole("button", {
        name: `${T.detach} ${T.ana}`,
        exact: true,
      }).first();
      await detachButton.waitFor({ state: "visible" });
      const editLink = anaRow.getByRole("link", {
        name: `${T.edit} ${T.ana}`,
        exact: true,
      }).first();
      await editLink.waitFor({ state: "visible" });
      await detachButton.click();
      await anaRow.waitFor({ state: "detached" });
      await page.getByRole("link", { name: T.back, exact: true }).click();
      await page.waitForURL((url) => url.pathname === `${adminPath}/labels`);
      await rowFor(T.gamma);
      return `localized m2m labels; contextual buttons "${T.detach} ${T.ana}"/"${T.edit} ${T.ana}"; attached and detached`;
    });

    // ------------------------------------------------------------------
    // 7. User detail: relation manager visibility, RelationEditor probe and
    //    attach/detach on a scoped parent.
    // ------------------------------------------------------------------
    await step("relation managers: user detail renders related Posts and Labels tables", async () => {
      await openResource(T.users, "users");
      await page.getByRole("heading", { name: T.users, level: 1 }).waitFor({ state: "visible" });
      const row = await rowFor(T.ana);
      await openRowAction(row, T.view, T.ana);
      await page.waitForURL((url) => new RegExp(`^${escapeRegex(adminPath)}/users/[^/]+$`).test(url.pathname));
      await page.getByRole("heading", { name: T.users, level: 1 }).waitFor({ state: "visible" });
      const postsSection = page
        .locator("section")
        .filter({ has: page.getByRole("heading", { name: T.posts, level: 2 }) })
        .first();
      await postsSection.waitFor({ state: "visible" });
      await postsSection.getByText(T.relationKindO2M, { exact: true }).waitFor({ state: "visible" });
      const labelsSection = page
        .locator("section")
        .filter({ has: page.getByRole("heading", { name: T.labels, level: 2 }) })
        .first();
      await labelsSection.waitFor({ state: "visible" });
      await labelsSection.getByText(T.relationKindM2M, { exact: true }).waitFor({ state: "visible" });
      await labelsSection.locator("tbody tr").first().waitFor({ state: "visible" });
      const sections = await page.evaluate(() =>
        Array.from(
          document.querySelectorAll('section[aria-labelledby^="relation-manager-"]'),
        ).map((section) => {
          const labelledby = section.getAttribute("aria-labelledby");
          const heading = labelledby ? document.getElementById(labelledby) : null;
          const caption = section.querySelector("table caption");
          return {
            labelledby,
            headingId: heading?.id ?? null,
            headingText: (heading?.textContent ?? "").trim(),
            caption: caption ? (caption.textContent ?? "").trim() : null,
            headers: Array.from(section.querySelectorAll("table thead th")).map(
              (th) => ({
                text: (th.textContent ?? "").trim(),
                scope: th.getAttribute("scope"),
              }),
            ),
          };
        }),
      );
      check(sections.length >= 2, `expected at least 2 RelationManager sections, got ${sections.length}`);
      for (const section of sections) {
        check(
          Boolean(section.labelledby) && section.headingId === section.labelledby,
          `RelationManager section aria-labelledby does not resolve to its heading: ${JSON.stringify(section)}`,
        );
        check(
          Boolean(section.caption && section.caption.length > 0),
          `RelationManager "${section.headingText}" table has no non-empty caption`,
        );
        check(
          section.headers.length > 0 &&
            section.headers.every((header) => header.scope === "col"),
          `RelationManager "${section.headingText}" headers without scope=col: ${JSON.stringify(section.headers)}`,
        );
      }
      const summary = sections
        .map(
          (section) =>
            `"${section.headingText}" labelledby=${section.labelledby} caption="${section.caption}" (${section.headers.length} th)`,
        )
        .join("; ");
      return `Posts (one-to-many) and Labels (many-to-many) relation managers visible and localized; A6 ${summary}`;
    });

    await step("A7: RelationEditor aria-expanded/controls, focus and AlertDialog confirmation", async () => {
      const editors = page.locator(
        'section[aria-labelledby^="relation-"]:not([aria-labelledby^="relation-manager-"])',
      );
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
      const headingText = (
        await page.locator(`[id="${headingId}"]`).first().textContent()
      )?.trim() ?? "";
      check(headingText.length > 0, "RelationEditor heading is empty");
      const listItem = editor.locator("ul > li").first();
      if ((await listItem.count()) === 0) {
        return {
          skip: `RelationEditor "${headingText}" has no rows to exercise inline edit or delete`,
        };
      }
      await listItem.waitFor({ state: "visible" });
      const editButton = listItem.locator("button[aria-expanded]").first();
      await editButton.waitFor({ state: "visible" });
      check(
        (await editButton.getAttribute("aria-expanded")) === "false",
        "RelationEditor edit trigger starts with aria-expanded != false",
      );
      const controlsId = await editButton.getAttribute("aria-controls");
      check(Boolean(controlsId), "RelationEditor edit trigger has no aria-controls");
      const editLabel = await editButton.getAttribute("aria-label");
      check(Boolean(editLabel), "RelationEditor edit trigger has no accessible label");
      await editButton.click();
      await page.waitForFunction(
        (id) => {
          const form = document.getElementById(id);
          return Boolean(form && form.offsetParent !== null);
        },
        controlsId,
        { timeout },
      );
      check(
        (await editButton.getAttribute("aria-expanded")) === "true",
        "RelationEditor edit trigger aria-expanded did not become true",
      );
      const focusInForm = await page.evaluate((id) => {
        const form = document.getElementById(id);
        return Boolean(
          form && document.activeElement && form.contains(document.activeElement),
        );
      }, controlsId);
      check(
        focusInForm,
        `opening RelationEditor inline edit did not move focus into #${controlsId}`,
      );
      const form = page.locator(`[id="${controlsId}"]`).first();
      await form
        .getByRole("button", { name: T.relationCancel, exact: true })
        .click();
      await page.waitForFunction(
        (id) => !document.getElementById(id),
        controlsId,
        { timeout },
      );
      await page
        .waitForFunction(
          (label) => document.activeElement?.getAttribute("aria-label") === label,
          editLabel,
          { timeout: 3000 },
        )
        .catch(() => {});
      check(
        (await editButton.getAttribute("aria-expanded")) === "false",
        "RelationEditor edit trigger aria-expanded did not return to false",
      );
      const focusRestored = await page.evaluate(
        (label) => document.activeElement?.getAttribute("aria-label") === label,
        editLabel,
      );
      check(focusRestored, "closing RelationEditor inline edit did not restore focus to Edit");

      const deleteButton = listItem
        .getByRole("button", {
          name: new RegExp(`^${escapeRegex(T.relationDelete)}\\s`),
        })
        .first();
      let dialogDetail = "delete trigger not exposed";
      if ((await deleteButton.count()) > 0) {
        await deleteButton.click();
        const dialog = page.getByRole("alertdialog");
        await dialog.waitFor({ state: "visible" });
        await dialog
          .getByRole("heading", { name: T.deleteTitle })
          .waitFor({ state: "visible" });
        await dialog
          .getByText(T.relationDeleteConfirm, { exact: true })
          .waitFor({ state: "visible" });
        const inside = await page.evaluate(() =>
          Boolean(document.activeElement?.closest('[role="alertdialog"]')),
        );
        check(inside, "focus is not inside the RelationEditor alert dialog when it opens");
        await page.keyboard.press("Tab");
        const stillInside = await page.evaluate(() =>
          Boolean(document.activeElement?.closest('[role="alertdialog"]')),
        );
        check(stillInside, "focus escaped the RelationEditor alert dialog after Tab");
        await page.keyboard.press("Escape");
        await dialog.waitFor({ state: "hidden" });
        dialogDetail = "delete AlertDialog title/description/focus/Escape verified";
      }
      return `RelationEditor "${headingText}" (${count} section(s)); aria-expanded false→true→false, aria-controls #${controlsId}, focus in form and restored to Edit; ${dialogDetail}`;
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
        const toastText = await page
          .locator("[data-sonner-toast]")
          .allInnerTexts()
          .catch(() => []);
        const bodyText = await page.locator("body").innerText();
        const reason = toastText.length
          ? `toast: ${toastText.join(" | ")}`
          : bodyText.includes("Could not save the record.") ||
              bodyText.includes("No se pudo guardar")
            ? `UI error text present`
            : "no row appeared after clicking Attach";
        throw new Error(
          `relation manager Attach did not attach ${T.gamma} to the scoped parent: ${reason}`,
        );
      }
      const detachButton = gammaRow.getByRole("button", {
        name: `${T.detach} ${T.gamma}`,
        exact: true,
      }).first();
      await detachButton.waitFor({ state: "visible" });
      await detachButton.click();
      await gammaRow.waitFor({ state: "detached" });
      return `Gamma attached to Ana and detached (button "${T.detach} ${T.gamma}")`;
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
    // 9. Theme and language probes
    // ------------------------------------------------------------------
    await step("theme switch: initial state, toggle, cookie persistence and reload", async () => {
      const buttonName = new RegExp(`^${escapeRegex(T.changeTheme)}:`);
      const themeButton = () => page.getByRole("button", { name: buttonName }).first();
      if ((await themeButton().count()) === 0) {
        return {
          skip: "target exposes no theme toggle (panel.theme.toggle false in this app)",
        };
      }
      const initial = await page.evaluate(() =>
        document.documentElement.classList.contains("dark") ? "dark" : "light",
      );
      if (expectedTheme) {
        check(
          initial === expectedTheme,
          `expected theme switch step to start in ${expectedTheme}, got ${initial}`,
        );
      }
      const initialLabel = initial === "dark" ? T.themeDark : T.themeLight;
      const initialAria = await themeButton().getAttribute("aria-label");
      check(
        initialAria === `${T.changeTheme}: ${initialLabel}`,
        `expected theme button aria-label "${T.changeTheme}: ${initialLabel}", got "${initialAria}"`,
      );
      const target = initial === "dark" ? "light" : "dark";
      const targetLabel = target === "dark" ? T.themeDark : T.themeLight;

      await themeButton().click();
      const menu = page.getByRole("menu").first();
      await menu.waitFor({ state: "visible" });
      await menu.getByText(T.theme, { exact: true }).waitFor({ state: "visible" });
      for (const optionLabel of [T.themeSystem, T.themeLight, T.themeDark]) {
        await page
          .getByRole("menuitem", { name: optionLabel, exact: true })
          .first()
          .waitFor({ state: "visible" });
      }
      await page
        .getByRole("menuitem", { name: targetLabel, exact: true })
        .first()
        .click();
      await waitForTheme(target);
      const cookieAfterToggle = (await context.cookies(baseUrl)).find(
        (cookie) => cookie.name === "dashild_theme",
      )?.value;
      check(
        cookieAfterToggle === target,
        `expected dashild_theme cookie ${target} after toggle, got "${cookieAfterToggle}"`,
      );

      await page.reload({ waitUntil: "domcontentloaded" });
      await page.getByRole("heading", { name: T.posts, level: 1 }).waitFor({ state: "visible" });
      await waitForTheme(target);
      const persistedAria = await themeButton().getAttribute("aria-label");
      check(
        persistedAria === `${T.changeTheme}: ${targetLabel}`,
        `theme button did not show ${targetLabel} after reload: "${persistedAria}"`,
      );

      await themeButton().click();
      await page
        .getByRole("menuitem", { name: initialLabel, exact: true })
        .first()
        .waitFor({ state: "visible" });
      await page
        .getByRole("menuitem", { name: initialLabel, exact: true })
        .first()
        .click();
      await waitForTheme(initial);
      const cookieRestored = (await context.cookies(baseUrl)).find(
        (cookie) => cookie.name === "dashild_theme",
      )?.value;
      check(
        cookieRestored === initial,
        `expected dashild_theme cookie ${initial} after restoring theme, got "${cookieRestored}"`,
      );
      await page.reload({ waitUntil: "domcontentloaded" });
      await page.getByRole("heading", { name: T.posts, level: 1 }).waitFor({ state: "visible" });
      await waitForTheme(initial);
      return `initial ${initial} → ${target} persisted across reload (cookie) → restored ${initial}`;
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
          skip: "target exposes no runtime language control (scaffolded panel fixes panel.locale; EN/ES localized UI is covered by separate generated apps and the --locale flag)",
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
      const mobileDialog = page.getByRole("dialog", { name: T.sidebar }).first();
      await mobileDialog.waitFor({ state: "visible" });
      const sheetDescription = mobileDialog
        .getByText(T.sidebarDescription, { exact: true })
        .first();
      await sheetDescription.waitFor({ state: "attached" });
      const sheetClose = mobileDialog.locator('[data-slot="sheet-close"]').first();
      await sheetClose.waitFor({ state: "attached" });
      const sheetCloseLabel = ((await sheetClose.textContent()) ?? "").trim();
      check(
        sheetCloseLabel === T.close,
        `expected localized sheet close label "${T.close}", got "${sheetCloseLabel}"`,
      );
      const mobileNav = page.getByRole("navigation", { name: T.navigation }).first();
      await mobileNav.waitFor({ state: "visible" });
      await screenshot("07-mobile-nav");
      await page.keyboard.press("Escape");
      await mobileNav.waitFor({ state: "hidden" });
      await page.setViewportSize({ width: 1280, height: 900 });
      return `no horizontal overflow at 375px (scrollWidth=${metrics.documentScrollWidth}); mobile dialog "${T.sidebar}" description/close localized; opens/closes`;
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
