import type {Severity} from "./types.js";

export type TrailingSlash = "always" | "never" | "ignore";

export interface RouteInfo {
  pattern: RegExp;
  /** `false` for server-rendered routes: their pages are not in the build output. */
  prerendered: boolean;
  type: string;
}

export interface SiteIndex {
  /** Every file in the build output, relative, with `/` separators. */
  files: Set<string>;
  /** Lower-cased path → real path, to spot links with the wrong letter case. */
  lowerCase: Map<string, string>;
  /** `""` or the base without a trailing slash, e.g. `/docs`. */
  base: string;
  trailingSlash: TrailingSlash;
  routes: RouteInfo[];
}

export type InternalResult =
  | {ok: true; file?: string}
  | {ok: false; severity: Severity; reason: string; file?: string};

export function createSiteIndex(files: string[], base: string, trailingSlash: TrailingSlash, routes: RouteInfo[]): SiteIndex {
  const set = new Set(files);
  const lowerCase = new Map<string, string>();
  for (const f of files) lowerCase.set(f.toLowerCase(), f);
  return {files: set, lowerCase, base, trailingSlash, routes};
}

/** `/docs` from `/docs/`, `docs` or `/docs`; `""` from `/`. */
export function normalizeBase(base: string | undefined): string {
  const trimmed = (base ?? "/").replace(/^\/*/, "/").replace(/\/+$/, "");
  return trimmed === "/" ? "" : trimmed;
}

function hasExtension(p: string): boolean {
  return /\.[a-z\d]+$/i.test(p.slice(p.lastIndexOf("/") + 1));
}

/** Files that could serve `rel` (a decoded path inside the site, starting with `/`). */
function candidates(rel: string): string[] {
  const p = rel.slice(1);
  if (p === "" ) return ["index.html"];
  if (p.endsWith("/")) return [`${p}index.html`];
  return [p, `${p}.html`, `${p}/index.html`];
}

function find(index: SiteIndex, rel: string): {file?: string; caseMismatch?: string} {
  const list = candidates(rel);
  for (const c of list) if (index.files.has(c)) return {file: c};
  for (const c of list) {
    const real = index.lowerCase.get(c.toLowerCase());
    if (real) return {caseMismatch: real};
  }
  return {};
}

/** `/x/index.html` → `/x/`, `/x.html` → `/x`, other files as they are. */
function servedPath(index: SiteIndex, file: string): string {
  const p = `/${file}`.replace(/(^|\/)index\.html$/, "$1").replace(/\.html$/, "");
  return `${index.base}${p}`;
}

function matchesRoute(index: SiteIndex, rel: string) {
  const variants = rel.endsWith("/") && rel !== "/" ? [rel, rel.slice(0, -1)] : [rel, `${rel}/`];
  return index.routes.find((r) => variants.some((v) => r.pattern.test(v)));
}

/** Checks that a site-relative, still percent-encoded path exists in the build output. */
export function checkInternalPath(index: SiteIndex, pathname: string): InternalResult {
  let decoded: string;
  try {
    decoded = decodeURIComponent(pathname);
  } catch {
    return {ok: false, severity: "error", reason: "malformed percent-encoding"};
  }

  const {base} = index;
  if (base && decoded !== base && !decoded.startsWith(`${base}/`)) {
    const found = find(index, decoded);
    if (found.file) {
      return {ok: false, severity: "error", reason: `missing base path, did you mean ${base}${pathname}?`};
    }
    return {ok: false, severity: "warning", reason: `outside the base path ${base}/, not checked`};
  }

  const rel = decoded.slice(base.length) || "/";
  const found = find(index, rel);

  if (found.file) {
    // Only pages follow `trailingSlash`; files such as /logo.svg never do
    const isPage = found.file.endsWith(".html") && !hasExtension(rel);
    if (isPage && rel !== "/") {
      if (index.trailingSlash === "always" && !rel.endsWith("/")) {
        return {ok: false, severity: "warning", reason: `missing trailing slash (trailingSlash: "always")`, file: found.file};
      }
      if (index.trailingSlash === "never" && rel.endsWith("/")) {
        return {ok: false, severity: "warning", reason: `unexpected trailing slash (trailingSlash: "never")`, file: found.file};
      }
    }
    return {ok: true, file: found.file};
  }

  // Server-rendered pages and redirects are not files, so they cannot be checked here
  const route = matchesRoute(index, rel);
  if (route && (!route.prerendered || route.type === "redirect")) return {ok: true};

  if (found.caseMismatch) {
    return {ok: false, severity: "error", reason: `wrong letter case, the file is ${servedPath(index, found.caseMismatch)} (404 on case-sensitive hosts)`};
  }
  return {ok: false, severity: "error", reason: "not found (404)"};
}

/** Fragments that browsers handle without a matching `id`, or that belong to client-side routers. */
export function isSpecialFragment(hash: string): boolean {
  return hash === "" || hash === "top" || hash.startsWith(":~:") || hash.startsWith("/") || hash.startsWith("!");
}
