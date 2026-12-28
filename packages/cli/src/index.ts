#!/usr/bin/env node
/**
 * Dashild CLI.
 *
 * The commands cover the install lifecycle: init, make:resource, make:widget,
 * doctor, ui:add and eject.
 */

import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, relative, resolve } from "node:path";

import type { ChartType, Locale, WidgetWidth } from "@dashild/core";
import { Command } from "commander";

import { formatDoctor, runDoctor } from "./doctor.js";
import { eject } from "./eject.js";
import { generateResourceFile } from "./generate.js";
import { makeAction } from "./make-action.js";
import { skillInstall, type SkillAgentOption } from "./skill-install.js";
import {
  DASHILD_PACKAGES,
  isUpgradeTag,
  upgrade,
  type UpgradeTag,
} from "./upgrade.js";
import { applyInit, formatInitPlan, planInit } from "./init.js";
import { cliMessage, resolveCliLocale } from "./messages.js";
import { findMetadata, readMetadata } from "./metadata.js";
import {
  resourceExportName,
  resourceFileName,
  widgetExportName,
  widgetFileName,
} from "./naming.js";
import { registerResource, registerWidget } from "./register.js";
import { formatUiRegistration, uiAdd, UI_TEMPLATES } from "./ui-add.js";
import {
  CHART_TYPE_LIST,
  WIDTH_LIST,
  generateWidgetFile,
  isChartType,
  isWidgetWidth,
  type WidgetKind,
} from "./widgets.js";

const pkg = JSON.parse(
  readFileSync(new URL("../package.json", import.meta.url), "utf8"),
) as { version: string };

interface MakeResourceOptions {
  cwd: string;
  metadata?: string;
  dir: string;
  dryRun?: boolean;
  register?: boolean;
}

interface MakeWidgetOptions {
  cwd: string;
  dir: string;
  stats?: boolean;
  info?: boolean;
  chart?: string | boolean;
  table?: boolean;
  width?: string;
  dryRun?: boolean;
  register?: boolean;
}

const program = new Command();

program
  .name("dashild")
  .description("The application admin layer for Next.js")
  .version(pkg.version)
  .option(
    "--lang <locale>",
    "output language: en or es",
    process.env.DASHILD_LANG,
  );

/** Resolved after `parse()`, so `--lang` and `DASHILD_LANG` are respected. */
const locale = (): Locale => resolveCliLocale(program.opts().lang);

const skill = program
  .command("skill")
  .description("Install the Dashild agent skill in a project");

skill
  .command("install")
  .description("Copy the skill and add a pointer to AGENTS.md")
  .option("--cwd <dir>", "project root", process.cwd())
  .option("--agent <agent>", "claude, opencode or both", "both")
  .action((options: { cwd: string; agent: string }) => {
    try {
      if (
        options.agent !== "claude" &&
        options.agent !== "opencode" &&
        options.agent !== "both"
      ) {
        throw new Error("Use --agent claude, opencode or both.");
      }

      const result = skillInstall({
        cwd: resolve(options.cwd),
        agent: options.agent as SkillAgentOption,
      });

      console.log("Installed the Dashild skill:");
      for (const file of result.files) console.log(`  ${file}`);
      console.log(`Updated ${result.agentsFile}.`);
      console.log(
        "Read it from your agent, or open SKILL.md. Verify with `dashild doctor` and `pnpm build`.",
      );
    } catch (error) {
      console.error(
        `dashild: ${error instanceof Error ? error.message : String(error)}`,
      );
      process.exitCode = 1;
    }
  });

