/**
 * The pipeline's join (docs/build/ONTOLOGY.md, "The pipeline, measured"): after each file is read on its own
 * (lib/importer.js), the names that are one thing are joined before the tables are built, the way the field guide's
 * pipelines clean each source and then join to one master list. The importer already makes one customer and one
 * supplier of a name typed with another case, punctuation or legal suffix (businessKey). This joins what is left:
 *
 *   joinBillItems(rows, bills)   a supplier bill line with no product code, matched to one item that has a code (on the
 *                                invoices, or on that supplier's own coded bills). Joined only when it has the same
 *                                words and the same numbers in another order; anything less is offered to the owner.
 *   twinProposals(rows, bills)   one item under two names or two codes: a supplier's own part number, an item sold
 *                                before and after its code changed, a line typed with no code. Offered, never joined.
 *   nameProposals(rows, bills)   names that look like one business typed with a slip ("Harow Machine" beside
 *                                "Harlow Machine"): offered to the owner to join, never joined here.
 *   resolveInputs(inputs)        both, as the ontology applies them: { inputs (bills with codes filled), joined: [{
 *                                kind, from, to, why }], proposals: [{ kind, from, said, to, why, score }] } (said: the
 *                                item's own name, where from is its code)
 *
 * A join the owner makes goes into setup.aliases, where the ontology reads it (lib/ontology.js). Pure: no clock,
 * no storage, no network.
 */
import { businessKey } from "./importer.js";
import { fold, QUIET, SAME } from "./trade_words.js";
import { certain, CLEAR, closest, OFFER, readName } from "./same_item.js";

