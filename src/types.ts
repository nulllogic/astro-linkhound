/** A pattern for links or pages to skip. */
export type IgnorePattern =
  /** Glob: `*` matches within a path segment, `**` across segments, `?` one character. */
  | string
  | RegExp
  /** Return `true` to skip the link. */
  | ((url: string, context: {page: string}) => boolean);

export interface ExternalOptions {
  /** Request timeout per attempt, in milliseconds. @default 10000 */
  timeout?: number;
  /** Extra attempts after a network error, timeout, 429 or 5xx. @default 2 */
  retries?: number;
  /** Parallel requests in total. @default 16 */
  concurrency?: number;
  /** Parallel requests to one host, so no server gets flooded. @default 2 */
  perHostConcurrency?: number;
  /** Headers sent with every request, e.g. a custom `user-agent`. */
  headers?: Record<string, string>;
  /** Extra HTTP status codes that count as OK, e.g. `[403]`. */
  allowStatus?: number[];
  /**
   * Remember links that worked, in Astro's `cacheDir`, so the next build skips them.
   * `true` keeps them for 24 hours; pass `{ttl}` (ms) to change that, or `false` to turn it off.
   * @default true
   */
  cache?: boolean | {ttl: number};
}

export type LoggingMode = true | "summary" | false;

export interface LinkhoundOptions {
  /**
   * Check absolute `http(s)` links to other sites too. Needs network access and
   * makes the build slower, so it is off by default. Pass an object to tune it.
   * @default false
   */
  checkExternalLinks?: boolean | ExternalOptions;
  /** Check that `#fragment` links point to an `id` (or `<a name>`) on the target page. @default true */
  checkFragments?: boolean;
  /** Fail the build when a broken link is found. Warnings never fail it. @default false */
  failOnBroken?: boolean;
  /** Links to skip, matched against the raw attribute value and the resolved URL. */
  ignore?: IgnorePattern | IgnorePattern[];
  /** Pages not to scan, matched against the page path (e.g. `/drafts/**`). */
  ignorePages?: IgnorePattern | IgnorePattern[];
  /** Also write the plain result as JSON to this file, relative to the project root. @default false */
  reportFile?: string | false;
  /**
   * Write a JSON report of the build to `.astro/integrations/astro-linkhound/output.json`: the status,
   * the statistics and every problem, made for AI assistants and scripts.
   * It is outside the build output, so it is not deployed.
   * @default true
   */
  report?: boolean;
  /**
   * Add instructions for AI assistants (Claude, Codex, Cursor, …) to the `AGENTS.md` in
   * the project root, so they can find and present the report. Only the block between
   * the astro-linkhound markers is written, the rest of the file is kept. Needs `report`.
   * @default false
   */
  agentsMd?: boolean;
  /**
   * `true` logs every problem grouped by page plus the statistics, `"summary"` only the statistics,
   * `false` nothing (except a failure when `failOnBroken` is set).
   * @default true
   */
  logging?: LoggingMode;
}

/** Where a link was found in a page. */
export interface LinkSource {
  /** e.g. `a[href]`, `img[srcset]`, `meta[og:image]` */
  attribute: string;
  /** The attribute value as written in the HTML. */
  value: string;
  line: number;
  column: number;
}

export type Severity = "error" | "warning";

export interface Problem extends LinkSource {
  /** Page path, e.g. `/blog/hello/` */
  page: string;
  /** HTML file, relative to the build output. */
  file: string;
  /** The URL that was checked (absolute for external links, a path for internal ones). */
  url: string;
  severity: Severity;
  reason: string;
}

/** `navigation`: `<a>`, `<area>`, refresh. `resources`: `<link>`, `<script>`. `social`: Open Graph and Twitter tags. */
export type LinkKind = "navigation" | "media" | "resources" | "embeds" | "social";

/** Every link counts once for each place it is used. `total` = `working` + `broken` + `warnings` + `unchecked`. */
export interface LinkStats {
  total: number;
  working: number;
  broken: number;
  /** Links with a warning only */
  warnings: number;
  /** External links while `checkExternalLinks` is off */
  unchecked: number;
  /** Left out by the `ignore` option, not part of `total` */
  ignored: number;
  internal: number;
  external: number;
  byKind: Record<LinkKind, number>;
}

export interface CheckResult {
  pages: number;
  links: number;
  /** Different external URLs that were checked */
  external: number;
  stats: LinkStats;
  problems: Problem[];
  durationMs: number;
}
