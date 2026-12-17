#!/usr/bin/env node
// File the hunt's report as GitHub issues, one per hunt, labelled `hunt` (docs/history/SUPPLY_VARIABILITY.md O12: alerts go to a
// GitHub issue). A failing hunt opens its issue, or adds the new run to the one already open; a hunt that passes
// again closes its open issue with the commit it passed on. The Claude run of the loop (docs/build/LOOP.md) reads
// the open issues and writes the fixes. Uses `gh api` (GH_TOKEN in CI).
//   node scripts/hunt/issue.mjs [--dry]
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
export const LABEL = "hunt";
export const titleOf = (name) => `Hunt: ${name}`;

/** The issue body: what failed, on which commit, how to run it again, and the lines that matter. */
export function bodyOf(r, sha) {
  const env = Object.entries(r.env ?? {}).map(([k, v]) => `${k}=${v} `).join("");
  return [
    `The nightly hunt failed on \`${sha.slice(0, 8)}\`: **${r.name}**.`,
    "",
    "Run it again:",
    "```",
    `${env}${r.cmd}`,
    "```",
    `or \`npm run hunt -- --only "${r.name}"\`.`,
    "",
    "<details><summary>What it printed (failures first, then the end)</summary>",
    "",
    "```",
    String(r.tail ?? "").slice(-60000),
    "```",
    "</details>",
    "",
    "A hunt failure is a counterexample: the code or a test assumed something that is not always true. Fix the",
    "assumption, never the hunt (CLAUDE.md: never weaken the check). docs/build/LOOP.md says how the loop takes it.",
  ].join("\n");
}

/** What to do for each result, given the open hunt issues: pure, so the test can hold it. */
export function plan(results, open, sha) {
  const byTitle = new Map(open.map((i) => [i.title, i]));
  const acts = [];
  for (const r of results) {
    if (r.ok === null) continue;
    const t = titleOf(r.name), i = byTitle.get(t);
    if (r.ok === false) acts.push(i ? { do: "comment", number: i.number, body: bodyOf(r, sha) } : { do: "open", title: t, body: bodyOf(r, sha) });
    else if (i) acts.push({ do: "close", number: i.number, body: `Passes again on \`${sha.slice(0, 8)}\`: closing.` });
  }
  return acts;
}

function repo() {
  if (process.env.GITHUB_REPOSITORY) return process.env.GITHUB_REPOSITORY;
  const url = execFileSync("git", ["remote", "get-url", "origin"], { cwd: ROOT, encoding: "utf8" }).trim();
  return url.replace(/\.git$/, "").split(/[/:]/).slice(-2).join("/");
}
const gh = (args, input) => execFileSync("gh", ["api", ...args], { encoding: "utf8", input });

function main(argv) {
  const report = JSON.parse(readFileSync(path.join(ROOT, ".cache/hunt/report.json"), "utf8"));
  const r = repo();
  const open = JSON.parse(gh([`repos/${r}/issues?labels=${LABEL}&state=open&per_page=100`]));
  const acts = plan(report.results, open, report.sha);
  for (const a of acts) {
    console.log(`issue: ${a.do} ${a.number ?? a.title}`);
    if (argv.includes("--dry")) continue;
    if (a.do === "open") gh(["-X", "POST", `repos/${r}/issues`, "--input", "-"], JSON.stringify({ title: a.title, body: a.body, labels: [LABEL] }));
    else if (a.do === "comment") gh(["-X", "POST", `repos/${r}/issues/${a.number}/comments`, "--input", "-"], JSON.stringify({ body: a.body }));
    else { gh(["-X", "POST", `repos/${r}/issues/${a.number}/comments`, "--input", "-"], JSON.stringify({ body: a.body })); gh(["-X", "PATCH", `repos/${r}/issues/${a.number}`, "--input", "-"], JSON.stringify({ state: "closed" })); }
  }
  if (!acts.length) console.log("issue: nothing to file");
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main(process.argv.slice(2));
