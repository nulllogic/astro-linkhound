import {readFile} from "node:fs/promises";
import path from "node:path";
import {parse, type HTMLElement} from "node-html-parser";

import type {LinkSource} from "./types.js";

export interface Link extends LinkSource {
  /** Navigations (`<a>`, `<area>`) get their `#fragment` checked. */
  navigation: boolean;
}

export interface Page {
  /** HTML file, relative to the build output, with `/` separators. */
  file: string;
  /** Path the page is served at, including the base, e.g. `/docs/guide/`. */
  path: string;
  /** URL that relative links in this page resolve against (honours `<base href>`). */
  baseUrl: string;
  links: Link[];
  /** Every `id` and `<a name>` in the page, for `#fragment` checks. */
  anchors: Set<string>;
}

/** Elements whose content is not HTML. `pre` and `noscript` are left out on purpose: links in them are real. */
const BLOCK_TEXT = {script: true, style: true};

/** `selector`, attribute, is it a navigation (fragment checked)? */
const ATTRIBUTES: [string, string, boolean][] = [
  ["a[href]", "href", true],
  ["area[href]", "href", true],
  ["link[href]", "href", false],
  ["img[src]", "src", false],
  ["img[srcset]", "srcset", false],
  ["source[src]", "src", false],
  ["source[srcset]", "srcset", false],
  ["script[src]", "src", false],
  ["iframe[src]", "src", false],
  ["video[src]", "src", false],
  ["video[poster]", "poster", false],
  ["audio[src]", "src", false],
  ["track[src]", "src", false],
  ["embed[src]", "src", false],
  ["object[data]", "data", false],
];

/** `<meta>` tags whose `content` is a URL (Open Graph, Twitter cards). */
const META_URL = new Set([
  "og:image", "og:image:url", "og:image:secure_url", "og:video", "og:video:url",
  "og:video:secure_url", "og:audio", "og:audio:url", "og:audio:secure_url", "og:url",
  "twitter:image", "twitter:image:src", "twitter:player",
]);

/** `<link rel>` values that point at an origin or a hint, not at a resource that must exist. */
const LINK_REL_SKIP = new Set(["preconnect", "dns-prefetch"]);

/** Elements with this attribute are not checked. */
export const IGNORE_ATTRIBUTE = "data-linkhound-ignore";

/** Splits a `srcset` into its URLs (descriptors such as `2x` or `640w` are dropped). */
export function parseSrcset(srcset: string): string[] {
  const urls: string[] = [];
  let i = 0;
  const n = srcset.length;
  while (i < n) {
    while (i < n && (/\s/.test(srcset[i]) || srcset[i] === ",")) i++;
    if (i >= n) break;
    let start = i;
    while (i < n && !/\s/.test(srcset[i])) i++;
    let url = srcset.slice(start, i);
    if (url.endsWith(",")) {
      // A URL directly followed by a comma has no descriptors
      url = url.replace(/,+$/, "");
    } else {
      // Skip the descriptors up to the next comma outside parentheses
      let depth = 0;
      while (i < n) {
        const c = srcset[i];
        if (c === "(") depth++;
        else if (c === ")") depth = Math.max(0, depth - 1);
        else if (c === "," && depth === 0) break;
        i++;
      }
    }
    if (url) urls.push(url);
  }
  return urls;
}

/** Path a file in the build output is served at, e.g. `blog/index.html` → `/docs/blog/`. */
export function pagePath(file: string, base: string, trailingSlash: "always" | "never" | "ignore"): string {
  let p: string;
  if (file === "index.html") p = "/";
  else if (file.endsWith("/index.html")) p = `/${file.slice(0, -"index.html".length)}`;
  else p = `/${file.replace(/\.html?$/, "")}`;
  if (trailingSlash === "never" && p.length > 1 && p.endsWith("/")) p = p.slice(0, -1);
  if (!base) return p;
  return p === "/" ? (trailingSlash === "never" ? base : `${base}/`) : `${base}${p}`;
}

function lineIndex(html: string): number[] {
  const starts = [0];
  for (let i = 0; i < html.length; i++) if (html.charCodeAt(i) === 10) starts.push(i + 1);
  return starts;
}

function position(starts: number[], offset: number): {line: number; column: number} {
  let lo = 0;
  let hi = starts.length - 1;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (starts[mid] <= offset) lo = mid;
    else hi = mid - 1;
  }
  return {line: lo + 1, column: offset - starts[lo] + 1};
}

/** Pulls the URL out of `<meta http-equiv="refresh" content="0; url=/new/">`. */
function refreshUrl(content: string): string | undefined {
  return /url\s*=\s*(['"]?)([^'"]+)\1/i.exec(content)?.[2].trim() || undefined;
}

export function scanHtml(html: string, file: string, base: string, trailingSlash: "always" | "never" | "ignore"): Page {
  const root = parse(html, {comment: false, blockTextElements: BLOCK_TEXT});
  const starts = lineIndex(html);
  const links: Link[] = [];
  const pathName = pagePath(file, base, trailingSlash);

  const add = (el: HTMLElement, attribute: string, value: string, navigation: boolean) => {
    const trimmed = value.trim();
    if (!trimmed) return;
    links.push({attribute, value: trimmed, navigation, ...position(starts, el.range[0])});
  };

  for (const [selector, attr, navigation] of ATTRIBUTES) {
    const tag = selector.slice(0, selector.indexOf("["));
    for (const el of root.querySelectorAll(selector)) {
      if (el.hasAttribute(IGNORE_ATTRIBUTE)) continue;
      if (tag === "link") {
        const rel = (el.getAttribute("rel") ?? "").toLowerCase().split(/\s+/);
        if (rel.some((r) => LINK_REL_SKIP.has(r))) continue;
      }
      const value = el.getAttribute(attr) ?? "";
      if (attr === "srcset") {
        for (const url of parseSrcset(value)) add(el, `${tag}[srcset]`, url, false);
      } else {
        add(el, `${tag}[${attr}]`, value, navigation);
      }
    }
  }

  for (const el of root.querySelectorAll("meta[content]")) {
    if (el.hasAttribute(IGNORE_ATTRIBUTE)) continue;
    const key = (el.getAttribute("property") ?? el.getAttribute("name") ?? "").toLowerCase();
    if (META_URL.has(key)) {
      add(el, `meta[${key}]`, el.getAttribute("content") ?? "", false);
    } else if ((el.getAttribute("http-equiv") ?? "").toLowerCase() === "refresh") {
      const url = refreshUrl(el.getAttribute("content") ?? "");
      if (url) add(el, "meta[refresh]", url, true);
    }
  }

  const anchors = new Set<string>();
  for (const el of root.querySelectorAll("[id]")) anchors.add(el.getAttribute("id")!);
  for (const el of root.querySelectorAll("a[name]")) anchors.add(el.getAttribute("name")!);

  // `<base href>` changes what relative links resolve against
  let baseUrl = pathName;
  const baseHref = root.querySelector("base[href]")?.getAttribute("href")?.trim();
  if (baseHref) baseUrl = new URL(baseHref, new URL(pathName, "https://linkhound.invalid")).href;

  return {file, path: pathName, baseUrl, links, anchors};
}

export async function scanFile(distDir: string, file: string, base: string, trailingSlash: "always" | "never" | "ignore"): Promise<Page> {
  const html = await readFile(path.join(distDir, file), "utf8");
  return scanHtml(html, file, base, trailingSlash);
}
