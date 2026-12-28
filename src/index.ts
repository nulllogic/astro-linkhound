import {mkdir, rename, rm, writeFile} from "node:fs/promises";
import path from "node:path";
import {fileURLToPath} from "node:url";

import type {AstroIntegration} from "astro";

import {claudeIgnoresAgentsFile, updateAgentsFile} from "./ai/agents.js";
import {buildReport} from "./ai/report.js";
import {checkSite} from "./check.js";
import type {RouteInfo, TrailingSlash} from "./internal.js";
import {c, logResult, plural, type Logger} from "./report.js";
import type {LinkhoundOptions} from "./types.js";

export type {CheckResult, ExternalOptions, IgnorePattern, LinkhoundOptions, LinkKind, LinkStats, LoggingMode, Problem, Severity} from "./types.js";
export type {BrokenTarget, LinkhoundReport, ReportStatus} from "./ai/report.js";
export {checkSite, type SiteConfig} from "./check.js";

const NAME = "astro-linkhound";

export default function linkhound(options: LinkhoundOptions = {}): AstroIntegration {
  const logging = options.logging ?? true;

  let base = "/";
  let trailingSlash: TrailingSlash = "ignore";
  let site: string | undefined;
  let root = process.cwd();
  let cacheDir = path.join(root, "node_modules", ".astro");
  let routes: RouteInfo[] = [];
  let outputPath: string | undefined;

  return {
    name: NAME,
    hooks: {
      "astro:config:setup": ({config, command, createCodegenDir}) => {
        base = config.base;
        trailingSlash = config.trailingSlash;
        site = config.site;
        root = fileURLToPath(config.root);
        cacheDir = fileURLToPath(config.cacheDir);
        // .astro/integrations/astro-linkhound/: outside the build output, so it is never deployed
        if (command === "build" && options.report !== false) outputPath = path.join(fileURLToPath(createCodegenDir()), "output.json");
      },

      "astro:build:start": async () => {
        // If this build stops early, an old "passed" must not look like its result
        if (outputPath) await rm(outputPath, {force: true});
      },

      "astro:routes:resolved": ({routes: resolved}) => {
        routes = resolved.map((r) => ({pattern: r.patternRegex, prerendered: r.isPrerendered, type: r.type}));
      },

      "astro:build:done": async ({dir, logger}) => {
        if (logging) logger.info("Sniffing out broken links…");

        const result = await checkSite({
          distDir: fileURLToPath(dir),
          base,
          trailingSlash,
          site,
          routes,
          cacheFile: path.join(cacheDir, NAME, "external-links.json"),
          onExternalStart: (count, cached) => {
            if (logging) logger.info(`Checking ${plural(count, "external link")}${cached ? c.dim(` (${cached} known good from cache)`) : ""}…`);
          },
        }, options);

        logResult(logger, result, logging);

        if (options.reportFile) {
          const file = path.resolve(root, options.reportFile);
          await mkdir(path.dirname(file), {recursive: true});
          await writeFile(file, `${JSON.stringify(result, null, 2)}\n`);
          if (logging) logger.info(`Report written to ${path.relative(root, file) || file}`);
        }

        // Before failOnBroken stops the build: a failed check is when the report matters most
        if (outputPath) {
          await writeFileAtomic(outputPath, `${JSON.stringify(await buildReport(result), null, 2)}\n`);
          const relativePath = path.relative(root, outputPath).split(path.sep).join("/");
          if (logging) logger.info(`Report for AI assistants and scripts: ${relativePath}`);
          if (options.agentsMd) await addAgentsBlock(root, relativePath, logger, logging !== false);
        }

        const errors = result.stats.broken;
        if (options.failOnBroken && errors > 0) {
          const where = logging === true ? "They are listed above" : "Set `logging: true` to list them";
          const error = new Error(`[${NAME}] Found ${plural(errors, "broken link")}. ${where}${options.reportFile ? `, or see ${options.reportFile}` : ""}.`);
          // The stack trace would only point into Astro's hook runner: keep the output about the links
          error.stack = error.message;
          throw error;
        }
      },
    },
  };
}

/** Writes through a temp file, so tools that watch the report never read half of it. */
async function writeFileAtomic(file: string, data: string): Promise<void> {
  await mkdir(path.dirname(file), {recursive: true});
  const temp = `${file}.${process.pid}.tmp`;
  await writeFile(temp, data);
  await rename(temp, file);
}

async function addAgentsBlock(root: string, reportPath: string, logger: Logger, verbose: boolean): Promise<void> {
  const result = await updateAgentsFile(root, reportPath);
  if (result === "broken-markers") {
    logger.warn("AGENTS.md: not updated, the astro-linkhound start/end markers are incomplete or repeated");
    return;
  }
  if (verbose && result !== "unchanged") logger.info(`AGENTS.md: ${result}`);
  if (await claudeIgnoresAgentsFile(root)) {
    logger.warn("AGENTS.md: Claude Code may skip it, because this folder has a CLAUDE.md. Add the line `@AGENTS.md` to CLAUDE.md");
  }
}