program
  .command("make:resource <model>")
  .description("Write a resource file to src/dashild/resources/")
  .option("--cwd <dir>", "project root", process.cwd())
  .option("--metadata <path>", "path to dashild-metadata.json")
  .option("--dir <path>", "resources folder", "src/dashild/resources")
  .option(
    "--no-register",
    "do not add the resource to panel.ts and policies.ts",
  )
  .option("--dry-run", "print the file without writing it")
  .action((model: string, options: MakeResourceOptions) => {
    try {
      const activeLocale = locale();
      const cwd = resolve(options.cwd);
      const metadataPath = findMetadata(cwd, options.metadata, activeLocale);
      const metadata = readMetadata(metadataPath, activeLocale);

      const directory = resolve(cwd, options.dir);
      const target = resolve(directory, resourceFileName(model));

      const registerExisting = () => {
        const result = registerResource({
          panelPath: resolve(dirname(directory), "panel.ts"),
          policiesPath: resolve(dirname(directory), "policies.ts"),
          resourceFile: target,
          exportName: resourceExportName(model),
          model,
        });

        if (result.panelUpdated || result.policiesUpdated) {
          console.log(
            cliMessage(activeLocale, "resource.registered", { model }),
          );
        }

        for (const warning of result.warnings) {
          console.log(`dashild: ${warning}`);
        }
      };

      // Write-once: the resource belongs to the developer. Never regenerate.
      if (existsSync(target)) {
        console.log(
          cliMessage(activeLocale, "resource.exists", {
            path: relative(cwd, target),
          }),
        );
        if (options.register !== false && options.dryRun !== true) {
          registerExisting();
        }
        return;
      }

      const content = generateResourceFile(metadata, model, activeLocale);

      if (options.dryRun) {
        process.stdout.write(content);
        return;
      }

      mkdirSync(directory, { recursive: true });
      writeFileSync(target, content, "utf8");
      console.log(
        cliMessage(activeLocale, "resource.created", {
          path: relative(cwd, target),
        }),
      );

      if (options.register === false) {
        console.log(
          cliMessage(activeLocale, "resource.registerSkipped"),
        );
        return;
      }

      registerExisting();
    } catch (error) {
      console.error(
        `dashild: ${error instanceof Error ? error.message : String(error)}`,
      );
      process.exitCode = 1;
    }
  });

program
  .command("make:widget <name>")
  .description("Write a dashboard widget to src/dashild/widgets/")
  .option("--cwd <dir>", "project root", process.cwd())
  .option("--dir <path>", "widgets folder", "src/dashild/widgets")
  .option("--stats", "stats/info cards (default)")
  .option("--info", "alias for --stats")
  .option("--chart [type]", "chart widget (line, area, bar, pie, doughnut)")
  .option("--table", "table widget")
  .option("--width <width>", "full, half, third or two-thirds")
  .option("--no-register", "do not add the widget to panel.ts")
  .option("--dry-run", "print the file without writing it")
  .action((name: string, options: MakeWidgetOptions) => {
    try {
      const activeLocale = locale();
      const cwd = resolve(options.cwd);
      const selected = [
        options.stats || options.info ? "stats" : null,
        options.chart ? "chart" : null,
        options.table ? "table" : null,
      ].filter(Boolean);

      if (selected.length > 1) {
        throw new Error(
          cliMessage(activeLocale, "widget.typeConflict"),
        );
      }

      const kind = (selected[0] as WidgetKind | undefined) ?? "stats";
      let chart: ChartType | undefined;

      if (kind === "chart") {
        if (options.chart === true) {
          chart = "line";
        } else if (typeof options.chart === "string") {
          if (!isChartType(options.chart)) {
            throw new Error(
              cliMessage(activeLocale, "widget.invalidChart", {
                type: options.chart,
                types: CHART_TYPE_LIST.join(", "),
              }),
            );
          }
          chart = options.chart;
        } else {
          chart = "line";
        }
      }

      if (options.width && !isWidgetWidth(options.width)) {
        throw new Error(
          cliMessage(activeLocale, "widget.invalidWidth", {
            width: options.width,
            widths: WIDTH_LIST.join(", "),
          }),
        );
      }

      const directory = resolve(cwd, options.dir);
      const target = resolve(directory, widgetFileName(name));
      const exportName = widgetExportName(name);

      const registerExisting = () => {
        const result = registerWidget({
          panelPath: resolve(dirname(directory), "panel.ts"),
          widgetFile: target,
          exportName,
        });

        if (result.panelUpdated) {
          console.log(
            cliMessage(activeLocale, "widget.registered", { name }),
          );
        }

        for (const warning of result.warnings) {
          console.log(`dashild: ${warning}`);
        }
      };

      // Write-once: the widget belongs to the developer. Never regenerate.
      if (existsSync(target)) {
        console.log(
          cliMessage(activeLocale, "widget.exists", {
            path: relative(cwd, target),
          }),
        );
        if (options.register !== false && options.dryRun !== true) {
          registerExisting();
        }
        return;
      }

      const content = generateWidgetFile({
        name,
        kind,
        ...(chart ? { chart } : {}),
        ...(options.width ? { width: options.width as WidgetWidth } : {}),
        locale: activeLocale,
      });

      if (options.dryRun) {
        process.stdout.write(content);
        return;
      }

      mkdirSync(directory, { recursive: true });
      writeFileSync(target, content, "utf8");
      console.log(
        cliMessage(activeLocale, "widget.created", {
          path: relative(cwd, target),
        }),
      );

      if (options.register === false) {
        console.log(
          cliMessage(activeLocale, "widget.registerSkipped"),
        );
        return;
      }

      registerExisting();
    } catch (error) {
      console.error(
        `dashild: ${error instanceof Error ? error.message : String(error)}`,
      );
      process.exitCode = 1;
    }
  });

