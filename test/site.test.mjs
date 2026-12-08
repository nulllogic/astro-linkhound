import assert from "node:assert/strict";
import {mkdir, mkdtemp, readFile, rm, writeFile} from "node:fs/promises";
import {createServer} from "node:http";
import {tmpdir} from "node:os";
import path from "node:path";
import {after, before, describe, it} from "node:test";

import {checkSite} from "../dist/check.js";

async function makeSite(files) {
  const dir = await mkdtemp(path.join(tmpdir(), "linkhound-"));
  for (const [file, content] of Object.entries(files)) {
    await mkdir(path.dirname(path.join(dir, file)), {recursive: true});
    await writeFile(path.join(dir, file), content);
  }
  return dir;
}

const problemsOf = (result) => result.problems.map((p) => `${p.page} ${p.severity} ${p.value} ${p.reason}`);

describe("checkSite (internal)", () => {
  let dir;
  before(async () => {
    dir = await makeSite({
      "index.html": `<a href="/blog/">blog</a><a href="/blog/post/#usage">ok</a><a href="/blog/post/#nope">x</a>
        <a href="#main">main</a><a href="#missing">x</a><a href="#top">top</a><main id="main"></main>
        <a href="mailto:a@b.c">m</a><a href="https://external.dev/">e</a><img src="/img/missing.png">`,
      "blog/index.html": `<a href="post/">rel</a><a href="../nope/">rel</a><a href="/drafts/">d</a>`,
      "blog/post/index.html": `<h2 id="usage">Usage</h2><a href="https://me.dev/blog/">self</a><a href="https://me.dev/gone/">self</a>`,
      "drafts/index.html": `<a href="/does-not-exist/">x</a>`,
    });
  });
  after(() => rm(dir, {recursive: true, force: true}));

  it("finds broken links, assets and fragments", async () => {
    const result = await checkSite({distDir: dir, base: "/", trailingSlash: "ignore", site: "https://me.dev"}, {ignorePages: "/drafts/**"});
    assert.deepEqual(problemsOf(result), [
      "/ error /blog/post/#nope no element with id=\"nope\" on the target page",
      "/ error #missing no element with id=\"missing\" on this page",
      "/ error /img/missing.png not found (404)",
      "/blog/ error ../nope/ not found (404)",
      "/blog/post/ error https://me.dev/gone/ not found (404)",
    ]);
    assert.equal(result.pages, 3);
    assert.equal(result.external, 0);
  });

  it("respects ignore and checkFragments", async () => {
    const result = await checkSite({distDir: dir, base: "/", trailingSlash: "ignore"}, {ignore: ["/img/**", /nope/], checkFragments: false});
    assert.deepEqual(problemsOf(result), ["/drafts/ error /does-not-exist/ not found (404)"]);
  });
});

describe("checkSite (external)", () => {
  let server;
  let origin;
  let dir;
  let cacheDir;
  const hits = new Map();
  let flaky = 0;

  before(async () => {
    server = createServer((req, res) => {
      hits.set(req.url, (hits.get(req.url) ?? 0) + 1);
      if (req.url === "/ok") return res.writeHead(200).end("ok");
      if (req.url === "/head-405") return res.writeHead(req.method === "HEAD" ? 405 : 200).end();
      if (req.url === "/flaky") return res.writeHead(flaky++ === 0 ? 503 : 200, {"retry-after": "0"}).end();
      if (req.url === "/forbidden") return res.writeHead(403).end();
      if (req.url === "/redirect") return res.writeHead(301, {location: "/ok"}).end();
      if (req.url === "/slow") return setTimeout(() => res.writeHead(200).end(), 500);
      res.writeHead(404).end();
    });
    await new Promise((r) => server.listen(0, "127.0.0.1", r));
    origin = `http://127.0.0.1:${server.address().port}`;
    const links = ["/ok", "/ok#frag", "/head-405", "/flaky", "/forbidden", "/redirect", "/missing", "/slow"]
      .map((p) => `<a href="${origin}${p}">x</a>`).join("\n");
    dir = await makeSite({"index.html": links, "other/index.html": `<a href="${origin}/ok">again</a>`});
    cacheDir = await mkdtemp(path.join(tmpdir(), "linkhound-cache-"));
  });
  after(async () => {
    server.close();
    await rm(dir, {recursive: true, force: true});
    await rm(cacheDir, {recursive: true, force: true});
  });

  const run = () => checkSite(
    {distDir: dir, base: "/", trailingSlash: "ignore", cacheFile: path.join(cacheDir, "links.json")},
    {checkExternalLinks: {timeout: 200, retries: 1}},
  );

  it("checks, retries and classifies external links", async () => {
    const result = await run();
    assert.deepEqual(problemsOf(result), [
      `/ warning ${origin}/forbidden 403 Forbidden: the server blocks automated checks, check by hand`,
      `/ error ${origin}/missing 404 Not Found`,
      `/ warning ${origin}/slow no response within 0.2s`,
    ]);
    assert.equal(result.external, 7);
    // Deduplicated across pages and fragments: one HEAD for /ok
    assert.equal(hits.get("/ok") >= 1 && hits.get("/ok") <= 2, true);
    assert.equal(hits.get("/head-405"), 2);
  });

  it("caches working links between builds", async () => {
    const cache = JSON.parse(await readFile(path.join(cacheDir, "links.json"), "utf8"));
    assert.deepEqual(Object.keys(cache.links).sort(), [`${origin}/flaky`, `${origin}/head-405`, `${origin}/ok`, `${origin}/redirect`]);
    const before = hits.get("/ok");
    await run();
    assert.equal(hits.get("/ok"), before);
  });
});