export const wordsOf = (name) => new Set(fold(name).replace(/[,;()"]/g, " ").split(/\s+/).map((w) => w.replace(/\.$/, "")).map((w) => SAME[w] ?? w).filter((w) => w && !QUIET.has(w)));

const percent = (x) => `${Math.round(x * 100)}% alike`;

export function joinBillItems(rows = [], bills = []) {
  // the items that have a code, each by every name it is called, and which suppliers bill it
  const pool = new Map(), byName = new Map(), suppliers = new Map();
  const add = (code, name, supplier) => {
    if (!code || !name) return;
    if (supplier) (suppliers.get(code) ?? suppliers.set(code, new Set()).get(code)).add(supplier);
    if (pool.has(`${code}\u0000${name}`)) return;
    pool.set(`${code}\u0000${name}`, { ...readName(name), code });
    byName.set(fold(name), code);
  };
  for (const r of rows) add(r.code, r.what, null);
  for (const b of bills) add(b.code, b.what, b.supplier);
  const joined = [], proposals = [], decided = new Map(), all = [...pool.values()];
  const own = new Map();
  const ownOf = (s) => own.get(s) ?? own.set(s, all.filter((x) => suppliers.get(x.code)?.has(s))).get(s);
  const decide = (b) => {
    const read = readName(b.what);
    // the supplier's own items first: a name it bills is far likelier to be one of its own
    for (const [from, theirs] of [[ownOf(b.supplier), true], [all, false]]) {
      const same = new Set(from.filter((x) => certain(read, x)).map((x) => x.code));
      if (same.size === 1) { const code = [...same][0]; joined.push({ kind: "item", from: b.what, to: code, why: `the same words and sizes${theirs ? `, and ${b.supplier} bills it` : ""}` }); return code; }
    }
    const [hit] = closest([read], all, (x) => x.code);
    if (hit.best && hit.score >= OFFER && hit.score - hit.next >= CLEAR) proposals.push({ kind: "item", from: b.what, to: hit.best.code, score: hit.score, why: percent(hit.score) });
    return null;
  };
  const out = bills.map((b) => {
    if (b.code || !b.what) return b;
    const exact = byName.get(fold(b.what));
    if (exact) return { ...b, code: exact };
    const k = `${b.supplier}\u0000${b.what}`;
    if (!decided.has(k)) decided.set(k, decide(b));
    const code = decided.get(k);
    return code ? { ...b, code } : b;
  });
  return { bills: out, joined, proposals };
}

/** A supplier's cost for what is truly one item sits under what you sell it for, and not far under: else a box is set beside an each. */
const COST = { least: 0.1, most: 1.5 };
const middle = (xs) => { const s = xs.filter((x) => x > 0).sort((a, b) => a - b); return s.length ? s[Math.floor(s.length / 2)] : null; };

export function twinProposals(rows = [], bills = []) {
  const items = new Map();
  const at = (code, what) => { const id = code ?? what; return items.get(id) ?? items.set(id, { id, code: code ?? null, names: new Map(), sold: 0, first: null, last: null, prices: [], costs: [], orders: new Set() }).get(id); };
  for (const r of rows) {
    if (!r.what) continue;
    const x = at(r.code, r.what);
    x.sold += 1; x.names.set(r.what, (x.names.get(r.what) ?? 0) + 1);
    if (r.when && (!x.first || r.when < x.first)) x.first = r.when;
    if (r.when && (!x.last || r.when > x.last)) x.last = r.when;
    if (x.prices.length < 50) x.prices.push(r.unitCents);
    if (r.no) x.orders.add(r.no);
  }
  for (const b of bills) if (b.what && !b.credit) { const x = at(b.code, b.what); if (!x.sold) x.names.set(b.what, (x.names.get(b.what) ?? 0) + 1); if (x.costs.length < 50) x.costs.push(b.unitCents); }
  const nameOf = (x) => [...x.names].sort((a, b) => b[1] - a[1])[0][0];
  const sold = [...items.values()].filter((x) => x.sold).map((x) => ({ ...readName(nameOf(x)), x }));
  const out = [];
  const reads = [...items.values()].filter((x) => x.names.size).map((x) => ({ ...(sold.find((s) => s.x === x) ?? readName(nameOf(x))), x }));
  closest(reads, sold, (s) => s.x.id, (a, b) => a.x !== b.x && couldBe(a.x, b.x)).forEach((hit, i) => {
    if (!hit.best || hit.score < OFFER || hit.score - hit.next < CLEAR) return;
    const from = reads[i].x, to = hit.best.x;
    out.push({ kind: "item", from: from.id, ...(from.code ? { said: nameOf(from) } : {}), to: to.id, score: hit.score,
      why: `${percent(hit.score)}${!from.sold ? "; on your bills, never on an invoice under this name" : from.code && to.code ? `; the first was last sold ${from.last}, the second first sold ${to.first}` : ""}` });
  });
  return out;
}

/** Whether what the files say of two items allows them to be one, read from the first toward the second. */
function couldBe(from, to) {
  const cost = middle(from.sold ? [] : from.costs), price = middle(to.prices);
  if (cost && price && (cost < price * COST.least || cost > price * COST.most)) return false;
  if (!from.sold) return true;
  for (const o of from.orders) if (to.orders.has(o)) return false;
  // two codes the business gave are two items, unless one took over from the other
  if (from.code && to.code) return Boolean(from.last && to.first && from.last < to.first);
  // toward the one with a code; of two names with none, toward the one sold more
  return from.code ? false : to.code ? true : from.sold < to.sold || (from.sold === to.sold && from.id > to.id);
}

/** One slip between two names: a letter dropped, added, changed, or two swapped. */
function oneSlip(a, b) {
  if (a === b || Math.abs(a.length - b.length) > 1) return false;
  if (a.length === b.length) {
    const d = [...a].map((c, i) => (c !== b[i] ? i : -1)).filter((i) => i >= 0);
    return d.length === 1 || (d.length === 2 && d[1] === d[0] + 1 && a[d[0]] === b[d[1]] && a[d[1]] === b[d[0]]);
  }
  const [s, l] = a.length < b.length ? [a, b] : [b, a];
  for (let i = 0; i < l.length; i++) if (l.slice(0, i) + l.slice(i + 1) === s) return true;
  return false;
}

/** Each word starts with the same letter: a slip inside a word ("Harow"), not another word ("Tank" and "Bank"). */
const sameStarts = (a, b) => { const s = (n) => fold(n).replace(/[^a-z0-9 ]/g, " ").split(/\s+/).filter(Boolean).map((w) => w[0]).join(""); return s(a) === s(b); };

export function nameProposals(rows = [], bills = []) {
  const out = [];
  const look = (kind, names) => {
    const count = new Map();
    for (const n of names) if (n) count.set(n, (count.get(n) ?? 0) + 1);
    const list = [...count].map(([name, n]) => ({ name, n, key: businessKey(name) })).filter((x) => x.key.length >= 6);
    for (const x of list) for (const y of list) {
      // the rarer spelling toward the commoner; names of seven letters or more, and the slip inside a word, so "Ashby Tank" and "Ashby Bank" are left alone
      if (x === y || x.n > y.n || (x.n === y.n && x.name > y.name) || x.key.length < 7) continue;
      if (oneSlip(x.key, y.key) && sameStarts(x.name, y.name)) out.push({ kind, from: x.name, to: y.name, score: 0.9, why: `one letter apart; ${x.n} line${x.n === 1 ? "" : "s"} beside ${y.n}` });
    }
  };
  look("customer", rows.map((r) => r.who));
  look("supplier", bills.map((b) => b.supplier));
  return out;
}

export function resolveInputs(inputs = {}) {
  const items = joinBillItems(inputs.rows ?? [], inputs.bills ?? []);
  const asked = new Set(items.proposals.map((p) => p.from));
  const twins = twinProposals(inputs.rows ?? [], items.bills).filter((p) => !asked.has(p.from));
  return { inputs: { ...inputs, bills: items.bills }, joined: items.joined, proposals: [...items.proposals, ...twins, ...nameProposals(inputs.rows ?? [], inputs.bills ?? [])] };
}
