#!/usr/bin/env node
/**
 * Asks for software as owners say them, put to the composer (lib/compose.js), and what comes back set beside what was asked for.
 *
 *   node scripts/trial/software_bench.mjs [--all] [--file held-out.json] [--check]
 *
 * Each is asked the way the app asks it (lib/took.js heardAs, then the draft it opens, lib/software.js draftOf):
 *
 * right      it opened with no question about what they meant, on the thing they named, with every part they named and the screen that shows it
 * asked      it was not sure (under 0.6): the nearest piece opens with one question. "whole" counts those that had it right all the same
 * nothing    no software came back at all: a list did, or no answer did
 * wrong      something else opened as sure, the worst there is
 *
 * --check fails under the floor the last kept run set. --file scores another set, such as one held out. Invented words, no model, no network.
 */
import { readFileSync } from "node:fs";
import { seatOf, veil } from "../../lib/access.js";
import { checkSpec } from "../../lib/compose.js";
import { ontologyOf } from "../../lib/ontology.js";
import { draftOf, tryDraft } from "../../lib/software.js";
import { softwareScreen } from "../../lib/software_page.js";
import { heardAs } from "../../lib/took.js";

const arg = (n) => { const i = process.argv.indexOf(n); return i < 0 ? null : process.argv[i + 1]; }, all = process.argv.includes("--all");
export const FLOOR = { right: 64, confident: 0 }, SURE = 0.6, DAY = "2026-12-22";
const names = ["Alder Pumps", "Birch Valves", "Cedar Tool", "Dover Foods"];
export const company = { rows: names.flatMap((who, i) => [1, 2, 3].map((j) => ({ line: i * 3 + j + 1, who, when: `2026-12-${String(8 + i * 3 + j).padStart(2, "0")}`, invoice: String(1000 + i * 3 + j), what: `Part ${j}`, code: `P${j}`, qty: 5 * j, unitCents: 900, cents: 4500 * j }))), bills: [], files: { invoices: "MADE-UP.csv" }, setup: {}, own: [], today: DAY };
const fold = (s) => String(s ?? "").toLowerCase().replace(/[_-]+/g, " ").trim(), plain = (s) => fold(s).replace(/ies$/, "y").replace(/(?<!s)s$/, "");

/** One ask scored: { score, sure, wrong: [what was off], spec }. */
export function score(ask, inputs = company) {
  const answer = heardAs({ id: "bench", words: ask.words, at: DAY }, { inputs, asOf: DAY }), heard = answer?.software ?? null, spec = heard ? draftOf(inputs, { words: ask.words }, DAY) : null;
  if (!ask.of) return { score: !spec ? "right" : spec.sure < SURE ? "asked" : "wrong", sure: spec?.sure ?? null, spec, wrong: spec ? [`made ${spec.many}, where none was asked for`] : [] };
  if (!spec) return { score: "nothing", sure: null, spec, wrong: [answer?.kind === "list" ? `a list came back: ${answer.name ?? "waiting on a file"}` : "nothing came back"] };
  const wrong = [], main = spec.kinds[0], place = spec.kinds.find((k) => k.is === "place"), one = plain(spec.one);
  if (!(one === plain(ask.of) || one.endsWith(` ${plain(ask.of)}`))) wrong.push(`about ${spec.one}, not ${ask.of}`);
  if (ask.place && plain(place?.one).split(" ").at(-1) !== plain(ask.place)) wrong.push(`laid on ${place?.one ?? "nothing"}, not ${ask.place}`);
  for (const r of ask.has) if (!spec.has[r]) wrong.push(`no ${r}`);
  for (const d of ask.draws) if (!spec.screens.some((s) => s.draws === d)) wrong.push(`no ${d} screen`);
  const steps = (main.def.properties[spec.has.state]?.choices ?? []).map(fold); for (const s of ask.states) if (!steps.includes(fold(s))) wrong.push(`no step ${s}`);
  for (const l of ask.links) if (!main.def.links.some((x) => x.to === l)) wrong.push(`not joined to their ${l}s`);
  const no = checkSpec(spec); if (no?.say) wrong.push(no.say);
  try { const t = tryDraft(inputs, spec, [], { at: `${DAY}T12:00:00Z`, day: DAY, me: { name: "Pat" } }); if (t.say) wrong.push(t.say); else { const ont = veil(ontologyOf(t.inputs), seatOf({ role: "owner" })); for (const s of spec.screens) softwareScreen(t.inputs, t.app.spec, { ont, seat: seatOf({ role: "owner" }), today: DAY, view: { s: s.id }, app: t.app, draft: { made: t.made, spec } }); } }
  catch (err) { wrong.push(`would not open: ${err.message}`); }
  return { score: spec.sure < SURE ? "asked" : wrong.length ? "wrong" : "right", sure: spec.sure, spec, wrong };
}
export function run(file = new URL("../../data/software_asks.json", import.meta.url)) { return JSON.parse(readFileSync(file, "utf8")).asks.map((ask) => ({ ask, ...score(ask) })); }

if (import.meta.url === `file://${process.argv[1]}`) {
  const got = run(arg("--file") ?? undefined), n = (s, g) => got.filter((x) => x.score === s && (!g || x.ask.group === g)).length;
  for (const x of got) if (all || x.score !== "right") console.log(`${x.score === "wrong" ? "WRONG" : x.score.padEnd(5)} ${x.sure?.toFixed(2) ?? "  - "}  "${x.ask.words}"${x.wrong.length ? `\n              ${x.wrong.join("; ")}` : ""}`);
  const line = (rows) => `${rows.filter((x) => x.score === "right").length} right, ${rows.filter((x) => x.score === "wrong").length} wrong and sure, ${rows.filter((x) => x.score === "asked").length} asked (${rows.filter((x) => x.score === "asked" && !x.wrong.length).length} whole), ${rows.filter((x) => x.score === "nothing").length} nothing, of ${rows.length}`;
  for (const g of new Set(got.map((x) => x.ask.group))) console.log(`${g}: ${line(got.filter((x) => x.ask.group === g))}`);
  console.log(`all: ${line(got)}`);
  if (process.argv.includes("--check") && (n("right") < FLOOR.right || n("wrong") > FLOOR.confident)) { console.error(`under the floor: ${FLOOR.right} right and at most ${FLOOR.confident} confident wrong`); process.exit(1); }
}
