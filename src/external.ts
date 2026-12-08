import {mkdir, readFile, rename, writeFile} from "node:fs/promises";
import path from "node:path";
import {setTimeout as sleep} from "node:timers/promises";

import {limiter, type Limit} from "./limit.js";
import type {ExternalOptions, Severity} from "./types.js";

export type ExternalResult =
  | {ok: true; cached?: boolean}
  | {ok: false; severity: Severity; reason: string};

const DAY = 24 * 60 * 60 * 1000;
const CACHE_VERSION = 1;
const MAX_RETRY_AFTER = 30_000;

/** Statuses worth another try: rate limiting and temporary server trouble. */
const RETRY_STATUS = new Set([408, 425, 429, 500, 502, 503, 504]);

/**
 * Statuses that usually mean "no bots", not "gone": LinkedIn answers 999,
 * Cloudflare and others 403. Reported as warnings so they don't fail the build.
 */
const BLOCKED_STATUS = new Set([401, 403, 429, 999]);

const TLS_CODES = /^(CERT_|ERR_TLS_|UNABLE_TO_|DEPTH_ZERO_|SELF_SIGNED_)/;

export const DEFAULT_HEADERS: Record<string, string> = {
  "user-agent": "Mozilla/5.0 (compatible; astro-linkhound; +https://github.com/nulllogic/astro-linkhound)",
  "accept": "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
  "accept-language": "en-US,en;q=0.9",
};

interface Resolved {
  timeout: number;
  retries: number;
  concurrency: number;
  perHostConcurrency: number;
  headers: Record<string, string>;
  allowStatus: Set<number>;
  ttl: number;
}

export function resolveExternalOptions(options: boolean | ExternalOptions | undefined): Resolved | undefined {
  if (!options) return undefined;
  const o = options === true ? {} : options;
  const cache = o.cache ?? true;
  return {
    timeout: o.timeout ?? 10_000,
    retries: Math.max(0, o.retries ?? 2),
    concurrency: Math.max(1, o.concurrency ?? 16),
    perHostConcurrency: Math.max(1, o.perHostConcurrency ?? 2),
    // Header names are case-insensitive: lower-case them so user values replace the defaults
    headers: {...DEFAULT_HEADERS, ...Object.fromEntries(Object.entries(o.headers ?? {}).map(([k, v]) => [k.toLowerCase(), v]))},
    allowStatus: new Set(o.allowStatus ?? []),
    ttl: cache === false ? 0 : cache === true ? DAY : Math.max(0, cache.ttl),
  };
}

/** `Retry-After` in milliseconds (seconds or an HTTP date), capped. */
function retryAfter(header: string | null): number | undefined {
  if (!header) return undefined;
  const seconds = Number(header);
  const ms = Number.isFinite(seconds) ? seconds * 1000 : Date.parse(header) - Date.now();
  return Number.isFinite(ms) && ms >= 0 ? Math.min(ms, MAX_RETRY_AFTER) : undefined;
}

function backoff(attempt: number): number {
  // 500 ms, 1 s, 2 s … plus jitter so parallel retries don't line up
  return 500 * 2 ** attempt + Math.random() * 250;
}

function describeError(error: unknown, timeout: number): {severity: Severity; reason: string} {
  const err = error as {name?: string; message?: string; cause?: {code?: string; message?: string}};
  if (err.name === "TimeoutError" || err.name === "AbortError") {
    return {severity: "warning", reason: `no response within ${timeout / 1000}s`};
  }
  const code = err.cause?.code ?? "";
  if (code === "ENOTFOUND" || code === "EAI_AGAIN") return {severity: "error", reason: "domain not found (DNS)"};
  if (code === "ECONNREFUSED") return {severity: "error", reason: "connection refused"};
  if (TLS_CODES.test(code)) return {severity: "error", reason: `TLS certificate problem (${code})`};
  return {severity: "error", reason: `request failed (${code || err.cause?.message || err.message || "unknown error"})`};
}

function describeStatus(status: number, statusText: string): {severity: Severity; reason: string} {
  const text = `${status}${statusText ? ` ${statusText}` : ""}`;
  if (BLOCKED_STATUS.has(status)) return {severity: "warning", reason: `${text}: the server blocks automated checks, check by hand`};
  return {severity: "error", reason: text};
}

