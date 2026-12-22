/**
 * What an owner could ask next, in Built beside the box a gap is said in: up to three sentences about their own items
 * and customers, each one Hubris builds a list from today, with somebody or something on it. An example of another
 * business's is read as a feature; one with your own best customer in it is a question you may well have.
 *
 *   triesFor({ inputs, asOf, gaps })  -> ["What did Calloway Precision buy this year?", ...]
 *
 * Each is put through the same reading as the owner's own words (lib/own_propose.js proposeForGaps) before it is
 * offered, so a tap never ends at "I can't build that". None is offered that they have said, or that would build a list they keep.
 *
 * Pure: no clock, no storage, no network.
 */
import { itemWords, proposeForGaps, regularItems } from "./own_propose.js";
import { sameList } from "./own.js";
import { fold } from "./own_intents.js";

export const MAX_TRIES = 3;
const DAY = 86400000;

function askable(rows, asOf) {
  const from = new Date(Date.parse(`${asOf}T00:00:00Z`) - 365 * DAY).toISOString().slice(0, 10), spent = new Map(), buyers = new Map();
  for (const r of rows) {
    if (!r.who || !r.when || r.when < from || r.when > asOf) continue;
    spent.set(r.who, (spent.get(r.who) ?? 0) + (r.cents ?? 0));
    const k = r.code ?? r.what;
    if (k) buyers.set(k, (buyers.get(k) ?? new Set()).add(r.who));
  }
  const biggest = [...spent].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null;
  // two things that go together: nearly everyone who buys the one buys the other, and at least three do not yet
  const items = regularItems(rows, asOf).slice(0, 8).filter((it) => buyers.has(it.code));
  let pair = null;
  for (const a of items) for (const b of items) {
    if (a === b || itemWords(a.what) === itemWords(b.what)) continue;
    const without = [...buyers.get(a.code)].filter((w) => !buyers.get(b.code).has(w)).length;
    const both = 1 - without / buyers.get(a.code).size;
    if (without >= 3 && both >= 0.5 && (!pair || both > pair.both)) pair = { a, b, both };
  }
  return [pair && `Who buys ${itemWords(pair.a.what)} but not ${itemWords(pair.b.what)}?`, biggest && `What did ${biggest} buy this year?`,
    "Who do I call this week?", "Which items sell best?", "How much did we sell this month against last month?"].filter(Boolean);
}

export function triesFor({ inputs = null, asOf = null, gaps = [] } = {}) {
  const rows = inputs?.rows ?? [];
  if (!rows.length || !asOf) return [];
  const said = new Set((Array.isArray(gaps) ? gaps : []).map((g) => fold(g?.words))), kept = Array.isArray(inputs.own) ? inputs.own : [], out = [];
  for (const words of askable(rows, asOf)) {
    if (out.length === MAX_TRIES) break;
    if (said.has(fold(words))) continue;
    const [p] = proposeForGaps({ inputs, asOf, gaps: [{ id: "try", words }] });
    if (p?.total && !kept.some((o) => sameList(o, p.own))) out.push(words);
  }
  return out;
}
