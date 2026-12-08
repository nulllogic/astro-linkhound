/** Stand-in origin for the site being checked. `.invalid` can never be a real host. */
export const SITE_ORIGIN = "https://linkhound.invalid";

export type Target =
  | {kind: "skip"}
  | {kind: "invalid"; reason: string}
  /** `pathname` is still percent-encoded; `hash` is without `#`. */
  | {kind: "internal"; pathname: string; search: string; hash: string}
  /** Absolute URL without its `#fragment`. */
  | {kind: "external"; url: string};

const SCHEME = /^([a-z][a-z\d+.-]*):/i;

/**
 * Decides what a link points to.
 * @param baseUrl what relative links resolve against (page path or absolute URL)
 * @param siteOrigin origin of `site` from the Astro config: links to it are checked as internal
 */
export function resolveLink(value: string, baseUrl: string, siteOrigin?: string): Target {
  const scheme = SCHEME.exec(value)?.[1].toLowerCase();
  // mailto:, tel:, javascript:, data:, blob: … are not checked
  if (scheme && scheme !== "http" && scheme !== "https") return {kind: "skip"};

  let url: URL;
  try {
    url = new URL(value, new URL(baseUrl, SITE_ORIGIN));
  } catch {
    return {kind: "invalid", reason: "malformed URL"};
  }

  if (url.origin === SITE_ORIGIN || (siteOrigin && url.origin === siteOrigin)) {
    return {kind: "internal", pathname: url.pathname, search: url.search, hash: url.hash.slice(1)};
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") return {kind: "skip"};
  if (!url.hostname) return {kind: "invalid", reason: "missing host"};
  url.hash = "";
  return {kind: "external", url: url.href};
}
