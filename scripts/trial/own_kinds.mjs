#!/usr/bin/env node
/**
 * The bench for what only one business has (docs/build/PROVING.md, "Their own kinds"): sentences about an invented
 * shop's own machines, molds, permits and bee yards, put through the path a gap said in the app takes
 * (lib/own_propose.js proposeForGaps, lib/own_kind_lists.js), each list worked out on what was entered and set beside
 * the rows a sensible person would want. No AI is asked and nothing is spent.
 *
 * Every business, name and sentence is invented, all written by one AI model that had not seen the reader, so the
 * counts say how it does on these, not how owners talk. `practice` was looked at while the reader was built. `last` was
 * scored once unseen (docs/build/PROVING.md has that number, the only one that says how it does on new words) and has
 * been learned from since, so both now show only that nothing was lost. `roundabout` is practice's shops asked in a
 * busy owner's own way, a story and then the ask: the reader gets almost none of it, and it is here to count how often a
 * list that is not what was asked is said to be sure (0.6 and over), because then nobody asks again.
 *
 *   node scripts/trial/own_kinds.mjs             each set: right, another list, nothing (about 2 seconds)
 *   node scripts/trial/own_kinds.mjs --misses    each miss, by its sentence, but for the even positions of `roundabout`:
 *                                                the AI builder's scored test holds those back (scripts/trial/ai/own_kinds.mjs)
 */
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";
import { proposeForGaps } from "../../lib/own_propose.js";
import { ontologyOf } from "../../lib/ontology.js";
import { runTool } from "../../lib/tool.js";
import { SURE } from "../../lib/ai_build.js";

export const SETS = JSON.parse(readFileSync(new URL("./own_kinds.json", import.meta.url), "utf8"));
SETS.roundabout.businesses = SETS.practice.businesses;
/** The same shops asking for a board or a calendar (lib/board_views.js viewAsked): the view wanted, or null for none. Written beside the reader, so they show only that nothing was lost. */
export const VIEWS = { businesses: SETS.practice.businesses, sentences: [
  ["tannock", "put my trucks on a board by state", ["board by state"]], ["saltmere", "show my permits on a calendar", ["calendar by renew_by"]], ["osterfell", "I want our tanks on a kanban board", ["board by stage"]],
  ["corrowdale", "a calendar of when our sign permits expire", ["calendar by expires"]], ["tannock", "put my trucks on a calendar", null], ["tolliver", "we need a board for the presses by operator", null],
] };
/** The day every sentence is said, and the last day in each shop's files. */
export const DAY = "2026-11-30";

/** A shop's files as the app holds them: one plain invoice a customer, one bill a supplier, and what was entered. */
export function filesOf(b) {
  const line = (j) => ({ line: j + 2, what: "Standard part", code: "P1", qty: 1, unitCents: 100, cents: 100 });
  const rows = b.customers.map((who, j) => ({ ...line(j), who, when: DAY, invoice: String(j + 1) }));
  const bills = (b.suppliers ?? []).map((supplier, j) => ({ ...line(j), supplier, when: DAY, ordered: "2026-11-01", bill: String(j + 1) }));
  return { rows, bills, files: { invoices: "invoices.csv" }, setup: { kinds: b.kinds, entered: b.entered }, own: [] };
}

const low = (list) => list.map((x) => String(x).toLowerCase()).sort().join("|");
/** Each sentence with what was built and how it stands: right, another (another list, or one where none answers), nothing. */
export function score({ businesses, sentences }) {
  const at = Object.fromEntries(businesses.map((b) => [b.id, filesOf(b)]));
  return sentences.map(([id, words, want, first], i) => {
    const inputs = at[id], p = proposeForGaps({ inputs, asOf: DAY, gaps: [{ id: `g${i}`, words }] })[0] ?? null;
    const own = p?.own.tool && inputs.setup.kinds[p.own.tool.of] ? p.own.tool : null;
    const view = own?.blocks.find((b) => b.block === "board" || b.block === "calendar");
    const got = view ? [`${view.block} by ${view.by ?? view.date}`] : own ? runTool(own, ontologyOf(inputs, DAY)).blocks.find((b) => b.block === "table").rows.map((r) => r.title) : null;
    const right = want === null ? !p : Boolean(got && (first ? low([got[0]]) === low([first]) : low(got) === low(want)));
    return { words, want, got, name: p?.name ?? null, sure: p?.sure ?? null, as: right ? "right" : p ? "another" : "nothing" };
  });
}
/** The lists said with enough sureness that nothing asks again, and how many of them are not what was asked. */
export function surely(rows) {
  const sure = rows.filter((r) => r.name && r.sure >= SURE);
  return { said: sure.length, wrong: sure.filter((r) => r.as !== "right").length, wrongOfTheirs: sure.filter((r) => r.as !== "right" && r.got).length };
}
export function count(rows) {
  const of = (list) => ({ said: list.length, ...Object.fromEntries(["right", "another", "nothing"].map((k) => [k, list.filter((r) => r.as === k).length])) });
  return { asks: of(rows.filter((r) => r.want !== null)), none: of(rows.filter((r) => r.want === null)) };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  for (const [name, set] of Object.entries({ ...SETS, views: VIEWS })) {
    const rows = score(set), { asks, none } = count(rows), sure = surely(rows);
    console.log(`${name}: of ${asks.said} sentences what is kept can answer, ${asks.right} the right list, ${asks.another} another, ${asks.nothing} nothing; of ${none.said} it cannot, ${none.right} left alone, ${none.another} given a list; ${sure.said} said to be sure, ${sure.wrong} of them wrong`);
    if (process.argv.includes("--misses")) rows.forEach((r, i) => { if (r.as !== "right" && !(name === "roundabout" && i % 2 === 0)) console.log(`  ${r.words}\n    wanted ${r.want?.join(", ") ?? "nothing"}; got ${r.name ? `${r.name}: ${r.got?.join(", ") ?? "a list of another kind"}` : "nothing"}`); });
  }
}
