/**
 * What a list leaves out of what was asked (docs/build/BUILD.md): "late invoices since March" can be shown the late
 * invoices, which do not go by March, and the row says so before it is opened: "This one doesn't go by March."
 *
 *   leftOut(own, words, { inputs, asOf })  -> ["March", "Larkin Machine"]: what was understood and this list does not go by, [] for none
 *
 * Only what the readers of the words are sure of is ever named (lib/figures_said.js, lib/own_propose.js): a day, a
 * stretch of time, a percent, a top so many, dollars, a day of the week, and an item, a customer or a kind of customer
 * of theirs. Whether the list goes by it is read off the list itself, never off how it was found.
 *
 * Pure: no clock, no storage, no network.
 */
import { figuresSaid, sinceSaid, unitsSaid } from "./figures_said.js";
import { fold, spelled } from "./own_intents.js";
import { codesOf } from "./tool.js";
import { itemWords, namedIn } from "./own_propose.js";

/** Lists that set the last 4 weeks beside the 4 weeks before: "this month" is what they go by. */
const FOUR_WEEKS = /"(?:spend_change_pct|last_4_weeks_usd)"/;
/** Lists laid out month by month show any month or year asked about. */
const BY_MONTH = /"bucket":"month"|"month_by_month"/;
const NUMBER = /(?<![\w.])\d+(?:\.\d+)?(?![\w.])/g;
const DOLLARS = /\$\s?(\d[\d,]*(?:\.\d+)?)\s?(k\b|grand\b)?/gi;

export function leftOut(own, words, { inputs, asOf }) {
  const { asked: _a, name: _n, item_named: _i, every: _e, ...list } = own, said = JSON.stringify(list), text = spelled(words), out = [];
  // how many rows a list shows is no day and no percent of its own
  const numbersOf = (s) => [...s.matchAll(NUMBER)].map((m) => Number(m[0])), numbers = numbersOf(said.replace(/"limit":\d+/g, "")), has = (n, slack = 0) => numbers.some((x) => Math.abs(x - n) <= slack);
  // a day it starts from; the words that said it say no stretch of time as well
  const since = sinceSaid(text, asOf);
  if (since && !said.includes(since.day)) out.push(since.name);
  const rest = since ? since.rest : text, f = figuresSaid(rest), u = unitsSaid(rest);
  // "the last 90 days" is kept as the 89 before the last day
  const goes = (n) => has(n, 1.5) || (n >= 28 && n <= 31 && FOUR_WEEKS.test(said));
  if (u.days) { if (!goes(f.days)) out.push(u.days); }
  else if (u.period && !goes(f.period) && !BY_MONTH.test(said)) out.push(/\d/.test(u.period) ? `the ${u.period}` : u.period);
  if (u.pct && !has(f.pct)) out.push(u.pct);
  if (u.top && !numbersOf(said).includes(f.top)) out.push(u.top);
  for (const m of String(words).matchAll(DOLLARS)) { const n = Number(m[1].replace(/,/g, "")) * (m[2] ? 1000 : 1); if (!has(n)) out.push(`$${n.toLocaleString("en-US")}`); }
  if (u.weekday && own.every !== f.weekday) out.push(u.weekday);
  const it = namedIn(words, { inputs, asOf });
  for (const x of it.items) if (!codesOf(x.code).some((c) => said.includes(JSON.stringify(c).slice(1, -1)))) out.push(itemWords(x.what));
  for (const who of it.accounts) if (!said.includes(JSON.stringify(who))) out.push(who);
  if (it.called && !said.includes(it.called.word)) out.push(it.called.names.length === 1 ? it.called.names[0] : it.called.word);
  if (it.kind && !fold(said).includes(fold(it.kind))) out.push(it.kind);
  return [...new Set(out)];
}
