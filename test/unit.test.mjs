import assert from "node:assert/strict";
import {describe, it} from "node:test";

import {createMatcher, globToRegExp} from "../dist/ignore.js";
import {checkInternalPath, createSiteIndex, normalizeBase} from "../dist/internal.js";
import {resolveLink} from "../dist/resolve.js";
import {pagePath, parseSrcset, scanHtml} from "../dist/scan.js";

describe("parseSrcset", () => {
  it("drops descriptors", () => {
    assert.deepEqual(parseSrcset("/a.webp 640w, /b.webp 1280w"), ["/a.webp", "/b.webp"]);
    assert.deepEqual(parseSrcset("a.png 1x,b.png 2x"), ["a.png", "b.png"]);
  });
  it("keeps commas inside URLs", () => {
    assert.deepEqual(parseSrcset("/img/w_100,h_50/a.jpg 1x, /img/w_200,h_100/a.jpg 2x"), ["/img/w_100,h_50/a.jpg", "/img/w_200,h_100/a.jpg"]);
  });
  it("handles URLs without descriptors", () => {
    assert.deepEqual(parseSrcset("a.png, b.png 2x"), ["a.png", "b.png"]);
  });
});

describe("ignore", () => {
  it("matches globs", () => {
    assert.ok(globToRegExp("https://example.com/**").test("https://example.com/a/b"));
    assert.ok(!globToRegExp("/blog/*").test("/blog/a/b"));
    assert.ok(globToRegExp("/blog/*").test("/blog/a"));
  });
  it("supports RegExp (even with g flag), functions and lists", () => {
    const m = createMatcher([/twitter\.com/g, (url, {page}) => page === "/x/" && url === "/y"]);
    assert.ok(m(["https://twitter.com/a"], "/"));
    assert.ok(m(["https://twitter.com/a"], "/"));
    assert.ok(m(["/y"], "/x/"));
    assert.ok(!m(["/y"], "/"));
  });
});

describe("resolveLink", () => {
  it("skips non-http schemes", () => {
    for (const v of ["mailto:a@b.c", "tel:123", "javascript:void(0)", "data:image/png;base64,AA"]) {
      assert.equal(resolveLink(v, "/").kind, "skip");
    }
  });
  it("resolves relative links against the page", () => {
    assert.deepEqual(resolveLink("../c?x=1#h", "/a/b/"), {kind: "internal", pathname: "/a/c", search: "?x=1", hash: "h"});
    assert.deepEqual(resolveLink("#top", "/a/"), {kind: "internal", pathname: "/a/", search: "", hash: "top"});
  });
  it("treats the site's own origin as internal", () => {
    assert.equal(resolveLink("https://me.dev/x", "/", "https://me.dev").kind, "internal");
    assert.deepEqual(resolveLink("//cdn.dev/x#y", "/"), {kind: "external", url: "https://cdn.dev/x"});
  });
  it("flags malformed URLs", () => {
    assert.equal(resolveLink("http://[bad", "/").kind, "invalid");
  });
});

describe("pagePath", () => {
  it("maps files to served paths", () => {
    assert.equal(pagePath("index.html", "", "ignore"), "/");
    assert.equal(pagePath("blog/index.html", "", "ignore"), "/blog/");
    assert.equal(pagePath("blog/index.html", "", "never"), "/blog");
    assert.equal(pagePath("about.html", "/docs", "ignore"), "/docs/about");
    assert.equal(pagePath("index.html", "/docs", "always"), "/docs/");
  });
  it("normalizes base", () => {
    assert.equal(normalizeBase("/"), "");
    assert.equal(normalizeBase("/docs/"), "/docs");
    assert.equal(normalizeBase("docs"), "/docs");
  });
});

describe("checkInternalPath", () => {
  const files = ["index.html", "about/index.html", "contact.html", "logo.svg", "Docs/Guide/index.html", "café/index.html"];
  const routes = [{pattern: /^\/api\/[^/]+\/?$/, prerendered: false, type: "endpoint"}];
  const site = (trailingSlash = "ignore", base = "") => createSiteIndex(files, base, trailingSlash, routes);

  it("finds pages and files", () => {
    for (const p of ["/", "/about/", "/about", "/contact", "/logo.svg", "/caf%C3%A9/"]) {
      assert.equal(checkInternalPath(site(), p).ok, true, p);
    }
  });
  it("reports missing files", () => {
    const r = checkInternalPath(site(), "/missing/");
    assert.equal(r.ok, false);
    assert.equal(r.severity, "error");
  });
  it("reports wrong letter case", () => {
    const r = checkInternalPath(site(), "/docs/guide/");
    assert.match(r.reason, /letter case.*\/Docs\/Guide\//);
  });
  it("enforces trailingSlash for pages only", () => {
    assert.equal(checkInternalPath(site("always"), "/about").severity, "warning");
    assert.equal(checkInternalPath(site("always"), "/logo.svg").ok, true);
    assert.equal(checkInternalPath(site("never"), "/about/").severity, "warning");
    assert.equal(checkInternalPath(site("never"), "/").ok, true);
  });
  it("accepts server-rendered routes", () => {
    assert.equal(checkInternalPath(site(), "/api/users").ok, true);
  });
  it("checks the base path", () => {
    assert.equal(checkInternalPath(site("ignore", "/docs"), "/docs/about/").ok, true);
    assert.match(checkInternalPath(site("ignore", "/docs"), "/about/").reason, /missing base path/);
    assert.equal(checkInternalPath(site("ignore", "/docs"), "/elsewhere/").severity, "warning");
  });
});

describe("scanHtml", () => {
  const html = `<!doctype html>
<html><head>
  <meta property="og:image" content="/og.png">
  <meta http-equiv="refresh" content="0; url=/new/">
  <link rel="preconnect" href="https://fonts.example">
  <link rel="stylesheet" href="/style.css">
</head><body>
  <h2 id="intro">Hi</h2>
  <a href="/a/">a</a> <a href=" /b/ " data-linkhound-ignore>b</a>
  <img src="/x.png" srcset="/x-1.png 1x, /x-2.png 2x">
  <pre><a href="/in-pre/">code</a></pre>
  <a name="legacy"></a>
  <script>const s = '<a href="/not-a-link/">';</script>
</body></html>`;
  const page = scanHtml(html, "post/index.html", "", "ignore");
  const values = page.links.map((l) => `${l.attribute} ${l.value}`);

  it("collects links from all URL attributes", () => {
    assert.deepEqual(values, [
      "a[href] /a/", "a[href] /in-pre/", "link[href] /style.css", "img[src] /x.png",
      "img[srcset] /x-1.png", "img[srcset] /x-2.png", "meta[og:image] /og.png", "meta[refresh] /new/",
    ]);
  });
  it("reports line and column", () => {
    const a = page.links.find((l) => l.value === "/a/");
    assert.deepEqual([a.line, a.column], [9, 3]);
  });
  it("collects anchors", () => {
    assert.deepEqual([...page.anchors].sort(), ["intro", "legacy"]);
  });
  it("honours <base href>", () => {
    assert.equal(scanHtml(`<base href="/root/"><a href="x">`, "a/index.html", "", "ignore").baseUrl, "https://linkhound.invalid/root/");
  });
});
