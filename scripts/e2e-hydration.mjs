#!/usr/bin/env node
/**
 * Browser E2E regression for pre-hydration form safety.
 *
 * Reproduces the original RC.2 defect (typing/clearing before hydration being
 * reverted, submit clicks doing a native GET/leaking values into the URL) and
 * verifies the RC.3 form gate: controls disabled and announced until React
 * hydrates, then fully operable with values/payloads persisted.
 *
 * It uses Playwright Chromium with CPU throttling 4x and delayed JS chunks,
 * real mouse/keyboard interactions, creation and edition flows, a PageForm
 * fixture, a custom action form fixture, and generated auth forms.
 *
 * Usage:
 *   node scripts/e2e-hydration.mjs --scaffold
 *   node scripts/e2e-hydration.mjs --app-dir /path/to/built/app-with-fixtures
 *   node scripts/e2e-hydration.mjs --base-url http://localhost:3000
 */
import { spawn, spawnSync } from "node:child_process";
import {
  closeSync,
  existsSync,
  mkdirSync,
  openSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { delimiter, dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const DEFAULT_WORKDIR = "/mnt/MAC/.tmp-rc3";

function parseArgs(argv) {
  const parsed = {};
  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    if (!arg.startsWith("--")) continue;
    const [key, inline] = arg.slice(2).split("=", 2);
    if (["help", "scaffold", "keep-app"].includes(key)) {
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

const USAGE = `Usage: node scripts/e2e-hydration.mjs [options]

Target (choose one):
  --scaffold                Scaffold demo app in --workdir, inject fixtures, build and start
  --app-dir <dir>           Start an already built app with fixtures
  --base-url <url>          Use a running app (without fixtures, PageForm/action checks are skipped)

Options:
  --workdir <dir>           Temp dir for --scaffold (default: ${DEFAULT_WORKDIR})
  --packages-from <dir>     Local tarballs for --scaffold (default: ./artifacts)
  --port <port>             Port (default: 3000)
  --keep-app                Keep the scaffolded app directory
  --help                    Show this help
`;

function sleep(ms) {
  return new Promise((resolveSleep) => setTimeout(resolveSleep, ms));
}

function check(condition, message) {
  if (!condition) throw new Error(message);
}

function runLogged(command, args, cwd, env, logPath, label) {
  const printable = [command, ...args].join(" ");
  const started = Date.now();
  writeFileSync(logPath, `\n$ ${printable}\n`, { flag: "a" });
  const result = spawnSync(command, args, {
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
      `${label} failed (exit ${result.status}). Log: ${logPath}\n${(readFileSync(logPath, "utf8").split("\n").slice(-25)).join("\n")}`,
    );
  }
}

function injectFixtures(appDir) {
  const actionsDir = join(appDir, "src", "dashild", "actions");
  mkdirSync(actionsDir, { recursive: true });
  writeFileSync(
    join(actionsDir, "hydration-fixture.ts"),
    `"use server";

import { revalidatePath } from "next/cache";

import { prisma } from "../../lib/prisma";

export async function saveHydrationFixture(formData: FormData) {
  const title = String(formData.get("title") ?? "").trim();
  const status = String(formData.get("status") ?? "");
  if (!title) {
    return { ok: false, fieldErrors: { title: ["Title is required."] } };
  }
  await prisma.label.upsert({
    where: { name: title },
    update: {},
    create: { name: title },
  });
  revalidatePath("/admin/hydration-page");
  return { ok: true, message: \`Hydration fixture saved (\${status})\` };
}
`,
  );
  writeFileSync(
    join(appDir, "src", "dashild", "fixtures.ts"),
    `import { defineFormPage } from "@dashild/admin";

import { saveHydrationFixture } from "./actions/hydration-fixture";

export const hydrationPage = defineFormPage({
  slug: "hydration-page",
  label: "Hydration page",
  icon: "settings",
  fields: [
    { field: "title", type: "text", label: "Title", rules: { required: true } },
    { field: "note", type: "textarea", label: "Note" },
    { field: "status", type: "select", label: "Status", options: ["draft", "published"] },
  ],
  action: saveHydrationFixture,
  load: async () => ({ title: "", note: "", status: "" }),
});
`,
  );

  const panelPath = join(appDir, "src", "dashild", "panel.ts");
  let panel = readFileSync(panelPath, "utf8");
  panel = panel.replace(
    'import { labelResource } from "./resources/label";',
    'import { labelResource } from "./resources/label";\nimport { hydrationPage } from "./fixtures";',
  );
  panel = panel.replace(
    "  widgets: [",
    "  pages: [hydrationPage],\n  widgets: [",
  );
  if (!panel.includes("hydrationPage")) {
    throw new Error("Could not patch panel.ts with hydration fixture page");
  }
  writeFileSync(panelPath, panel);

  const postPath = join(appDir, "src", "dashild", "resources", "post.ts");
  let post = readFileSync(postPath, "utf8");
  post = post.replace(
    "  table: {\n    searchable: [\"title\"],",
    `  table: {
    actions: [
      { name: "create", placement: "header" },
      { name: "view", placement: "row" },
      { name: "edit", placement: "row" },
      { name: "delete", placement: "row" },
      {
        name: "hydrationNote",
        label: "Hydration note",
        placement: "row",
        requires: "hydrationNote",
        form: [
          { field: "note", type: "text", label: "Note", rules: { required: true } },
        ],
      },
    ],
    searchable: ["title"],`,
  );
  if (!post.includes("hydrationNote")) {
    throw new Error("Could not patch post.ts with hydration action fixture");
  }
  writeFileSync(postPath, post);

  const policiesPath = join(appDir, "src", "dashild", "policies.ts");
  let policies = readFileSync(policiesPath, "utf8");
  policies = policies.replace(
    "        delete: () => true,\n      },\n    },\n    Label: {",
    "        delete: () => true,\n        hydrationNote: () => true,\n      },\n    },\n    Label: {",
  );
  if (!policies.includes("hydrationNote")) {
    throw new Error("Could not patch policies.ts with hydrationNote policy");
  }
  writeFileSync(policiesPath, policies);

  const actionsPath = join(appDir, "src", "dashild", "actions", "index.ts");
  let actions = readFileSync(actionsPath, "utf8");
  actions = actions.replace(
    "> = {};",
    `> = {
  Post: {
    hydrationNote: async () => ({ ok: true, message: "Hydration action saved" }),
  },
};`,
  );
  if (!actions.includes("hydrationNote")) {
    throw new Error("Could not patch actions/index.ts with hydrationNote handler");
  }
  writeFileSync(actionsPath, actions);
}

function scaffoldApp({ workdir, packagesFrom, logPath }) {
  const localCli = join(root, "packages/create-dashild/dist/index.js");
  if (!existsSync(localCli)) {
    throw new Error("Local create-dashild build missing; run pnpm build first.");
  }
  const localTarball = join(
    packagesFrom,
    `create-dashild-${JSON.parse(readFileSync(join(root, "package.json"), "utf8")).version}.tgz`,
  );
  if (!existsSync(localTarball)) {
    throw new Error(`Missing tarball ${localTarball}; run pnpm pack:all first.`);
  }
  const appDir = join(workdir, "app-hydration");
  rmSync(appDir, { recursive: true, force: true });
  const env = {
    ...process.env,
    CI: "1",
    NEXT_TELEMETRY_DISABLED: "1",
    DASHILD_PACKAGES_FROM: resolve(packagesFrom),
    PATH: `${dirname(process.execPath)}${delimiter}${process.env.PATH ?? ""}`,
    npm_config_target: process.versions.node,
    npm_config_arch: process.arch,
  };
  console.log(`Scaffolding demo app in ${appDir}...`);
  runLogged(
    process.execPath,
    [
      localCli,
      "app-hydration",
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
  injectFixtures(appDir);
  runLogged("npm", ["run", "build"], appDir, env, logPath, "build");
  return appDir;
}

function startServer({ appDir, port, logPath }) {
  const baseUrl = `http://localhost:${port}`;
  const fd = openSync(logPath, "a");
  writeFileSync(logPath, `\n$ npm run start (PORT=${port})\n`, { flag: "a" });
  const child = spawn("npm", ["run", "start"], {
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
  return {
    baseUrl,
    child,
    async stop() {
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
    },
  };
}

async function waitForServer(url, child, timeoutMs = 60000) {
  const deadline = Date.now() + timeoutMs;
  let last = "no response";
  while (Date.now() < deadline) {
    if (child.exitCode !== null) {
      throw new Error(`App server exited with code ${child.exitCode}`);
    }
    try {
      const response = await fetch(`${url}/login`, { redirect: "manual" });
      if (response.status < 500) return;
      last = `HTTP ${response.status}`;
    } catch (error) {
      last = error instanceof Error ? error.message : String(error);
    }
    await sleep(300);
  }
  throw new Error(`Timed out waiting for ${url} (${last})`);
}

function newTracker(page) {
  const state = {
    pageErrors: [],
    consoleErrors: [],
    navigations: [],
  };
  page.on("pageerror", (error) => state.pageErrors.push(error.message));
  page.on("console", (message) => {
    if (message.type() === "error") state.consoleErrors.push(message.text());
  });
  page.on("framenavigated", (frame) => {
    if (frame === page.mainFrame()) state.navigations.push(frame.url());
  });
  return state;
}

function assertClean(tracker, label) {
  check(
    tracker.pageErrors.length === 0,
    `${label}: page errors: ${tracker.pageErrors.join(" | ")}`,
  );
  check(
    tracker.consoleErrors.length === 0,
    `${label}: console errors: ${tracker.consoleErrors.join(" | ")}`,
  );
}

async function waitHydrated(page, selector = '[data-slot="form-gate"]') {
  await page.waitForFunction(
    (sel) => {
      const el = document.querySelector(sel);
      return el?.getAttribute("data-hydrated") === "true";
    },
    selector,
    { timeout: 25000 },
  );
}

async function gateState(page) {
  return page.evaluate(() => {
    const fieldset = document.querySelector('[data-slot="form-gate"]');
    const status = document.querySelector('[data-slot="form-status"]');
    const form = fieldset?.closest("form");
    const controls = Array.from(
      fieldset?.querySelectorAll("input, select, textarea, button") ?? [],
    );
    return {
      exists: Boolean(fieldset),
      disabled: fieldset?.disabled ?? false,
      hydrated: fieldset?.getAttribute("data-hydrated"),
      label: fieldset?.getAttribute("aria-label"),
      formMethod: form?.getAttribute("method"),
      fieldsetBusy: fieldset?.getAttribute("aria-busy"),
      statusRole: status?.getAttribute("role"),
      statusLive: status?.getAttribute("aria-live"),
      statusAtomic: status?.getAttribute("aria-atomic"),
      statusText: (status?.textContent ?? "").trim(),
      statusClass: status?.className ?? "",
      inert: Boolean(fieldset?.closest("[inert]")),
      ariaHidden: fieldset?.getAttribute("aria-hidden"),
      allControlsDisabled: controls.every((control) =>
        control.matches(":disabled"),
      ),
      controlCount: controls.length,
    };
  });
}

async function mouseClick(page, locator) {
  const box = await locator.boundingBox();
  check(Boolean(box), "element has no bounding box");
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
}

async function throttledContext(browser, storageState, { delayMs = 2000 } = {}) {
  const context = await browser.newContext({
    viewport: { width: 1280, height: 900 },
    locale: "en-US",
    ...(storageState ? { storageState } : {}),
  });
  const page = await context.newPage();
  const tracker = newTracker(page);
  const cdp = await context.newCDPSession(page);
  await cdp.send("Emulation.setCPUThrottlingRate", { rate: 4 });
  await context.route("**/_next/static/chunks/**", async (route) => {
    await sleep(delayMs);
    await route.continue();
  });
  return { context, page, tracker };
}

async function normalContext(browser, storageState) {
  const context = await browser.newContext({
    viewport: { width: 1280, height: 900 },
    locale: "en-US",
    ...(storageState ? { storageState } : {}),
  });
  const page = await context.newPage();
  const tracker = newTracker(page);
  return { context, page, tracker };
}

async function signInNormal(page, baseUrl) {
  await page.goto(`${baseUrl}/login`, { waitUntil: "domcontentloaded" });
  await waitHydrated(page);
  await page.getByLabel("Email", { exact: true }).fill("ana@acme.test");
  await page.getByLabel("Password", { exact: true }).fill("dashild123");
  await page.getByRole("button", { name: "Sign in" }).click();
  await page.waitForURL(/\/admin$/, { timeout: 20000 });
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  if (args.help) {
    process.stdout.write(USAGE);
    return;
  }
  const targets = [
    args.scaffold ? "scaffold" : null,
    args["app-dir"] ? "app-dir" : null,
    args["base-url"] ? "base-url" : null,
  ].filter(Boolean);
  if (targets.length !== 1) {
    throw new Error(`Choose exactly one target. Received: ${targets.join(", ") || "none"}`);
  }
  const workdir = resolve(String(args.workdir ?? DEFAULT_WORKDIR));
  mkdirSync(workdir, { recursive: true });
  const logPath = join(workdir, "e2e-hydration-server.log");
  const port = Number(args.port ?? 3000);
  let server = null;
  let browser = null;
  let appDir = null;
  const results = [];
  const runStep = async (name, fn) => {
    const started = Date.now();
    try {
      const detail = await fn();
      results.push({ name, status: "passed", durationMs: Date.now() - started, detail });
      console.log(`PASS  ${name}${detail ? ` — ${detail}` : ""}`);
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      results.push({ name, status: "failed", durationMs: Date.now() - started, error: message });
      console.error(`FAIL  ${name}: ${message}`);
      throw error;
    }
  };

  try {
    let baseUrl;
    if (targets[0] === "base-url") {
      baseUrl = String(args["base-url"]).replace(/\/+$/, "");
    } else {
      if (targets[0] === "scaffold") {
        const packagesFrom = resolve(
          typeof args["packages-from"] === "string"
            ? args["packages-from"]
            : join(root, "artifacts"),
        );
        appDir = scaffoldApp({ workdir, packagesFrom, logPath });
      } else {
        appDir = resolve(String(args["app-dir"]));
      }
      server = startServer({ appDir, port, logPath });
      baseUrl = server.baseUrl;
      await waitForServer(baseUrl, server.child);
    }
    const hasFixtures = targets[0] !== "base-url";
    browser = await chromium.launch({ headless: true });

    // 1. Auth: pre-hydration cannot type/submit/leak credentials, post works.
    await runStep("auth: login pre-hydration gate and post-hydration sign in", async () => {
      const { context, page, tracker } = await throttledContext(browser, null, { delayMs: 1800 });
      await page.goto(`${baseUrl}/login`, { waitUntil: "commit" });
      await page.waitForSelector("#email");
      const pre = await gateState(page);
      check(pre.exists && pre.disabled, "login fieldset must start disabled");
      check(pre.label === "Form", "login fieldset must have accessible name");
      check(pre.hydrated === "false", "login gate must start unhydrated");
      check(pre.formMethod === "post", "login form must use method=post");
      check(pre.fieldsetBusy === "true", "login fieldset must be aria-busy pre-hydration");
      check(pre.statusRole === "status", "login status must use role=status");
      check(pre.statusText === "Preparing form…", `unexpected login status: ${pre.statusText}`);
      check(pre.allControlsDisabled, "all login controls must be disabled pre-hydration");
      check(!pre.inert && pre.ariaHidden === null, "login fieldset must not use inert/aria-hidden");
      check(
        await page.locator("#email").evaluate((el) => el.matches(":disabled")),
        "email must match :disabled before hydration",
      );
      await mouseClick(page, page.locator("#email"));
      await page.keyboard.type("leak@example.test");
      await mouseClick(page, page.locator("#password"));
      await page.keyboard.type("leaked-password");
      await page.keyboard.press("Enter");
      await mouseClick(page, page.getByRole("button", { name: "Sign in" }));
      await sleep(400);
      check(new URL(page.url()).pathname === "/login", "pre-hydration login navigated");
      check(new URL(page.url()).search === "", `pre-hydration login leaked query: ${page.url()}`);
      check((await page.locator("#email").inputValue()) === "", "pre-hydration input was accepted");
      check(
        (await page.locator("#password").inputValue()) === "",
        "pre-hydration password was accepted",
      );
      await waitHydrated(page);
      const post = await gateState(page);
      check(post.hydrated === "true" && !post.disabled, "login gate did not unlock");
      check(post.fieldsetBusy === null, "login fieldset kept aria-busy after hydration");
      check(post.statusText === "Form ready", `unexpected ready status: ${post.statusText}`);
      check(post.statusClass.includes("sr-only"), "ready status should be sr-only");
      check(!post.allControlsDisabled, "login controls stayed disabled after hydration");
      await page.getByLabel("Email", { exact: true }).fill("ana@acme.test");
      await page.getByLabel("Password", { exact: true }).fill("dashild123");
      await page.getByRole("button", { name: "Sign in" }).click();
      await page.waitForURL(/\/admin$/, { timeout: 20000 });
      const storage = await context.storageState();
      assertClean(tracker, "login");
      await context.close();
      return "blocked early typing/submit, no query leak, signed in after hydration";
    });

    // Get storage state for the rest of the suite.
    const loginContext = await normalContext(browser, null);
    await signInNormal(loginContext.page, baseUrl);
    const storageState = await loginContext.context.storageState();
    check(loginContext.tracker.pageErrors.length === 0, "normal login page errors");
    await loginContext.context.close();

    await runStep("auth: signup/forgot/reset keep pre-hydration URL clean", async () => {
      const cases = [
        {
          path: "/signup",
          selector: "#name",
          type: [["#name", "Early User"], ["#email", "early@example.test"], ["#password", "secret123"], ["#confirmPassword", "secret123"]],
          submit: "Create account",
        },
        {
          path: "/forgot-password",
          selector: "#email",
          type: [["#email", "early@example.test"]],
          submit: "Send reset link",
        },
        {
          path: "/reset-password?token=fixture-token",
          selector: "#password",
          type: [["#password", "secret123"], ["#confirmPassword", "secret123"]],
          submit: "Set new password",
        },
      ];
      for (const testCase of cases) {
        const { context, page, tracker } = await throttledContext(browser, null, { delayMs: 1500 });
        await page.goto(`${baseUrl}${testCase.path}`, { waitUntil: "commit" });
        await page.waitForSelector(testCase.selector);
        const pre = await gateState(page);
        check(pre.exists && pre.disabled, `${testCase.path}: gate missing/disabled`);
        check(pre.statusText === "Preparing form…", `${testCase.path}: status missing`);
        for (const [selector, value] of testCase.type) {
          await mouseClick(page, page.locator(selector));
          await page.keyboard.type(value);
          check((await page.locator(selector).inputValue()) === "", `${testCase.path}: pre-hydration input accepted`);
        }
        await page.keyboard.press("Enter");
        await mouseClick(page, page.getByRole("button", { name: testCase.submit }));
        await sleep(350);
        const url = new URL(page.url());
        const expectedPath = new URL(`${baseUrl}${testCase.path}`);
        check(url.pathname === expectedPath.pathname, `${testCase.path}: pre-hydration navigation`);
        check(url.search === expectedPath.search, `${testCase.path}: query changed to ${url.search}`);
        await waitHydrated(page);
        check(
          await page.locator(testCase.selector).evaluate((el) => !el.matches(":disabled")),
          `${testCase.path}: field stayed disabled`,
        );
        assertClean(tracker, testCase.path);
        await context.close();
      }
      return "signup, forgot-password and reset-password pre-hydration submit blocked with no query leak";
    });

    // Discover edit URL and seed editable body through normal UI.
    let editUrl;
    const seedContext = await normalContext(browser, storageState);
    const seedPage = seedContext.page;
    await seedPage.goto(`${baseUrl}/admin/posts`, { waitUntil: "networkidle" });
    const welcomeRow = seedPage.locator("tbody tr").filter({ hasText: "Welcome to Dashild" }).first();
    await welcomeRow.waitFor({ state: "visible" });
    await welcomeRow.getByRole("button", { name: /Actions for/ }).click();
    await seedPage.getByRole("menuitem", { name: "Edit", exact: true }).click();
    await seedPage.waitForURL(/\/admin\/posts\/[^/]+\/edit$/);
    editUrl = seedPage.url();
    await waitHydrated(seedPage);
    await seedPage.getByLabel("Body", { exact: true }).fill("Texto original de prueba");
    await seedPage.getByRole("button", { name: "Save", exact: true }).click();
    await seedPage.waitForURL(/\/admin\/posts\?flash=saved$/);
    check(seedContext.tracker.pageErrors.length === 0, "seed edit page errors");
    await seedContext.context.close();

    await runStep("ResourceForm edit: early typing/deletion/submit blocked, then edit and clear persist", async () => {
      const { context, page, tracker } = await throttledContext(browser, storageState, { delayMs: 2200 });
      await page.goto(editUrl, { waitUntil: "commit" });
      await page.waitForSelector("#body");
      const pre = await gateState(page);
      check(pre.exists && pre.disabled, "edit fieldset must start disabled");
      check(pre.label === "Form", "edit fieldset must have accessible name");
      check(pre.hydrated === "false", "edit gate must start unhydrated");
      check(pre.statusText === "Preparing form…", `unexpected edit status: ${pre.statusText}`);
      check(pre.allControlsDisabled, "edit controls must be disabled pre-hydration");
      check((await page.locator("#body").inputValue()) === "Texto original de prueba", "stored body not rendered");
      await mouseClick(page, page.locator("#body"));
      await page.keyboard.press("Control+A");
      await page.keyboard.press("Delete");
      await page.keyboard.type("XYZ");
      check(
        (await page.locator("#body").inputValue()) === "Texto original de prueba",
        "pre-hydration typing modified a controlled field",
      );
      await mouseClick(page, page.getByRole("button", { name: "Save", exact: true }));
      await sleep(350);
      check(new URL(page.url()).pathname === new URL(editUrl).pathname, "pre-hydration save navigated");
      check(new URL(page.url()).search === "", "pre-hydration save added query params");
      const cancelLink = page.locator("form a[href=\"/admin/posts\"]").first();
      await cancelLink.focus();
      check(
        (await page.evaluate(() => document.activeElement?.textContent?.trim())) === "Cancel",
        "cancel link cannot be focused before hydration",
      );
      await waitHydrated(page);
      const post = await gateState(page);
      check(post.hydrated === "true" && !post.disabled, "edit gate did not unlock");
      check(post.fieldsetBusy === null, "edit fieldset kept aria-busy after hydration");
      check(post.statusText === "Form ready", `unexpected edit ready status: ${post.statusText}`);
      check(
        (await page.evaluate(() => document.activeElement?.textContent?.trim())) === "Cancel",
        "hydration stole focus from Cancel",
      );
      check(
        await page.locator("#body").evaluate((el) => !el.matches(":disabled")),
        "body stayed disabled after hydration",
      );
      await mouseClick(page, page.locator("#body"));
      await page.keyboard.press("Control+A");
      await page.keyboard.type("Nota actualizada");
      await page.getByRole("button", { name: "Save", exact: true }).click();
      await page.waitForURL(/\/admin\/posts\?flash=saved$/, { timeout: 20000 });
      assertClean(tracker, "edit");
      await context.close();

      // Reopen normal network: updated value persisted, clear and save.
      const normal = await normalContext(browser, storageState);
      await normal.page.goto(editUrl, { waitUntil: "domcontentloaded" });
      await waitHydrated(normal.page);
      check(
        (await normal.page.getByLabel("Body", { exact: true }).inputValue()) === "Nota actualizada",
        "edited body did not persist",
      );
      await mouseClick(normal.page, normal.page.locator("#body"));
      await normal.page.keyboard.press("Control+A");
      await normal.page.keyboard.press("Delete");
      await normal.page.getByRole("button", { name: "Save", exact: true }).click();
      await normal.page.waitForURL(/\/admin\/posts\?flash=saved$/, { timeout: 20000 });
      await normal.page.goto(editUrl, { waitUntil: "domcontentloaded" });
      await waitHydrated(normal.page);
      check(
        (await normal.page.getByLabel("Body", { exact: true }).inputValue()) === "",
        "cleared body did not persist",
      );
      await normal.context.close();
      return "pre-hydration blocked; post-hydration edit and clear persisted; no focus steal";
    });

    await runStep("ResourceForm create: pre-hydration submit blocked, values/false/empty persist", async () => {
      const title = `Hydration created ${Date.now()}`;
      const { context, page, tracker } = await throttledContext(browser, storageState, { delayMs: 2200 });
      await page.goto(`${baseUrl}/admin/posts/create`, { waitUntil: "commit" });
      await page.waitForSelector("#title");
      const pre = await gateState(page);
      check(pre.exists && pre.disabled && pre.statusText === "Preparing form…", "create gate missing");
      await mouseClick(page, page.locator("#title"));
      await page.keyboard.type("Early title");
      await mouseClick(page, page.getByRole("button", { name: "Save", exact: true }));
      await sleep(350);
      check(new URL(page.url()).pathname === "/admin/posts/create", "pre-hydration create navigated");
      check(new URL(page.url()).search === "", "pre-hydration create added query");
      check((await page.locator("#title").inputValue()) === "", "pre-hydration title accepted");
      await waitHydrated(page);
      await page.getByLabel("Title", { exact: true }).fill(title);
      await page.getByLabel("Body", { exact: true }).fill("");
      await page.locator("#author").click();
      await page.getByRole("option", { name: "Ana Torres" }).click();
      // Published defaults to false; leave it unchecked.
      await page.getByRole("button", { name: "Save", exact: true }).click();
      await page.waitForURL(/\/admin\/posts\?flash=saved$/, { timeout: 20000 });
      assertClean(tracker, "create");
      await context.close();

      // Verify persisted values and false/empty semantics on edit page.
      const normal = await normalContext(browser, storageState);
      await normal.page.goto(`${baseUrl}/admin/posts`, { waitUntil: "networkidle" });
      const createdRow = normal.page.locator("tbody tr").filter({ hasText: title }).first();
      await createdRow.waitFor({ state: "visible" });
      await createdRow.getByRole("button", { name: /Actions for/ }).click();
      await normal.page.getByRole("menuitem", { name: "Edit", exact: true }).click();
      await normal.page.waitForURL(/\/admin\/posts\/[^/]+\/edit$/);
      await waitHydrated(normal.page);
      check(
        (await normal.page.getByLabel("Title", { exact: true }).inputValue()) === title,
        "created title not persisted",
      );
      check(
        (await normal.page.getByLabel("Body", { exact: true }).inputValue()) === "",
        "created empty body not preserved",
      );
      const published = normal.page.locator("button#published");
      check(
        (await published.getAttribute("aria-checked")) === "false",
        "default false checkbox/switch did not persist as false",
      );
      await normal.context.close();
      return `created "${title}" with empty body and published=false; persisted`;
    });

    if (hasFixtures) {
      await runStep("PageForm fixture: pre-hydration blocked, post-hydration save persists", async () => {
        const labelName = `fixture-label-${Date.now()}`;
        const { context, page, tracker } = await throttledContext(browser, storageState, { delayMs: 2000 });
        await page.goto(`${baseUrl}/admin/hydration-page`, { waitUntil: "commit" });
        await page.waitForSelector("#page-title");
        const pre = await gateState(page);
        check(pre.exists && pre.disabled && pre.statusText === "Preparing form…", "PageForm gate missing");
        check(pre.label === "Form", "PageForm fieldset must have accessible name");
        check(pre.allControlsDisabled, "PageForm controls must be disabled pre-hydration");
        await mouseClick(page, page.locator("#page-title"));
        await page.keyboard.type("Early page title");
        await mouseClick(page, page.getByRole("button", { name: "Save", exact: true }));
        await sleep(350);
        check(new URL(page.url()).pathname === "/admin/hydration-page", "PageForm pre-submit navigated");
        check(new URL(page.url()).search === "", "PageForm pre-submit added query");
        check((await page.locator("#page-title").inputValue()) === "", "PageForm pre-hydration input accepted");
        await waitHydrated(page);
        await page.getByLabel("Title", { exact: true }).fill(labelName);
        await page.getByLabel("Note", { exact: true }).fill("page fixture note");
        await page.locator("#page-status").selectOption("published");
        await page.getByRole("button", { name: "Save", exact: true }).click();
        await page
          .getByText("Hydration fixture saved (published)")
          .waitFor({ state: "visible" });
        assertClean(tracker, "page-form");
        await context.close();

        const normal = await normalContext(browser, storageState);
        await normal.page.goto(`${baseUrl}/admin/labels`, { waitUntil: "networkidle" });
        await normal.page.locator("tbody tr").filter({ hasText: labelName }).first().waitFor({ state: "visible" });
        await normal.context.close();
        return `PageForm gated pre-hydration; saved "${labelName}" persisted in labels`;
      });

      await runStep("ActionForm fixture: action dialog remains operational after hydration", async () => {
        const { context, page, tracker } = await normalContext(browser, storageState);
        await page.goto(`${baseUrl}/admin/posts`, { waitUntil: "networkidle" });
        const row = page.locator("tbody tr").filter({ hasText: "Welcome to Dashild" }).first();
        await row.getByRole("button", { name: /Actions for/ }).click();
        await page.getByRole("menuitem", { name: "Hydration note", exact: true }).click();
        const dialog = page.getByRole("alertdialog");
        await dialog.waitFor({ state: "visible" });
        const dialogGate = dialog.locator('[data-slot="form-gate"]');
        check(
          (await dialogGate.getAttribute("data-hydrated")) === "true",
          "ActionForm gate should be hydrated inside an opened dialog",
        );
        check(
          await dialogGate.evaluate((el) => !el.disabled),
          "ActionForm fieldset should be enabled in an opened dialog",
        );
        const focusInsideDialog = await page.evaluate(
          () => Boolean(document.activeElement?.closest('[role="alertdialog"]')),
        );
        check(focusInsideDialog, "ActionForm dialog initial focus should stay inside the dialog");
        await dialog.getByLabel("Note", { exact: true }).fill("action note");
        await dialog.getByRole("button", { name: "Confirm", exact: true }).click();
        await page.getByText("Hydration action saved").waitFor({ state: "visible" });
        assertClean(tracker, "action-form");
        await context.close();
        return "ActionForm dialog opens after hydration and submits";
      });
    }

    // Normal-network regression: gate unlocks without throttling and edits work.
    await runStep("normal network regression: gate unlocks and edit saves", async () => {
      const { context, page, tracker } = await normalContext(browser, storageState);
      const started = Date.now();
      await page.goto(editUrl, { waitUntil: "domcontentloaded" });
      await waitHydrated(page);
      const elapsed = Date.now() - started;
      const state = await gateState(page);
      check(state.hydrated === "true" && !state.disabled, "normal gate did not unlock");
      check(
        await page.locator("#body").evaluate((el) => !el.matches(":disabled")),
        "normal edit field stayed disabled",
      );
      await page.getByLabel("Body", { exact: true }).fill("Normal network body");
      await page.getByRole("button", { name: "Save", exact: true }).click();
      await page.waitForURL(/\/admin\/posts\?flash=saved$/, { timeout: 20000 });
      assertClean(tracker, "normal-network");
      await context.close();
      return `gate unlocked in ${elapsed} ms on normal network; edit saved`;
    });

    const failed = results.filter((entry) => entry.status === "failed");
    console.log(
      `\nHydration E2E ${failed.length === 0 ? "passed" : "failed"}: ${results.length - failed.length}/${results.length} steps.`,
    );
    if (failed.length > 0) process.exitCode = 1;
  } finally {
    if (browser) await browser.close().catch(() => {});
    if (server) await server.stop();
    if (args.scaffold && !args["keep-app"] && appDir) {
      rmSync(appDir, { recursive: true, force: true });
    }
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
