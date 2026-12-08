import type {CheckResult, LoggingMode, Problem} from "./types.js";

export interface Logger {
  info(message: string): void;
  warn(message: string): void;
  error(message: string): void;
}

const useColor = (() => {
  const env = process.env;
  if (env.NO_COLOR) return false;
  if (env.FORCE_COLOR && env.FORCE_COLOR !== "0") return true;
  return Boolean(process.stdout.isTTY) && env.TERM !== "dumb";
})();

const paint = (code: string) => (s: string) => (useColor ? `\x1b[${code}m${s}\x1b[0m` : s);
export const c = {
  red: paint("31"),
  yellow: paint("33"),
  green: paint("32"),
  cyan: paint("36"),
  dim: paint("2"),
  bold: paint("1"),
};

export function plural(n: number, word: string, many = `${word}s`): string {
  return `${n} ${n === 1 ? word : many}`;
}

function truncate(s: string, max = 90): string {
  return s.length > max ? `${s.slice(0, max - 1)}…` : s;
}

export function formatDuration(ms: number): string {
  return ms < 1000 ? `${Math.round(ms)}ms` : `${(ms / 1000).toFixed(1)}s`;
}

function groupByPage(problems: Problem[]): Map<string, Problem[]> {
  const groups = new Map<string, Problem[]>();
  for (const p of problems) {
    const list = groups.get(p.page) ?? [];
    list.push(p);
    groups.set(p.page, list);
  }
  return groups;
}

function problemLine(p: Problem, attrWidth: number): string {
  const icon = p.severity === "error" ? c.red("✗") : c.yellow("⚠");
  const pos = c.dim(`${p.line}:${p.column}`.padEnd(8));
  const attr = c.dim(p.attribute.padEnd(attrWidth));
  // Show where a relative link really goes
  const target = p.value === p.url ? truncate(p.value) : `${truncate(p.value, 60)} ${c.dim(`→ ${truncate(p.url, 60)}`)}`;
  const reason = p.severity === "error" ? c.red(p.reason) : c.yellow(p.reason);
  return `  ${icon} ${pos} ${attr}  ${target}  ${reason}`;
}

export function logResult(logger: Logger, result: CheckResult, logging: LoggingMode): void {
  if (logging === false) return;

  const errors = result.problems.filter((p) => p.severity === "error").length;
  const warnings = result.problems.length - errors;
  const groups = groupByPage(result.problems);

  if (logging === true && groups.size > 0) {
    const attrWidth = Math.max(...result.problems.map((p) => p.attribute.length));
    for (const [page, problems] of groups) {
      logger.info(`${c.cyan(c.bold(page))} ${c.dim(`(${problems[0].file})`)}`);
      for (const p of problems) {
        if (p.severity === "error") logger.error(problemLine(p, attrWidth));
        else logger.warn(problemLine(p, attrWidth));
      }
    }
  }

  const checked = `${plural(result.links, "link")} on ${plural(result.pages, "page")}${result.external ? `, ${result.external} external` : ""}`;
  const time = c.dim(`in ${formatDuration(result.durationMs)}`);

  if (result.problems.length === 0) {
    logger.info(`${c.green("✓")} No broken links: checked ${checked} ${time}`);
    return;
  }

  const counts = [
    errors ? c.red(plural(errors, "broken link")) : "",
    warnings ? c.yellow(plural(warnings, "warning")) : "",
  ].filter(Boolean).join(" and ");
  const summary = `${errors ? c.red("✗") : c.yellow("⚠")} ${counts} on ${plural(groups.size, "page")}: checked ${checked} ${time}`;
  if (errors) logger.error(summary);
  else logger.warn(summary);
}
