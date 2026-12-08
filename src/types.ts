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
  /** Also write all problems as JSON to this file, relative to the project root. @default false */
  reportFile?: string | false;
  /**
   * `true` logs every problem grouped by page plus the totals, `"summary"` only the totals,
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

export interface CheckResult {
  pages: number;
  links: number;
  external: number;
  problems: Problem[];
  durationMs: number;
}
