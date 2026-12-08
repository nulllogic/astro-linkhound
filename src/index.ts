import {mkdir, writeFile} from "node:fs/promises";
import path from "node:path";
import {fileURLToPath} from "node:url";

import type {AstroIntegration} from "astro";

import {checkSite} from "./check.js";
import type {RouteInfo, TrailingSlash} from "./internal.js";
import {c, logResult, plural} from "./report.js";
import type {LinkhoundOptions} from "./types.js";

export type {CheckResult, ExternalOptions, IgnorePattern, LinkhoundOptions, LoggingMode, Problem, Severity} from "./types.js";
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

  return {
    name: NAME,
    hooks: {
      "astro:config:setup": ({config}) => {
        base = config.base;
        trailingSlash = config.trailingSlash;
        site = config.site;
        root = fileURLToPath(config.root);
        cacheDir = fileURLToPath(config.cacheDir);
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

        const errors = result.problems.filter((p) => p.severity === "error").length;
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
