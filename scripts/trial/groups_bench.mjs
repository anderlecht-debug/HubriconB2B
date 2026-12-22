#!/usr/bin/env node
/**
 * Free text sorted into groups (lib/sort_text.js; docs/build/ONTOLOGY.md): the 665 item names of 36 invented businesses
 * and 200 invented customer names, beside the group an agent put each in having seen the names of the groups and never
 * the code or its words (groups.json; where two groups were as fair, both count). "none" is an answer: the name says
 * nothing, or says it of something else ("Church Street Partners").
 *
 *   right   the same group, or left out where the answer is none      wrong   another group      missed   left out
 *
 * Every other business (in order of name) and every other customer was looked at while the words were written; the rest,
 * "unseen", were not, and were only ever counted.
 *
 *   node scripts/trial/groups_bench.mjs          (under a second)
 *   node scripts/trial/groups_bench.mjs --seen   and what it got wrong or missed of the half looked at
 */
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";
import { sorter } from "../../lib/sort_text.js";

const KEY = JSON.parse(readFileSync(new URL("./groups.json", import.meta.url), "utf8"));

export function runGroups() {
  const run = (kind, list, unseen) => { const sort = sorter(kind, list.map(([name]) => name)); return list.map(([name, want], i) => ({ kind, name, want, unseen: unseen(i), said: sort(name)?.group ?? "none" })); };
  return [...Object.keys(KEY.items).sort().flatMap((k, i) => run("item", KEY.items[k], () => i % 2 === 1)), ...run("customer", KEY.customers, (i) => i % 2 === 1)];
}
export function tally(runs) {
  const right = runs.filter((r) => r.want.includes(r.said)).length, missed = runs.filter((r) => r.said === "none" && !r.want.includes("none")).length;
  return { of: runs.length, right, wrong: runs.length - right - missed, missed };
}

if (path.resolve(process.argv[1] ?? "") === fileURLToPath(import.meta.url)) {
  const runs = runGroups();
  if (process.argv.includes("--seen")) for (const r of runs) if (!r.unseen && !r.want.includes(r.said)) console.log(`${r.kind} "${r.name}": said ${r.said}, is ${r.want.join(" or ")}`);
  for (const kind of ["item", "customer"]) for (const unseen of [false, true]) console.log(kind, unseen ? "unseen:   " : "looked at:", tally(runs.filter((r) => r.kind === kind && r.unseen === unseen)));
}
