#!/usr/bin/env node
/**
 * What an owner says, and what they are answered (docs/build/PROVING.md, "Hears the gap"): each sentence is put to the gap
 * box as the app does (lib/owner_gaps.js gapsView) and the answer set beside the right one. Four counts that are never added up:
 *
 *   right   the list, the piece of software or the limit the sentence asks for; or, where nothing we have answers it, nothing claimed.
 *           A list or a board counts here when it is held up beside their words, which is all that happens before their press
 *   wrong   another list or kind of answer, held up as the one; or any whose "I took … to mean …" says something its list doesn't do (misTold)
 *   none    nothing held up where we have the right one: told it can't be made from those words yet, or only that they were kept
 *   unsure  asked back, nothing claimed (offered: the right one was among the choices)
 *
 * Three sets, every sentence invented: `tester`, the 98 a tester put to it on 2026-12-22; `own`, written by the agent that
 * built the reader; `held`, written and judged by an agent that saw neither the reader nor its lessons, and read once, when the
 * work was done (docs/build/PROVING.md has that score, the only one that says how it hears). Its misses have been read since, so it is a set like the others: write a new one and pass it as --held.
 *
 *   node scripts/trial/said_bench.mjs [--misses tester,own] [--held <file>]
 */
import { existsSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";
import { gapsView } from "../../lib/owner_gaps.js";
import { INTENTS } from "../../lib/own_intents.js";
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
const NAMED = [[/^Buys .* no /, "but_not"], [/^Only buys one thing/, "one_thing"], [/^What .* bought/, "bought"], [/^Who buys /, "buyers"], [/^How long suppliers take/, "lead_times"], [/^Not sold in/, "idle"], [/^Items that make the most/, "most_made"], [/^Best sellers/, "best"],
  [/^Slowest sellers/, "slow"], [/^Margin on each item/, "margins"], [/^Sales month by month/, "by_month"], [/^Under .* margin/, "thin"], [/^Ordered once/, "once"]];
/** What a list is, in the sets' own words, whichever part it was built from. */
export function idOf(own) {
  if (!own) return null;
  if (own.recipe === "running_low") return own.inputs?.materials ? "material" : "stock";
  if (own.recipe === "month_by_month") return own.inputs?.by === "item" ? "by_item" : "by_customer";
  if (own.measure === "spend_change_pct") return own.op === "over" ? "more" : "less";
  if (own.measure === "days_since_order" && own.op === "under") return "ordered_lately";
  return RECIPE[own.recipe] ?? READING[own.reading] ?? MEASURE[own.measure] ?? NAMED.find(([re]) => re.test(own.name))?.[1] ?? own.name;
}

/** Less is not stopped, stopped is not less, still is neither, a regular is not any customer, and slow to pay is not gone. Written apart from lib/taken.js, which it judges. */
const LESS = /\b(?:less|fewer|smaller|slow\w* down|cut\w* back)\b/i, GONE = /\b(?:stopp\w*|quit\w*|quiet|silent|gone|any ?more)\b/i;
export const notAlike = ({ said, as }) => (LESS.test(said) && /no order|none of it|not sold|stopped|quiet/i.test(as)) || (GONE.test(said) && /below|under their usual|biggest|days to pay/i.test(as)) || /\b(?:regulars?|loyal)\b/i.test(said.replace(/one of their regular items/i, "")) || (/\bstill (?:buy|order)/i.test(said) && /no order|none of it/i.test(as));
/** Each phrase told back as words the list does not say, or as the thing it is not. */
export const misTold = (took = [], shows = "") => took.filter((t) => !shows.toLowerCase().includes(t.as.toLowerCase()) || notAlike(t));

let files = null;
const inputsAt = (at) => (files ??= { a: withQuote(inputsOf(COMPANIES.ashgrove)), c: withQuote(inputsOf(COMPANIES.corvale)) })[at];
/** What one sentence is answered with: the first answer, whatever else it says it heard, the choices offered, and what it says it left out. */
export function answered(words, at) {
  const f = inputsAt(at), view = (gap) => { const v = gapsView({ gaps: [{ id: "g", words, at: f.asOf, ...gap }], inputs: f.inputs, asOf: f.asOf }); return { g: v.gaps[0], lists: v.ready.map((p) => ({ key: p.key, id: idOf(p.own) })) }; };
  const { g, lists } = view(), listed = lists.find((x) => x.key === (g.check?.key ?? "g:g"))?.id ?? null;
  const kind = g.kind ?? (g.guess ? "unsure" : listed ? "list" : g.plan ? (g.plan.id === "send" ? "limit" : "software") : g.waits ? "list" : g.near ? "unsure" : null);
  const main = kind === "list" ? { kind, id: listed ?? (g.waits ? "lead_times" : null) } : kind === "software" ? { kind, id: g.plan ? `plan:${g.plan.id}` : null } : kind === "limit" ? { kind, id: g.plan?.id === "send" || g.limit?.id === "send" ? "plan:send" : null } : { kind: kind === "unsure" && !g.guess && !(g.closest ?? g.near)?.length ? null : kind, id: null };
  const near = (g.closest ?? [...(g.guess ? [{ key: null }] : []), ...(g.near ?? [])]);
  const choices = kind === "unsure" ? [...(listed ? [listed] : []), ...near.map((n) => (n.key == null ? null : INTENTS.some((i) => i.key === n.key) ? view({ means: n.key }).lists[0]?.id : n.kind ?? n.key)).filter(Boolean)] : [];
  const also = Array.isArray(g.also) ? g.also.map((x) => (x.kind === "list" ? { kind: "list", id: lists.find((l) => l.key === x.key)?.id ?? null } : { kind: x.kind, id: null })) : lists.filter((x) => x.key !== "g:g").map((x) => ({ kind: "list", id: x.id }));
  return { main, also, choices, left: g.left ?? [], name: g.name, told: [g.check, ...(Array.isArray(g.also) ? g.also : []), ...(g.closest ?? [])].flatMap((x) => misTold(x?.took, x?.shows)) };
}
/** Whether an answer is a right one for one thing asked. */
function fits(a, ids, kinds) {
  if (a.kind === "list") return ids.includes(a.id);
  if (a.kind === "software") return kinds.includes("software") || ids.some((x) => x.startsWith("plan:"));
  if (a.kind === "limit") return kinds.includes("limit") || ids.includes("plan:send");
  return kinds.includes("none") || kinds.includes("limit");
}
export function score(set) {
  return set.map((s) => {
    const a = answered(s.words, s.at), k = s.asks.findIndex((ids, i) => fits(a.main, ids, s.kinds[i])), all = [a.main, ...a.also];
    const as = a.told.length ? "wrong" : a.main.kind === "unsure" ? (s.kinds.some((x) => x.includes("unsure")) ? "right" : "unsure") : k >= 0 ? "right" : a.main.kind ? "wrong" : "none";
    const offered = a.main.kind === "unsure" && s.asks.some((ids, i) => a.choices.some((c) => ids.includes(c) || (c === "software" && s.kinds[i].includes("software"))));
    const found = s.asks.filter((ids, i) => all.some((x) => x.kind && x.kind !== "unsure" && fits(x, ids, s.kinds[i]))).length;
    const extra = a.also.filter((x) => !s.asks.some((ids, i) => fits(x, ids, s.kinds[i]))).length;
    return { ...s, a, as, offered, found, extra, said: !s.part || a.left.length > 0 };
  });
}
const n = (rows, as) => rows.filter((r) => r.as === as).length;
export const counts = (rows) => ({ said: rows.length, right: n(rows, "right"), wrong: n(rows, "wrong"), none: n(rows, "none"), unsure: n(rows, "unsure"), offered: rows.filter((r) => r.as === "unsure" && r.offered).length });
/** Which of the four answers a sentence wants, by the first thing it asks. */
const wants = (r) => (r.kinds[0].includes("list") ? "a list" : r.kinds[0].includes("software") ? "software" : r.kinds[0].includes("limit") ? "a limit" : "nothing");
export function report(name, rows) {
  const say = (c) => `${c.said} said: ${c.right} right, ${c.wrong} wrong, ${c.none} not offered though we have it, ${c.unsure} unsure (the right one offered in ${c.offered})`, many = rows.filter((r) => r.asks.length > 1), part = rows.filter((r) => r.part);
  const out = [`${name}: ${say(counts(rows))}`];
  for (const w of ["a list", "software", "a limit", "nothing"]) { const xs = rows.filter((r) => wants(r) === w); if (xs.length) out.push(`  wanting ${w}: ${say(counts(xs))}`); }
  if (many.length) out.push(`  ${many.length} asking two or three things: every one found in ${many.filter((r) => r.found === r.asks.length).length}`);
  out.push(`  another thing claimed beside the first and not asked for: ${rows.filter((r) => r.extra).length}`);
  if (part.length) out.push(`  ${part.length} with a condition no list draws: said to be left out in ${part.filter((r) => r.said).length}`);
  return out.join("\n");
}

const here = fileURLToPath(import.meta.url);
if (process.argv[1] && path.resolve(process.argv[1]) === here) {
  const arg = (k) => { const i = process.argv.indexOf(k); return i < 0 ? null : process.argv[i + 1]; }, sets = setsOf(), show = (arg("--misses") ?? "").split(",");
  const held = arg("--held");
  if (held && existsSync(held)) sets.held = read(JSON.parse(readFileSync(held, "utf8")));
  for (const [name, set] of Object.entries(sets)) {
    const rows = score(set);
    console.log(report(name, rows));
    if (show.includes(name)) for (const r of rows) if (r.as !== "right" || r.found < r.asks.length || r.extra || !r.said) console.log(`    ${r.as}${r.offered ? ", offered" : ""} | ${r.words} | wants ${r.asks.map((x, i) => `${x.join("/")}(${r.kinds[i].join("/")})`).join(" + ")} | got ${r.a.main.kind ?? "nothing"} ${r.a.main.id ?? ""}${r.a.also.length ? ` also ${r.a.also.map((x) => x.id ?? x.kind).join(", ")}` : ""}${r.a.choices.length ? ` choices ${r.a.choices.join(", ")}` : ""}${r.a.left.length ? ` left out: ${r.a.left.join("; ")}` : ""}`);
  }
}
