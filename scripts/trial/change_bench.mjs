/**
 * How many ordinary change sentences land right (docs/build/BUILD.md, "Say what to change"). Each is put to a list on the invented wholesaler's
 * files, through the same reader the page uses (lib/change_said.js), and the list that comes out is held against the one a person would
 * have made by hand. A sentence nothing can be done with is right only when it is refused in a plain line.
 *
 *   node scripts/trial/change_bench.mjs            the count, and each one that missed
 *   node scripts/trial/change_bench.mjs --all      every sentence with what was heard
 *   node scripts/trial/change_bench.mjs --unseen   the 30 written after the rules
 */
import { changeSaid } from "../../lib/change_said.js";
import { knobsOf, turned } from "../../lib/knobs.js";
import { readOwn } from "../../lib/own.js";
import { OWNER_ID, picksOf } from "../../lib/work.js";
import { appOf } from "./serve.mjs";

/** Who an invented owner has working for them. */
const PEOPLE = [["p-office", "Priya Invented", "office", true], ["p-manager", "Dana Invented", "manager", true], ["p-sales", "Sam Invented", "sales", true]].map(([id, name, role, costs]) => ({ id, name, role, sees_costs: costs, sees_prices: true }));

const RISES = { recipe: "supplier_rises", inputs: { pct: 1 } }, LATE = { recipe: "late_invoices", inputs: {} }, QUIET = { recipe: "gone_quiet", inputs: {} }, BIG = { recipe: "biggest", inputs: {} };
/** [the list, the sentence, what should have moved]: null, it must refuse; "on", "off" or "undo", the button it means. */
export const SENTENCES = [
  [RISES, "only over ten percent", { pct: 10 }], [RISES, "only show me the ones that went up more than 5%", { pct: 5 }], [RISES, "make it 8 percent", { pct: 8 }], [RISES, "anything under 3 percent I don't care about", { pct: 3 }],
  [RISES, "send it to the office", { who: "p-office" }], [RISES, "give it to Priya", { who: "p-office" }], [RISES, "Dana should handle this", { who: "p-manager" }], [RISES, "every Friday", { every: "5" }],
  [RISES, "show it to me on Mondays", { every: "1" }], [RISES, "every morning", { every: "day" }], [RISES, "once a week is plenty", { every: "1" }], [RISES, "only when I open it", { every: "0" }],
  [RISES, "I don't want this on my Today", { every: "0" }], [RISES, "leave out Norden", { only: [["supplier", "!="]] }], [RISES, "just Norden", { only: [["supplier", "="]] }], [RISES, "sort by supplier", { order: "supplier:asc" }],
  [RISES, "biggest rise first", { order: "rise_pct:desc" }], [RISES, "put the ones that cost me the most on top", { order: "paid_more_usd:desc" }], [RISES, "only if it has cost me more than $500", { over: 500 }], [RISES, "nothing under 1000 dollars", { over: 1000 }],
  [RISES, "over ten percent, every Friday", { pct: 10, every: "5" }], [RISES, "over 5 percent and send it to Priya", { pct: 5, who: "p-office" }], [RISES, "too many of these", { pct: 2 }], [RISES, "email it to me every week", null],
  [RISES, "text Priya when one goes up", null], [RISES, "call it price watch", null], [RISES, "add a column for the phone number", null], [RISES, "show it twice a week", null], [RISES, "send it to Bob", null], [RISES, "undo that", "undo"],
  [RISES, "looks good, turn it on", "on"], [RISES, "I don't need this any more", "off"], [RISES, "make it red when it's over 20 percent", null],
  [LATE, "only the ones over 30 days late", { late_by: 30 }], [LATE, "more than two weeks", { late_by: 14 }], [LATE, "only over $1,000", { over: 1000 }], [LATE, "just the ones over 5k", { over: 5000 }], [LATE, "one line per customer", { by: "customer" }],
  [LATE, "oldest first", { order: "days_past_due:desc" }], [LATE, "biggest amount first", { order: "past_due_usd:desc" }], [LATE, "give this to the office every Monday", { who: "p-office", every: "1" }], [LATE, "sort them by customer", { order: "account:asc" }],
  [LATE, "a week late is fine, show me after ten days", { late_by: 10 }], [LATE, "sixty days or more", { late_by: 60 }], [LATE, "I only want the worst ones", { late_by: "up" }], [LATE, "make it a pie chart", null], [LATE, "charge them a late fee", null],
  [QUIET, "give them another two weeks before you tell me", { days: 14 }], [QUIET, "only customers who spend over $5,000", { over: 5000 }], [QUIET, "a month past their usual", { days: 30 }], [QUIET, "who spends the most first", { order: "spend_a_year_usd:desc" }], [QUIET, "assign it to Sam", { who: "p-sales" }],
  [QUIET, "every Tuesday morning", { every: "2" }], [QUIET, "fewer please", { days: "up" }], [QUIET, "call them for me", null], [BIG, "top 20", { top: 20 }], [BIG, "just the five biggest", { top: 5 }], [BIG, "over the last 6 months", { days: "180" }], [BIG, "this month", { days: "30" }], [BIG, "show me ten", { top: 10 }],
];
/** Written after the rules were, and counted once before anything was changed for them (docs/build/BUILD.md has that count). */
export const UNSEEN = [
  [RISES, "I only care if it's a big jump, like 15 percent", { pct: 15 }], [RISES, "bump it up to 4%", { pct: 4 }], [RISES, "have Priya look after this one", { who: "p-office" }], [RISES, "this should go to my office person", { who: "p-office" }], [RISES, "remind me Thursday mornings", { every: "4" }],
  [RISES, "I look at bills on Wednesdays so put it there", { every: "3" }], [RISES, "ignore anything from Norden, they always do this", { only: [["supplier", "!="]] }], [RISES, "group them by supplier", { order: "supplier:asc" }], [RISES, "don't bother me with small stuff", { pct: "up" }], [RISES, "tiny increases don't matter to me", { pct: "up" }],
  [RISES, "can Dana get this instead of me", { who: "p-manager" }], [RISES, "print it for me", null], [RISES, "raise my prices automatically", null], [RISES, "send the supplier a complaint", null], [RISES, "most recent ones at the top", { order: "went_up_days_ago:asc" }],
  [LATE, "nobody under $250", { over: 250 }], [LATE, "wait until they're three weeks late", { late_by: 21 }], [LATE, "ninety days past due only", { late_by: 90 }], [LATE, "add up each customer", { by: "customer" }], [LATE, "who owes the most should be first", { order: "past_due_usd:desc" }],
  [LATE, "Sam needs to see this on Fridays", { who: "p-sales", every: "5" }], [LATE, "send them a reminder", null], [LATE, "put a hold on their account", null], [LATE, "less than a month late", { only: [["days_past_due", "<"]] }], [QUIET, "leave it three weeks", { days: 21 }],
  [QUIET, "skip the little guys, under two thousand a year", { over: 2000 }], [QUIET, "my best customers on top", { order: "spend_a_year_usd:desc" }], [QUIET, "that's fine leave it on", "on"], [BIG, "I want to see twenty five of them", { top: 25 }], [BIG, "do it for the whole year", { days: "365" }],
];

