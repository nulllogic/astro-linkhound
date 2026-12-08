import {readdir} from "node:fs/promises";
import path from "node:path";

import {ExternalChecker, resolveExternalOptions} from "./external.js";
import {createMatcher} from "./ignore.js";
import {checkInternalPath, createSiteIndex, isSpecialFragment, normalizeBase, type InternalResult, type RouteInfo, type TrailingSlash} from "./internal.js";
import {mapLimit} from "./limit.js";
import {resolveLink} from "./resolve.js";
import {scanFile, type Link, type Page} from "./scan.js";
import type {CheckResult, LinkhoundOptions, Problem} from "./types.js";

export interface SiteConfig {
  /** Absolute path of the build output. */
  distDir: string;
  /** `base` from the Astro config (any form: `/docs/`, `docs`, `/`). */
  base: string;
  trailingSlash: TrailingSlash;
  /** `site` from the Astro config: absolute links to it are checked as internal. */
  site?: string;
  routes?: RouteInfo[];
  /** Where the external link cache is kept. */
  cacheFile?: string;
  /** Called before external links are checked, e.g. to log progress. */
  onExternalStart?: (count: number, cached: number) => void;
}

async function listFiles(dir: string): Promise<string[]> {
  const entries = await readdir(dir, {recursive: true, withFileTypes: true});
  return entries
    .filter((e) => e.isFile())
    .map((e) => path.relative(dir, path.join(e.parentPath, e.name)).split(path.sep).join("/"));
}

function siteOrigin(site: string | undefined): string | undefined {
  if (!site) return undefined;
  try {
    return new URL(site).origin;
  } catch {
    return undefined;
  }
}

export async function checkSite(config: SiteConfig, options: LinkhoundOptions = {}): Promise<CheckResult> {
  const started = performance.now();
  const base = normalizeBase(config.base);
  const checkFragments = options.checkFragments ?? true;
  const ignoreLink = createMatcher(options.ignore);
  const ignorePage = createMatcher(options.ignorePages);
  const origin = siteOrigin(config.site);

  const files = await listFiles(config.distDir);
  const htmlFiles = files.filter((f) => /\.html?$/i.test(f)).sort();
  const index = createSiteIndex(files, base, config.trailingSlash, config.routes ?? []);

  // Every page is read, ignored ones too: their ids are needed for #fragment checks
  const pages = await mapLimit(htmlFiles, 16, (file) => scanFile(config.distDir, file, base, config.trailingSlash));
  const anchorsByFile = new Map(pages.map((p) => [p.file, p.anchors]));

  const problems: Problem[] = [];
  const internalCache = new Map<string, InternalResult>();
  const externalOptions = resolveExternalOptions(options.checkExternalLinks);
  const external = externalOptions ? new ExternalChecker(externalOptions, config.cacheFile) : undefined;
  const pendingExternal: {page: Page; link: Link; url: string}[] = [];
  let linkCount = 0;
  let pageCount = 0;

  const report = (page: Page, link: Link, url: string, severity: Problem["severity"], reason: string) => {
    problems.push({page: page.path, file: page.file, url, severity, reason, attribute: link.attribute, value: link.value, line: link.line, column: link.column});
  };

  for (const page of pages) {
    if (ignorePage([page.path], page.path)) continue;
    pageCount++;

    for (const link of page.links) {
      const target = resolveLink(link.value, page.baseUrl, origin);
      if (target.kind === "skip") continue;
      if (target.kind === "invalid") {
        if (!ignoreLink([link.value], page.path)) {
          linkCount++;
          report(page, link, link.value, "error", target.reason);
        }
        continue;
      }

      if (target.kind === "external") {
        if (ignoreLink([link.value, target.url], page.path)) continue;
        linkCount++;
        if (external) pendingExternal.push({page, link, url: target.url});
        continue;
      }

      const shown = `${target.pathname}${target.search}${target.hash ? `#${target.hash}` : ""}`;
      if (ignoreLink([link.value, shown], page.path)) continue;
      linkCount++;

      let result = internalCache.get(target.pathname);
      if (!result) {
        result = checkInternalPath(index, target.pathname);
        internalCache.set(target.pathname, result);
      }
      if (!result.ok) {
        report(page, link, shown, result.severity, result.reason);
        if (result.severity === "error") continue;
      }

      if (checkFragments && link.navigation && result.file?.endsWith(".html")) {
        let hash: string;
        try {
          hash = decodeURIComponent(target.hash);
        } catch {
          hash = target.hash;
        }
        if (!isSpecialFragment(hash) && !anchorsByFile.get(result.file)?.has(hash)) {
          const where = result.file === page.file ? "on this page" : "on the target page";
          report(page, link, shown, "error", `no element with id="${hash}" ${where}`);
        }
      }
    }
  }

  if (external && pendingExternal.length > 0) {
    await external.loadCache();
    const urls = [...new Set(pendingExternal.map((p) => p.url))];
    config.onExternalStart?.(urls.length, urls.filter((u) => external.isCached(u)).length);
    await Promise.all(pendingExternal.map(async ({page, link, url}) => {
      const result = await external.check(url);
      if (!result.ok) report(page, link, url, result.severity, result.reason);
    }));
    await external.saveCache();
  }

  problems.sort((a, b) => a.page.localeCompare(b.page) || a.line - b.line || a.column - b.column);

  return {
    pages: pageCount,
    links: linkCount,
    external: new Set(pendingExternal.map((p) => p.url)).size,
    problems,
    durationMs: performance.now() - started,
  };
}
