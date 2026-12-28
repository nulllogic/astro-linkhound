import assert from "node:assert/strict";
import {mkdir, mkdtemp, readFile, rm, writeFile} from "node:fs/promises";
import {tmpdir} from "node:os";
import path from "node:path";
import {after, afterEach, beforeEach, describe, it} from "node:test";

import {build} from "astro";

import {updateAgentsFile} from "../dist/ai/agents.js";
import {buildReport} from "../dist/ai/report.js";
import {checkSite} from "../dist/check.js";
import linkhound from "../dist/index.js";
import {statLines} from "../dist/report.js";

const REPORT = ".astro/integrations/astro-linkhound/output.json";

let dir;
beforeEach(async () => { dir = await mkdtemp(path.join(tmpdir(), "linkhound-report-")); });
afterEach(() => rm(dir, {recursive: true, force: true}));

async function check(files, options) {
  for (const [file, content] of Object.entries(files)) {
    await mkdir(path.dirname(path.join(dir, file)), {recursive: true});
    await writeFile(path.join(dir, file), content);
  }
  return checkSite({distDir: dir, base: "/", trailingSlash: "always"}, options);
}

describe("statistics and report", () => {
  it("counts every link once and groups broken targets", async () => {
    const result = await check({
      "index.html": `<a href="/blog">no slash and no id</a><a href="/blog#nope">warning and error</a><a href="/gone/">x</a>
        <img src="/gone.png"><a href="https://external.dev/">e</a><a href="/skip/">s</a><a href="/blog/">ok</a>`,
      "blog/index.html": `<a href="/gone/">x</a><a href="/gone/">x</a>`,
    }, {ignore: "/skip/"});
    assert.deepEqual(result.stats, {
      total: 8, working: 1, broken: 5, warnings: 1, unchecked: 1, ignored: 1, internal: 7, external: 1,
      byKind: {navigation: 7, media: 1, resources: 0, embeds: 0, social: 0},
    });

    const report = await buildReport(result);
    assert.equal(report.status, "failed");
    assert.equal(report.message, "5 broken links and 1 warning: 7 checked links on 2 pages. 1 external link not checked.");
    assert.deepEqual(report.brokenTargets[0], {url: "/gone/", reason: "not found (404)", linkCount: 3, pages: ["/", "/blog/"]});
    assert.equal(report.stats.pagesWithProblems, 2);
  });

  it("does not say passed when nothing was checked", async () => {
    const report = await buildReport(await check({"index.html": `<a href="https://external.dev/">e</a>`}));
    assert.equal(report.status, "nothing-checked");
    assert.equal(report.message, "No links were checked on 1 page. 1 external link not checked.");
  });

  it("never rounds up to 100%", () => {
    const lines = statLines({total: 5000, working: 4999, broken: 1, warnings: 0, unchecked: 0, ignored: 0, internal: 5000, external: 0, byKind: {navigation: 5000, media: 0, resources: 0, embeds: 0, social: 0}}).join("\n");
    assert.match(lines, /working .* 99\.9%/);
    assert.match(lines, /broken .* <0\.1%/);
  });
});

describe("AGENTS.md", () => {
  const file = () => path.join(dir, "AGENTS.md");

  it("creates the file, then leaves it alone", async () => {
    assert.equal(await updateAgentsFile(dir, REPORT), "created");
    assert.match(await readFile(file(), "utf8"), /output\.json/);
    assert.equal(await updateAgentsFile(dir, REPORT), "unchanged");
  });

  it("only touches its own block, next to the one of astro-kompressor", async () => {
    const before = "# My site\n\n<!-- astro-kompressor:start -->\nkeep\n<!-- astro-kompressor:end -->\n";
    await writeFile(file(), before);
    assert.equal(await updateAgentsFile(dir, "old/path.json"), "updated");
    assert.equal(await updateAgentsFile(dir, REPORT), "updated");
    const text = await readFile(file(), "utf8");
    assert.ok(text.startsWith(before));
    assert.equal(text.split("astro-linkhound:start").length, 2);
    assert.ok(!text.includes("old/path.json"));
  });

  it("does not write when a marker is missing", async () => {
    await writeFile(file(), "<!-- astro-linkhound:start -->\nmine");
    assert.equal(await updateAgentsFile(dir, REPORT), "broken-markers");
    assert.equal(await readFile(file(), "utf8"), "<!-- astro-linkhound:start -->\nmine");
  });
});

describe("astro build", () => {
  // Inside the repository, so the pages can resolve astro
  const root = path.resolve(import.meta.dirname, "fixtures/tmp-site");
  after(() => rm(root, {recursive: true, force: true}));

  const run = async (page, options) => {
    await mkdir(path.join(root, "src/pages"), {recursive: true});
    await writeFile(path.join(root, "src/pages/index.astro"), page);
    await build({root, configFile: false, logLevel: "silent", integrations: [linkhound({logging: false, ...options})]});
  };
  const report = async () => JSON.parse(await readFile(path.join(root, REPORT), "utf8"));

  it("writes output.json and AGENTS.md", async () => {
    await run(`<main id="main"><a href="#main">ok</a></main>`, {agentsMd: true});
    assert.equal((await report()).status, "passed");
    assert.match(await readFile(path.join(root, "AGENTS.md"), "utf8"), /astro-linkhound:start/);
  });

  it("writes the report before failOnBroken stops the build", async () => {
    await assert.rejects(run(`<a href="/gone/">x</a>`, {failOnBroken: true}), /Found 1 broken link/);
    assert.equal((await report()).status, "failed");
  });

  it("removes the report of an earlier build when a build fails", async () => {
    await run(`<main id="main"><a href="#main">ok</a></main>`);
    await assert.rejects(run(`---\nthrow new Error("boom");\n---`));
    await assert.rejects(report(), {code: "ENOENT"});
  });

  it("writes nothing with report: false", async () => {
    await rm(path.join(root, REPORT), {force: true});
    await run(`<a href="/gone/">x</a>`, {report: false, agentsMd: true});
    await assert.rejects(report(), {code: "ENOENT"});
  });
});
