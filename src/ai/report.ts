/** The JSON report of a build, made for AI assistants, scripts and CI. */
import {readFile} from "node:fs/promises";

import {plural} from "../report.js";
import type {CheckResult, LinkStats, Problem} from "../types.js";
import {PRESENTATION_GUIDE} from "./guide.js";

/** `nothing-checked`: there was no link to check, so this says nothing about the site. */
export type ReportStatus = "passed" | "warnings" | "failed" | "nothing-checked";

export interface BrokenTarget {
  url: string;
  reason: string;
  /** How many links point to it */
  linkCount: number;
  /** Pages with a link to it */
  pages: string[];
}

export interface LinkhoundReport {
  /** Raised when a field changes its meaning or is removed */
  schemaVersion: 1;
  generator: {name: string; version: string};
  generatedAt: string;
  status: ReportStatus;
  /** The result in one or two sentences */
  message: string;
  /** How an AI assistant should present this report */
  presentation: string[];
  stats: LinkStats & {pages: number; pagesWithProblems: number; durationMs: number};
  /** Broken links grouped by where they point, most used first */
  brokenTargets: BrokenTarget[];
  /** Every broken link and warning, in page order */
  problems: Problem[];
}

export async function buildReport(result: CheckResult): Promise<LinkhoundReport> {
  const {name, version} = JSON.parse(await readFile(new URL("../../package.json", import.meta.url), "utf8")) as {name: string; version: string};
  const status = reportStatus(result.stats);

  return {
    schemaVersion: 1,
    generator: {name, version},
    generatedAt: new Date().toISOString(),
    status,
    message: reportMessage(status, result),
    presentation: PRESENTATION_GUIDE,
    stats: {
      pages: result.pages,
      pagesWithProblems: new Set(result.problems.map((p) => p.page)).size,
      ...result.stats,
      durationMs: Math.round(result.durationMs),
    },
    brokenTargets: groupByTarget(result.problems),
    problems: result.problems,
  };
}

export function reportStatus({working, broken, warnings}: LinkStats): ReportStatus {
  if (broken > 0) return "failed";
  if (warnings > 0) return "warnings";
  return working > 0 ? "passed" : "nothing-checked";
}

function reportMessage(status: ReportStatus, {pages, stats}: CheckResult): string {
  const checked = `${plural(stats.total - stats.unchecked, "checked link")} on ${plural(pages, "page")}`;
  const message = {
    passed: `No broken links: ${checked}.`,
    warnings: `No broken links, but ${plural(stats.warnings, "link")} could not be confirmed: ${checked}.`,
    failed: `${plural(stats.broken, "broken link")}${stats.warnings ? ` and ${plural(stats.warnings, "warning")}` : ""}: ${checked}.`,
    "nothing-checked": `No links were checked on ${plural(pages, "page")}.`,
  }[status];
  return stats.unchecked ? `${message} ${plural(stats.unchecked, "external link")} not checked.` : message;
}

function groupByTarget(problems: Problem[]): BrokenTarget[] {
  const targets = new Map<string, BrokenTarget>();
  for (const {url, reason, severity, page} of problems) {
    if (severity !== "error") continue;
    const target = targets.get(url) ?? {url, reason, linkCount: 0, pages: []};
    target.linkCount++;
    if (!target.pages.includes(page)) target.pages.push(page);
    targets.set(url, target);
  }
  return [...targets.values()].sort((a, b) => b.linkCount - a.linkCount || a.url.localeCompare(b.url));
}