export class ExternalChecker {
  readonly #options: Resolved;
  readonly #cacheFile?: string;
  readonly #global: Limit;
  readonly #hosts = new Map<string, Limit>();
  readonly #results = new Map<string, Promise<ExternalResult>>();
  /** URL → when it was last seen working. */
  #verified = new Map<string, number>();

  constructor(options: Resolved, cacheFile?: string) {
    this.#options = options;
    this.#cacheFile = options.ttl > 0 ? cacheFile : undefined;
    this.#global = limiter(options.concurrency);
  }

  /** Whether `url` worked in an earlier build and is still within the cache's TTL. */
  isCached(url: string): boolean {
    return this.#verified.has(url);
  }

  async loadCache(): Promise<void> {
    if (!this.#cacheFile) return;
    try {
      const data = JSON.parse(await readFile(this.#cacheFile, "utf8"));
      if (data?.version !== CACHE_VERSION) return;
      const oldest = Date.now() - this.#options.ttl;
      for (const [url, time] of Object.entries(data.links ?? {})) {
        if (typeof time === "number" && time >= oldest) this.#verified.set(url, time);
      }
    } catch {
      // No cache yet, or an unreadable one: start fresh
    }
  }

  async saveCache(): Promise<void> {
    if (!this.#cacheFile) return;
    await mkdir(path.dirname(this.#cacheFile), {recursive: true});
    const data = {version: CACHE_VERSION, links: Object.fromEntries([...this.#verified].sort(([a], [b]) => a.localeCompare(b)))};
    // Write then rename, so an interrupted build never leaves a half-written file
    const tmp = `${this.#cacheFile}.${process.pid}.tmp`;
    await writeFile(tmp, `${JSON.stringify(data, null, 2)}\n`);
    await rename(tmp, this.#cacheFile);
  }

  /** Checks a URL once per build, however many pages link to it. */
  check(url: string): Promise<ExternalResult> {
    let result = this.#results.get(url);
    if (!result) {
      result = this.#check(url);
      this.#results.set(url, result);
    }
    return result;
  }

  async #check(url: string): Promise<ExternalResult> {
    if (this.#verified.has(url)) {
      return {ok: true, cached: true};
    }
    const host = new URL(url).host;
    let hostLimit = this.#hosts.get(host);
    if (!hostLimit) {
      hostLimit = limiter(this.#options.perHostConcurrency);
      this.#hosts.set(host, hostLimit);
    }
    // Wait for the host slot first, so waiting on a busy host doesn't hold a global slot
    const result = await hostLimit(() => this.#global(() => this.#fetchWithRetries(url)));
    if (result.ok) this.#verified.set(url, Date.now());
    return result;
  }

  async #request(url: string, method: "HEAD" | "GET"): Promise<Response> {
    const response = await fetch(url, {
      method,
      redirect: "follow",
      headers: this.#options.headers,
      signal: AbortSignal.timeout(this.#options.timeout),
    });
    // Only the status matters: don't download the body
    await response.body?.cancel().catch(() => {});
    return response;
  }

  async #fetchWithRetries(url: string): Promise<ExternalResult> {
    const {retries, allowStatus, timeout} = this.#options;
    for (let attempt = 0; ; attempt++) {
      let wait: number | undefined;
      try {
        // HEAD is cheap, but many servers answer it wrongly (403, 404, 405, 501):
        // when it fails for any reason other than a temporary one, ask again with GET
        let response = await this.#request(url, "HEAD");
        if (!response.ok && !allowStatus.has(response.status) && !RETRY_STATUS.has(response.status)) {
          response = await this.#request(url, "GET");
        }
        if (response.ok || allowStatus.has(response.status)) return {ok: true};
        if (!RETRY_STATUS.has(response.status) || attempt >= retries) {
          return {ok: false, ...describeStatus(response.status, response.statusText)};
        }
        wait = retryAfter(response.headers.get("retry-after"));
      } catch (error) {
        const described = describeError(error, timeout);
        // DNS and TLS failures won't fix themselves within seconds
        if (attempt >= retries || /DNS|TLS/.test(described.reason)) return {ok: false, ...described};
      }
      await sleep(wait ?? backoff(attempt));
    }
  }
}
