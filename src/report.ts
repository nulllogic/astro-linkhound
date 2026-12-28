import type {CheckResult, LinkKind, LinkStats, LoggingMode, Problem} from "./types.js";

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

const BAR_WIDTH = 24;

const KIND_LABELS: Record<LinkKind, string> = {
  navigation: "page links",
  media: "media",
  resources: "scripts & styles",
  embeds: "embeds",
  social: "social tags",
};

/** Rounded down, so 100% always means every link. */
function percent(count: number, total: number): string {
  const tenths = Math.floor((count * 1000) / total);
  return tenths === 0 ? "<0.1%" : `${tenths / 10}%`;
}

/** At least one block for a count that is not 0, and a full bar only for all links. */
function bar(count: number, total: number): string {
  const blocks = count === total ? BAR_WIDTH : Math.min(BAR_WIDTH - 1, Math.max(1, Math.round((count / total) * BAR_WIDTH)));
  return "█".repeat(blocks) + c.dim("░".repeat(BAR_WIDTH - blocks));
}

export function statLines(stats: LinkStats): string[] {
  const {total} = stats;
  if (total === 0) return [];

  const rows: [string, string, number, (s: string) => string][] = [
    ["✓", "working", stats.working, c.green],
    ["✗", "broken", stats.broken, c.red],
    ["⚠", "warnings", stats.warnings, c.yellow],
    ["○", "not checked", stats.unchecked, c.dim],
  ];
  const width = String(total).length;
  const kinds = (Object.keys(KIND_LABELS) as LinkKind[])
    .filter((kind) => stats.byKind[kind] > 0)
    .map((kind) => `${KIND_LABELS[kind]} ${stats.byKind[kind]}`);

  return [
    c.bold(plural(total, "link")),
    ...rows
      .filter(([, , count]) => count > 0)
      .map(([icon, label, count, color]) => `  ${color(icon)} ${label.padEnd(11)}  ${String(count).padStart(width)}  ${color(bar(count, total))}  ${percent(count, total)}`),
    c.dim(`  ${stats.internal} internal · ${stats.external} external${stats.ignored ? ` · ${stats.ignored} more ignored` : ""}`),
    c.dim(`  ${kinds.join(" · ")}`),
  ];
}

export function logResult(logger: Logger, result: CheckResult, logging: LoggingMode): void {
  if (logging === false) return;

  const {stats} = result;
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

  for (const line of statLines(stats)) logger.info(line);

  const time = c.dim(`in ${formatDuration(result.durationMs)}`);
  const checkedCount = stats.total - stats.unchecked;
  if (checkedCount === 0) {
    logger.info(`${c.dim("○")} No links to check on ${plural(result.pages, "page")} ${time}`);
    return;
  }
  const checked = `${plural(checkedCount, "link")} on ${plural(result.pages, "page")}`;

  if (result.problems.length === 0) {
    logger.info(`${c.green("✓")} No broken links: checked ${checked} ${time}`);
    return;
  }

  const counts = [
    stats.broken ? c.red(plural(stats.broken, "broken link")) : "",
    stats.warnings ? c.yellow(plural(stats.warnings, "warning")) : "",
  ].filter(Boolean).join(" and ");
  const summary = `${stats.broken ? c.red("✗") : c.yellow("⚠")} ${counts} on ${plural(groups.size, "page")}: checked ${checked} ${time}`;
  if (stats.broken) logger.error(summary);
  else logger.warn(summary);
}
