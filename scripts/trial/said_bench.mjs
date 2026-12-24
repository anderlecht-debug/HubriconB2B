#!/usr/bin/env node
/**
 * What an owner says, and what is shown for it (docs/build/PROVING.md, "Hears the gap"): each sentence is put to "The nearest I have
 * ready" as the app does (lib/nearest.js), and the lists and boards shown are set beside the right one:
 *
 *   among   the right one is one of the three shown
 *   first   and it is the first
 *   none    nothing is shown, though we have it
 *
 * for the sentences we have a list or a board for; of the rest, `shown` is how many something is shown for. Nothing shown is ever called
 * right on the page, so there is no "wrong" to count: until 2026-12-23 one answer was held up as the one, and that was scored.
 *
 * Three sets, every sentence invented: `tester`, the 98 a tester put to it on 2026-12-22; `own`, written by the agent that
 * built the reader; `held`, written and judged by an agent that saw neither the reader nor its lessons. All three have been read and
 * worked on since, so none says how it hears a sentence nobody has seen: write a new set and pass it as --held for that.
 *
 *   node scripts/trial/said_bench.mjs [--misses tester,own] [--held <file>]
 */
import { existsSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";
import { nearestTo } from "../../lib/nearest.js";
import { COMPANIES } from "./companies.mjs";
import { inputsOf, withQuote } from "./ear.mjs";

const split = (s) => s.split("+").map((x) => x.split(/[|,]/));
const read = (rows) => rows.map((r) => (Array.isArray(r) ? { words: r[0], at: r[1], asks: split(r[2]), kinds: split(r[3]), part: r[4] ?? null } : r));
const FILE = new URL("./said.json", import.meta.url);
export const setsOf = (file = FILE) => Object.fromEntries(Object.entries(JSON.parse(readFileSync(file, "utf8"))).filter(([k]) => k !== "_about").map(([k, v]) => [k, read(v)]));

const RECIPE = { gone_quiet: "quiet", item_lapsed: "item", late_invoices: "late", prices_behind: "agreed", supplier_rises: "supplier", cost_up_price_not: "cost_up", never_arrived: "never_came", billed_twice: "twice", price_slips: "slips", never_bought: "never",
  biggest: "biggest", quotes: "quotes", margin_fell: "margin_fell", slow_payers: "slowpay", ordering_less: "less", opened: "opened" };
const READING = { slipping: "quiet", lapsed: "quiet", dropped: "dropped", stale_prices: "stale", slow_payers: "slowpay", supplier_rises: "supplier", running_low: "stock" };
const MEASURE = { days_past_usual: "quiet", days_since_order: "quiet", days_to_pay: "slowpay", days_since_item: "item", item_fit_pct: "never", days_of_stock: "stock" };
const NAMED = [[/^Buys .* no /, "but_not"], [/^Only buys one thing/, "one_thing"], [/^What .* bought/, "bought"], [/^Who (?:buys|bought) /, "buyers"], [/^How long suppliers take/, "lead_times"], [/^Not sold (?:in|since)/, "idle"], [/^Items that make the most/, "most_made"], [/^Best sellers/, "best"],
  [/^Slowest sellers/, "slow"], [/^Margin on each item/, "margins"], [/^Sales month by month/, "by_month"], [/^Under .* margin/, "thin"], [/^Ordered once/, "once"],
  [/^New customers since/, "opened"], [/^No order since/, "quiet"], [/^No .* since/, "item"], [/^Biggest customers since/, "biggest"], [/^Sales since/, "by_month"], [/^What came back/, "returns"]];
/** What a list is, in the sets' own words, whichever part it was built from. */
export function idOf(own) {
  if (!own) return null;
  if (own.recipe === "running_low") return own.inputs?.materials ? "material" : "stock";
  if (own.recipe === "month_by_month") return own.inputs?.by === "item" ? "by_item" : "by_customer";
  if (own.measure === "spend_change_pct") return own.op === "over" ? "more" : "less";
  if (own.measure === "days_since_order" && own.op === "under") return "ordered_lately";
  return RECIPE[own.recipe] ?? READING[own.reading] ?? MEASURE[own.measure] ?? NAMED.find(([re]) => re.test(own.name))?.[1] ?? own.name;
}

let files = null;
export const inputsAt = (at) => (files ??= { a: withQuote(inputsOf(COMPANIES.ashgrove)), c: withQuote(inputsOf(COMPANIES.corvale)) })[at];
/** Whether one thing shown is a right one for one thing asked: a board is right for any ask for software. */
const fits = (x, ids, kinds) => (x.kind === "software" ? kinds.includes("software") || ids.some((k) => k.startsWith("plan:") && k !== "plan:send") : ids.includes(idOf(x.own)));
export function score(set) {
  return set.map((s) => {
    const f = inputsAt(s.at), shown = nearestTo({ id: "g", words: s.words, at: f.asOf }, f);
    return { ...s, shown, ours: s.kinds.some((k) => k.includes("list") || k.includes("software")), at: shown.findIndex((x) => s.asks.some((ids, i) => fits(x, ids, s.kinds[i]))) };
  });
}
export function counts(rows) {
  const ours = rows.filter((r) => r.ours), rest = rows.filter((r) => !r.ours);
  return { ours: ours.length, among: ours.filter((r) => r.at >= 0).length, first: ours.filter((r) => r.at === 0).length, none: ours.filter((r) => !r.shown.length).length, rest: rest.length, shown: rest.filter((r) => r.shown.length).length };
}
export const report = (name, rows, c = counts(rows)) => `${name}: of ${c.ours} we have a list or a board for, the right one is among the three shown in ${c.among} and first in ${c.first}; nothing is shown for ${c.none}. Of the ${c.rest} nothing we have answers, something is shown for ${c.shown}`;

const here = fileURLToPath(import.meta.url);
if (process.argv[1] && path.resolve(process.argv[1]) === here) {
  const arg = (k) => { const i = process.argv.indexOf(k); return i < 0 ? null : process.argv[i + 1]; }, sets = setsOf(), show = (arg("--misses") ?? "").split(",");
  const held = arg("--held");
  if (held && existsSync(held)) sets.held = read(JSON.parse(readFileSync(held, "utf8")));
  for (const [name, set] of Object.entries(sets)) {
    const rows = score(set);
    console.log(report(name, rows));
    if (show.includes(name)) for (const r of rows) if (r.ours && r.at) console.log(`    ${r.at < 0 ? "not shown" : `shown ${r.at + 1}`} | ${r.words} | wants ${r.asks.map((x, i) => `${x.join("/")}(${r.kinds[i].join("/")})`).join(" + ")} | ${r.shown.map((x) => x.name).join(" ; ")}`);
  }
}