program
  .command("make:action <model> <action>")
  .description("Append a handler stub to src/dashild/actions/index.ts")
  .option("--cwd <dir>", "project root", process.cwd())
  .option("--dir <path>", "actions folder", "src/dashild/actions")
  .action(
    (
      model: string,
      action: string,
      options: { cwd: string; dir: string },
    ) => {
      try {
        const cwd = resolve(options.cwd);
        const result = makeAction({
          cwd,
          dir: options.dir,
          model,
          action,
        });
        console.log(
          result.created
            ? `Added ${model}.${action} to ${relative(cwd, result.path)}`
            : `${model}.${action} is already registered in ${relative(cwd, result.path)}`,
        );
        console.log(
          "Declare the action in the resource (table.actions or form.actions); the resource stays write-once.",
        );
      } catch (error) {
        console.error(
          `dashild: ${error instanceof Error ? error.message : String(error)}`,
        );
        process.exitCode = 1;
      }
    },
  );

program
  .command("upgrade")
  .description("Update the Dashild stack and regenerate Prisma metadata")
  .option("--cwd <dir>", "project root", process.cwd())
  .option("--tag <tag>", "npm dist-tag: latest, alpha, beta or rc", "latest")
  .option("--to <version>", "exact version to install")
  .option("--check", "report whether the app is up to date (exit 1 if not)")
  .option("--dry-run", "print the plan without changing anything")
  .option("--no-install", "skip the package manager install")
  .option("--no-generate", "skip prisma generate")
  .action(
    async (options: {
      cwd: string;
      tag: string;
      to?: string;
      check?: boolean;
      dryRun?: boolean;
      install?: boolean;
      generate?: boolean;
    }) => {
      try {
        if (!isUpgradeTag(options.tag)) {
          throw new Error("Use --tag latest, alpha, beta or rc.");
        }

        const result = await upgrade({
          cwd: resolve(options.cwd),
          tag: options.tag as UpgradeTag,
          version: options.to,
          check: options.check,
          dryRun: options.dryRun,
          install: options.install,
          generate: options.generate,
        });

        console.log(`dashild upgrade`);
        console.log(
          `  ${DASHILD_PACKAGES.map((name) => `${name}@${result.current[name]}`).join("\n  ")}`,
        );
        console.log(
          `  target: ${result.target} (${options.to ? "exact version" : options.tag})`,
        );
        console.log(`  package manager: ${result.packageManager}`);

        if (result.glue.length > 0) {
          console.log("\nGlue:");
          for (const file of result.glue) {
            console.log(`  ${file.path}  ${file.version ?? "no marker"}`);
          }
        }

        if (result.codemods.length > 0) {
          console.log(`\nGlue codemods: ${result.codemods.join(", ")}`);
        }

        for (const note of result.notes) console.log(`\nNote: ${note}`);

        if (options.check) {
          if (result.outdated) {
            console.log("\nOutdated. Run `dashild upgrade` to update.");
            process.exitCode = 1;
          } else {
            console.log("\nUp to date.");
          }
          return;
        }

        if (options.dryRun) {
          console.log("\nDry run: nothing was written.");
          return;
        }

        if (!result.updated && !result.installed && !result.generated) {
          console.log("\nNothing to do.");
          return;
        }

        console.log(
          `\nUpdated${result.installed ? ", installed" : ""}${result.generated ? ", regenerated Prisma metadata" : ""}.`,
        );
        console.log("Run `dashild doctor` and your test suite before shipping.");
      } catch (error) {
        console.error(
          `dashild: ${error instanceof Error ? error.message : String(error)}`,
        );
        process.exitCode = 1;
      }
    },
  );

