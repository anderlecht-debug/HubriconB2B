#!/usr/bin/env node
/**
 * Asks for software as owners say them, put to the composer (lib/compose.js), and what comes back set beside what was asked for.
 *
 *   node scripts/trial/software_bench.mjs [--all] [--file held-out.json] [--check]
 *
 * right            the thing they named, every part they named, the screen that shows it, and it can be laid down and drawn
 * asked for more   it said it couldn't read it, or was not sure enough to offer it: the owner is asked to say it another way
 * wrong            something else came back. Offered as sure (0.6 and up, what the gap box opens by itself), it is a confident wrong, the worst
 *
 * --check fails under the floor the last kept run set. --file scores another set, such as one held out. Invented words, no model, no network.
 */
import { readFileSync } from "node:fs";
import { seatOf, veil } from "../../lib/access.js";
import { checkSpec, compose } from "../../lib/compose.js";
import { ontologyOf } from "../../lib/ontology.js";
import { tryDraft } from "../../lib/software.js";
import { softwareScreen } from "../../lib/software_page.js";

const arg = (n) => { const i = process.argv.indexOf(n); return i < 0 ? null : process.argv[i + 1]; }, all = process.argv.includes("--all");
export const FLOOR = { right: 72, confident: 1 }, SURE = 0.6, DAY = "2026-12-22";
const names = ["Alder Pumps", "Birch Valves", "Cedar Tool", "Dover Foods"];
export const company = { rows: names.flatMap((who, i) => [1, 2, 3].map((j) => ({ line: i * 3 + j + 1, who, when: `2026-12-${String(8 + i * 3 + j).padStart(2, "0")}`, invoice: String(1000 + i * 3 + j), what: `Part ${j}`, code: `P${j}`, qty: 5 * j, unitCents: 900, cents: 4500 * j }))), bills: [], files: { invoices: "MADE-UP.csv" }, setup: {}, own: [], today: DAY };
const fold = (s) => String(s ?? "").toLowerCase().replace(/[_-]+/g, " ").trim(), plain = (s) => fold(s).replace(/ies$/, "y").replace(/(?<!s)s$/, "");

/** One ask scored: { score, sure, wrong: [what was off], spec }. */
export function score(ask, inputs = company) {
  const spec = compose(ask.words, { inputs, map: ontologyOf(inputs), today: DAY });
  if (!ask.of) return { score: !spec ? "right" : spec.sure < SURE ? "asked" : "wrong", sure: spec?.sure ?? null, spec, wrong: spec ? [`made ${spec.many}, where none was asked for`] : [] };
  if (!spec) return { score: "asked", sure: null, spec, wrong: ["nothing came back"] };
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
  return { score: !wrong.length ? "right" : spec.sure < SURE ? "asked" : "wrong", sure: spec.sure, spec, wrong };
}
export function run(file = new URL("../../data/software_asks.json", import.meta.url)) { return JSON.parse(readFileSync(file, "utf8")).asks.map((ask) => ({ ask, ...score(ask) })); }

if (import.meta.url === `file://${process.argv[1]}`) {
  const got = run(arg("--file") ?? undefined), n = (s, g) => got.filter((x) => x.score === s && (!g || x.ask.group === g)).length;
  for (const x of got) if (all || x.score !== "right") console.log(`${x.score === "wrong" ? "WRONG" : x.score.padEnd(5)} ${x.sure?.toFixed(2) ?? "  - "}  "${x.ask.words}"${x.wrong.length ? `\n              ${x.wrong.join("; ")}` : ""}`);
  for (const g of new Set(got.map((x) => x.ask.group))) console.log(`${g}: ${n("right", g)} right, ${n("wrong", g)} wrong, ${n("asked", g)} asked for more, of ${got.filter((x) => x.ask.group === g).length}`);
  console.log(`all: ${n("right")} right, ${n("wrong")} wrong (each offered as sure), ${n("asked")} asked for more, of ${got.length}. ${got.filter((x) => x.score === "right" && x.ask.of && x.sure >= SURE).length} of ${got.filter((x) => x.ask.of).length} for software opened with no question about what they meant`);
  if (process.argv.includes("--check") && (n("right") < FLOOR.right || n("wrong") > FLOOR.confident)) { console.error(`under the floor: ${FLOOR.right} right and at most ${FLOOR.confident} confident wrong`); process.exit(1); }
}
