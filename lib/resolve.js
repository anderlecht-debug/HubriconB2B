/**
 * The pipeline's join (docs/build/ONTOLOGY.md, "The pipeline, measured"): after each file is read on its own
 * (lib/importer.js), the names that are one thing are joined before the tables are built, the way the field guide's
 * pipelines clean each source and then join to one master list. The importer already makes one customer and one
 * supplier of a name typed with another case, punctuation or legal suffix (businessKey). This joins what is left:
 *
 *   joinBillItems(rows, bills)   a supplier bill line with no product code, matched by its words to one item that has
 *                                a code (on the invoices, or on that supplier's own coded bills). Joined only when one
 *                                item is plainly the match; a closer call is offered to the owner, never joined.
 *   nameProposals(rows, bills)   names that look like one business typed with a slip ("Harow Machine" beside
 *                                "Harlow Machine"): offered to the owner to join, never joined here.
 *   resolveInputs(inputs)        both, as the ontology applies them: { inputs (bills with codes filled), joined: [{
 *                                kind, from, to, why }], proposals: [{ kind, from, to, why, score }] }
 *
 *   joinedRows(inputs)           the joins the owner made (setup.aliases) applied to the rows, for the ontology
 *                                (lib/ontology.js) and every kept list (lib/own.js)
 *
 * Pure: no clock, no storage, no network.
 */
import { businessKey } from "./importer.js";

export const fold = (s) => String(s ?? "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/\s+/g, " ").trim();
/** How a product's name is said in words, whoever wrote it: "bx" is "box", "pk" is "pack", "gr" is "grade"; "of" and commas say nothing. */
export const SAME = { bx: "box", bxs: "box", pk: "pack", pkg: "pack", gr: "grade", ea: "each", ct: "count", pc: "piece", pcs: "piece", ft: "foot", in: "inch", gal: "gallon", lb: "pound", lbs: "pound" };
export const QUIET = new Set(["of", "a", "the", "and", "x", "with"]);
export const wordsOf = (name) => new Set(fold(name).replace(/[,;()"]/g, " ").split(/\s+/).map((w) => w.replace(/\.$/, "")).map((w) => SAME[w] ?? w).filter((w) => w && !QUIET.has(w)));
const overlap = (a, b) => { let n = 0; for (const w of a) if (b.has(w)) n++; return n / (a.size + b.size - n || 1); };

/** Joined by itself at this overlap or more, and this far clear of the next item; offered to the owner from OFFER. */
export const JOIN = 0.75, CLEAR = 0.15, OFFER = 0.5;

export function joinBillItems(rows = [], bills = []) {
  // the items that have a code, with the words each is called by, and which suppliers bill it
  const items = new Map();
  const add = (code, name, supplier) => {
    if (!code || !name) return;
    const x = items.get(code) ?? items.set(code, { code, names: new Map(), suppliers: new Set() }).get(code);
    x.names.set(name, wordsOf(name));
    if (supplier) x.suppliers.add(supplier);
  };
  for (const r of rows) add(r.code, r.what, null);
  for (const b of bills) add(b.code, b.what, b.supplier);
  const byName = new Map();
  for (const x of items.values()) for (const n of x.names.keys()) byName.set(fold(n), x.code);
  const joined = [], proposals = [], decided = new Map();
  const out = bills.map((b) => {
    if (b.code || !b.what) return b;
    const exact = byName.get(fold(b.what));
    if (exact) return { ...b, code: exact };
    if (!decided.has(`${b.supplier}\u0000${b.what}`)) {
      const w = wordsOf(b.what);
      // the supplier's own items first: a name it bills is far likelier to be one of its own
      const score = (pool) => pool.map((x) => ({ code: x.code, score: Math.max(...[...x.names.values()].map((n) => overlap(w, n))) })).sort((a, c) => c.score - a.score);
      let own = [...items.values()].filter((x) => x.suppliers.has(b.supplier));
      let scored = score(own);
      // none of its own is near: then any item with a code
      if (!scored.length || scored[0].score < OFFER) { own = []; scored = score([...items.values()]); }
      const [best, next] = scored;
      let code = null;
      if (best && best.score >= JOIN && (!next || best.score - next.score >= CLEAR)) { code = best.code; joined.push({ kind: "item", from: b.what, to: best.code, why: `${Math.round(best.score * 100)}% the same words${own.length ? `, and ${b.supplier} bills it` : ""}` }); }
      else if (best && best.score >= OFFER) proposals.push({ kind: "item", from: b.what, to: best.code, score: Math.round(best.score * 100) / 100, why: `${Math.round(best.score * 100)}% the same words${next && best.score - next.score < CLEAR ? `; ${next.code} is close too` : ""}` });
      decided.set(`${b.supplier}\u0000${b.what}`, code);
    }
    const code = decided.get(`${b.supplier}\u0000${b.what}`);
    return code ? { ...b, code } : b;
  });
  return { bills: out, joined, proposals };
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
  return { inputs: { ...inputs, bills: items.bills }, joined: items.joined, proposals: [...items.proposals, ...nameProposals(inputs.rows ?? [], inputs.bills ?? [])] };
}

/** At most this many other spellings a kind in the crosswalk. */
export const MAX_ALIASES = 500;
/**
 * The owner's joins (setup.aliases) applied to the rows themselves: a customer's other spelling becomes the spelling
 * it was joined to, a supplier's the same, and a bill line named another way takes the item it was joined to.
 */
export function joinedRows(inputs) {
  const al = inputs?.setup?.aliases;
  if (!al || typeof al !== "object") return inputs;
  const map = (k) => new Map(Object.entries(al[k] && typeof al[k] === "object" ? al[k] : {}).slice(0, MAX_ALIASES).filter(([, to]) => typeof to === "string").map(([from, to]) => [fold(from), to]));
  const cust = map("customer"), sup = map("supplier"), item = map("item");
  if (!cust.size && !sup.size && !item.size) return inputs;
  const spelled = (names, to) => names.find((n) => fold(n) === fold(to)) ?? to;
  const whos = [...new Set((inputs.rows ?? []).map((r) => r.who))], sups = [...new Set((inputs.bills ?? []).map((b) => b.supplier))];
  const rows = cust.size ? (inputs.rows ?? []).map((r) => (cust.has(fold(r.who)) ? { ...r, who: spelled(whos, cust.get(fold(r.who))) } : r)) : inputs.rows;
  const bills = (inputs.bills ?? []).map((b) => {
    let x = b;
    if (sup.has(fold(b.supplier))) x = { ...x, supplier: spelled(sups, sup.get(fold(b.supplier))) };
    if (!x.code && item.has(fold(x.what))) x = { ...x, code: item.get(fold(x.what)) };
    return x;
  });
  return { ...inputs, ...(inputs.rows ? { rows } : {}), ...(inputs.bills ? { bills } : {}) };
}

/** Names chosen for a list, as the owner's joins now have them. */
export function joinedNames(names, inputs) {
  const al = Object.entries(inputs?.setup?.aliases?.customer ?? {}).filter(([, to]) => typeof to === "string");
  if (!al.length) return names;
  const to = new Map(al.map(([from, name]) => [fold(from), fold(name)]));
  const whos = [...new Set((inputs.rows ?? []).map((r) => r.who))];
  return names.map((n) => { const t = to.get(fold(n)); return t ? whos.find((w) => fold(w) === t) ?? n : n; });
}