const same = (got, want, own) => Object.keys(want).every((k) => (k === "only" ? want.only.every(([p, op], i) => got.only?.[i]?.property === p && got.only[i].op === op) && got.only?.length === want.only.length : want[k] === "up" ? got[k] > own[k] : String(got[k]) === String(want[k]))) && Object.keys(got).every((k) => Object.hasOwn(want, k));

export async function scored(sentences = SENTENCES) {
  const app = await appOf({ key: "ashgrove", lists: true }), inputs = await app.store.inputs(app.id), who = OWNER_ID;
  return sentences.map(([of, words, want]) => {
    const own = readOwn({ name: "The list", asked: "a list", ...of }, { rows: inputs.rows }).own, picks = picksOf(own, inputs, { me: { id: who, name: app.owner }, people: PEOPLE }), knobs = knobsOf(own, { inputs, picks, who }), at = Object.fromEntries(knobs.map((k) => [k.id, k.value]));
    const r = changeSaid(words, { own, as: {}, knobs, inputs, picks }), holds = !r.as || !turned(own, r.as, { inputs, picks, who }).say;
    const right = want === null ? !r.as && !r.press : typeof want === "string" ? r.press === want : Boolean(r.as && holds && same(r.as, want, at));
    return { of: of.recipe, words, want, got: r.as ?? r.press ?? null, heard: r.heard ?? r.why ?? "", right, holds };
  });
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const all = await scored(process.argv.includes("--unseen") ? UNSEEN : SENTENCES), wrong = all.filter((x) => !x.right);
  for (const x of process.argv.includes("--all") ? all : wrong) console.log(`${x.right ? "ok  " : "MISS"} ${x.of}: ${x.words}\n     wanted ${JSON.stringify(x.want)}, got ${JSON.stringify(x.got)}${x.holds ? "" : " (the list refuses it)"}\n     "${x.heard}"`);
  console.log(`${all.length - wrong.length} of ${all.length} change sentences land right (invented wholesaler, fixed rules, no model).`);
}
