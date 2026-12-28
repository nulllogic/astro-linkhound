import {readFile, writeFile} from "node:fs/promises";
import path from "node:path";

import {PRESENTATION_GUIDE} from "./guide.js";

const START = "<!-- astro-linkhound:start -->";
const END = "<!-- astro-linkhound:end -->";

export type AgentsResult = "created" | "updated" | "unchanged" | "broken-markers";

/**
 * Adds the instructions to the site's AGENTS.md, between two markers.
 * Everything outside the markers stays byte for byte as it was.
 */
export async function updateAgentsFile(root: string, reportPath: string): Promise<AgentsResult> {
  const file = path.join(root, "AGENTS.md");
  const current = await readOptional(file);
  const block = agentsBlock(reportPath);

  if (current === undefined) {
    // "wx": never replace a file that appeared in the meantime
    await writeFile(file, block + "\n", {flag: "wx"});
    return "created";
  }

  const eol = current.includes("\r\n") ? "\r\n" : "\n";
  const text = block.replaceAll("\n", eol);
  const starts = current.split(START).length - 1;
  const ends = current.split(END).length - 1;

  let next: string;
  if (starts === 0 && ends === 0) {
    const gap = current === "" ? "" : current.endsWith("\n") ? eol : eol + eol;
    next = current + gap + text + eol;
  } else {
    const from = current.indexOf(START);
    const to = current.indexOf(END);
    if (starts !== 1 || ends !== 1 || to < from) return "broken-markers";
    next = current.slice(0, from) + text + current.slice(to + END.length);
  }

  if (next === current) return "unchanged";
  // Not through a temp file and rename: AGENTS.md may be a symlink
  await writeFile(file, next);
  return "updated";
}

/** Claude Code skips AGENTS.md when the folder has a CLAUDE.md that does not import it. */
export async function claudeIgnoresAgentsFile(root: string): Promise<boolean> {
  const files = await Promise.all(["CLAUDE.md", ".claude/CLAUDE.md", "CLAUDE.local.md"].map((name) => readOptional(path.join(root, name))));
  const found = files.filter((text) => text !== undefined);
  return found.length > 0 && !found.some((text) => /@\S*AGENTS\.md/.test(text) || text.includes(START));
}

function agentsBlock(reportPath: string): string {
  return [
    START,
    "## Link check (astro-linkhound)",
    "",
    `Every \`astro build\` checks the links of the site and writes the result to \`${reportPath}\` (relative to this file). After a build, also a failed one, read that file instead of parsing the build log and tell the user if the links are fine. If it does not exist, the check did not run: run the build first.`,
    "",
    ...PRESENTATION_GUIDE.map((line) => `- ${line}`),
    END,
  ].join("\n");
}

async function readOptional(file: string): Promise<string | undefined> {
  try {
    return await readFile(file, "utf8");
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return undefined;
    throw error;
  }
}