program
  .command("init")
  .description("Add Dashild to an existing Next.js app")
  .option("--cwd <dir>", "project root", process.cwd())
  .option("--metadata <path>", "path to dashild-metadata.json")
  .option("--path <route>", "mount route (default: /admin)")
  .option("--auth <provider>", "auth integration: none or better-auth", "none")
  .option("--tenancy", "isolate resources by organization (requires Better Auth)")
  .option("--yes", "write the files")
  .option("--force", "overwrite the generated files")
  .option("--dry-run", "print the plan without writing")
  .action(
    (options: {
      cwd: string;
      metadata?: string;
      path?: string;
      auth?: string;
      tenancy?: boolean;
      yes?: boolean;
      force?: boolean;
      dryRun?: boolean;
    }) => {
      try {
        const activeLocale = locale();
        const plan = planInit({
          cwd: resolve(options.cwd),
          metadata: options.metadata,
          path: options.path,
          auth: options.auth,
          tenancy: options.tenancy,
          locale: activeLocale,
          force: options.force,
        });

        console.log(formatInitPlan(plan, activeLocale));

        if (options.dryRun || !options.yes) {
          console.log(`\n${cliMessage(activeLocale, "init.applyHint")}`);
          return;
        }

        applyInit(plan);
        for (const file of plan.files) {
          console.log(
            cliMessage(activeLocale, "init.written", {
              path: relative(plan.cwd, file.path),
            }),
          );
        }
        if (plan.scriptAdded) {
          console.log(cliMessage(activeLocale, "init.script"));
        }
        const doneKey =
          plan.authProvider === "better-auth"
            ? "init.done.better-auth"
            : "init.done";
        console.log(
          `\n${cliMessage(activeLocale, doneKey, {
            panel: relative(plan.cwd, resolve(plan.cwd, "src/dashild/panel.ts")),
          })}`,
        );
      } catch (error) {
        console.error(
          `dashild: ${error instanceof Error ? error.message : String(error)}`,
        );
        process.exitCode = 1;
      }
    },
  );

program
  .command("doctor")
  .description("Check resource files against Prisma metadata")
  .option("--cwd <dir>", "project root", process.cwd())
  .option("--metadata <path>", "path to dashild-metadata.json")
  .option("--dir <path>", "resources folder", "src/dashild/resources")
  .option("--policies <path>", "path to policies.ts")
  .option("--actions <path>", "path to actions/index.ts")
  .option("--json", "print a machine-readable report")
  .action(
    (options: {
      cwd: string;
      metadata?: string;
      dir: string;
      policies?: string;
      actions?: string;
      json?: boolean;
    }) => {
      try {
        const report = runDoctor({
          cwd: resolve(options.cwd),
          metadata: options.metadata,
          dir: options.dir,
          policies: options.policies,
          actions: options.actions,
          locale: locale(),
        });

        if (options.json) {
          console.log(JSON.stringify(report, null, 2));
        } else {
          console.log(formatDoctor(report));
        }

        if (!report.ok) process.exitCode = 1;
      } catch (error) {
        console.error(
          `dashild: ${error instanceof Error ? error.message : String(error)}`,
        );
        process.exitCode = 1;
      }
    },
  );

program
  .command("ui:add <components...>")
  .description("Copy a cell or field template into the project")
  .option("--cwd <dir>", "project root", process.cwd())
  .option("--dir <path>", "components folder", "components/dashild")
  .option("--force", "overwrite an existing file")
  .option("--dry-run", "show the files without writing")
  .action(
    (
      components: string[],
      options: {
        cwd: string;
        dir: string;
        force?: boolean;
        dryRun?: boolean;
      },
    ) => {
      const result = uiAdd({
        cwd: resolve(options.cwd),
        dir: options.dir,
        names: components,
        force: options.force,
        dryRun: options.dryRun,
      });

      for (const path of result.created) {
        console.log(`${options.dryRun ? "Would create" : "Created"} ${path}`);
      }
      for (const path of result.skipped) {
        console.log(`${path} already exists; use --force to overwrite.`);
      }
      for (const name of result.unknown) {
        console.log(
          `Unknown component "${name}". Available: ${Object.keys(
            UI_TEMPLATES,
          ).join(", ")}.`,
        );
      }

      for (const name of components) {
        if (result.created.length > 0 || result.skipped.length > 0) {
          console.log(formatUiRegistration(name));
        }
      }
    },
  );

program
  .command("eject")
  .description("Remove the files written by dashild init")
  .option("--cwd <dir>", "project root", process.cwd())
  .option("--path <route>", "panel route when it cannot be read from panel.ts")
  .option("--yes", "apply the removal")
  .option("--dry-run", "show the files without removing them")
  .action(
    (options: {
      cwd: string;
      path?: string;
      yes?: boolean;
      dryRun?: boolean;
    }) => {
      const result = eject({
        cwd: resolve(options.cwd),
        path: options.path,
        yes: options.yes,
        dryRun: options.dryRun,
      });

      const verb = result.applied ? "Removed" : "Would remove";
      for (const file of result.removed) console.log(`${verb} ${file}`);
      if (result.removed.length === 0) {
        console.log("Nothing from dashild init was found.");
      }

      if (result.kept.length > 0) {
        console.log("\nKept (app-owned):");
        for (const file of result.kept) console.log(`  ${file}`);
        console.log(
          "\nRemove @dashild/* dependencies and the dashild Prisma generator by hand if you no longer need them.",
        );
      }

      if (!result.applied) {
        console.log("\nNothing was removed. Re-run with --yes to apply.");
      }
    },
  );

program.parse();
