/**
 * The pipeline's join (docs/build/ONTOLOGY.md, "The pipeline, measured"): after each file is read on its own
 * (lib/importer.js), the names that are one thing are joined before the tables are built, the way the field guide's
 * pipelines clean each source and then join to one master list. The importer already makes one customer and one
 * supplier of a name typed with another case, punctuation or legal suffix (businessKey). This joins what is left:
 *
 *   joinBillItems(rows, bills, refused)   a supplier bill line with no product code, matched to one item that has a code
 *                                (on the invoices, or on that supplier's own coded bills). Joined only when the two names
 *                                read exactly the same (lib/same_item.js); anything less is offered to the owner.
 *   twinProposals(rows, bills)   one item under two names or two codes: a supplier's own part number ("1001 from
 *                                Fastco", since two suppliers can use one number), an item sold before and after its code
 *                                changed, a line typed with no code. Offered, never joined.
 *   nameProposals(rows, bills)   names that look like one business typed with a slip ("Harow Machine" beside
 *                                "Harlow Machine"), or one name ending in two kinds of company ("Harper Co" and
 *                                "Harper Inc"), or one cut short ("Larkmoor H.S." and "Larkmoor High School"), or both on
 *                                one invoice: offered to the owner to join, never joined here.
 *   resolveInputs(inputs)        both, as the ontology applies them: { inputs (bills with codes filled), joined: [{
 *                                kind, from, to, why }], proposals: [{ kind, from, said, to, why, score }] } (said: the
 *                                item's own name, where from is its code). The offers are worked out when first read:
 *                                only the map asks for them, and every list needs the rest.
 *   sheetNames(inputs)           the short names on their own sheets (setup.kinds linked to a customer, a supplier or an
 *                                item): the ones that can be one name only, joined, and the rest offered (lib/short_names.js)
 *   askedOnce(proposals)         the offers as they are asked: one name that could be several is one question
 *   apartKey(p), refusals(setup) one offer as one key, as setup.apart keeps each no; refusals reads them back:
 *                                (kind, a, b) => whether the owner said those two are not one, whichever came first
 *
 *   joinedRows(inputs)           the joins the owner made (setup.aliases) applied to the rows, for the ontology
 *                                (lib/ontology.js) and every kept list (lib/own.js)
 *   joinedList(o, files, joined) a kept list whose own words (its accounts, its item, a condition) follow those joins
 *   joins(aliases)               one kind's joins as a map, each followed to the name it goes by now
 *
 * Pure: no clock, no storage, no network.
 */
import { businessKey, companyKind } from "./importer.js";
import { mayBeOne, shortFor } from "./one_name.js";
import { markLines } from "./orders.js";
import { shortNames } from "./short_names.js";
import { fold, QUIET, SAME } from "./trade_words.js";
import { centsEach } from "./unit_cost.js";
import { CLEAR, differs, exactly, likeness, nearest, OFFER, readName, twoCodes } from "./same_item.js";

export const wordsOf = (name) => new Set(fold(name).replace(/[,;()"]/g, " ").split(/\s+/).map((w) => w.replace(/\.$/, "")).map((w) => SAME[w] ?? w).filter((w) => w && !QUIET.has(w)));

export const apartKey = (p) => `${p.kind}|${fold(p.from)}|${fold(p.to)}`;
export function refusals(setup) {
  // a part number refused under a supplier's old name is refused under the name it was joined to
  const joined = Object.entries(setup?.aliases?.supplier ?? {}).filter(([, to]) => typeof to === "string").map(([from, to]) => [` from ${fold(from)}`, ` from ${fold(to)}`]);
  const now = (key) => { for (const [from, to] of joined) key = key.split("|").map((x) => (x.endsWith(from) ? x.slice(0, -from.length) + to : x)).join("|"); return key; };
  const no = new Set((Array.isArray(setup?.apart) ? setup.apart : []).map((k) => now(String(k))));
  return (kind, a, b) => no.size > 0 && (no.has(now(apartKey({ kind, from: a, to: b }))) || no.has(now(apartKey({ kind, from: b, to: a }))));
}
/** A supplier's part number, said with whose it is. */
export const partOf = (code, supplier) => `${code} from ${supplier}`;

/**
 * What is worked out from one reading of a business's files, kept beside them: one screen asks for the same map many
 * times. It is held on the request's own object, so it goes with the request and two businesses never meet in it, and it
 * is worked out again when any part of the files or the setup is another thing, or another length, than it was. At most
 * `most` a reading, one for each other thing asked with it (a day).
 */
export function onceFor(make, most = 1) {
  const kept = new WeakMap();
  return (inputs, ...asked) => {
    if (!inputs || typeof inputs !== "object") return make(inputs, ...asked);
    const parts = [...asked];
    for (const o of [inputs, inputs.setup, inputs.setup?.aliases, inputs.setup?.entered]) for (const k in o) { const v = o[k]; parts.push(k, v, Array.isArray(v) ? v.length : null); }
    const had = kept.get(inputs) ?? kept.set(inputs, []).get(inputs), hit = had.find((x) => x.parts.length === parts.length && x.parts.every((p, i) => p === parts[i]));
    if (hit) return hit.value;
    const value = make(inputs, ...asked);
    if (had.length >= most) had.shift();
    had.push({ parts, value });
    return value;
  };
}

/** A property worked out the first time it is read. */
const later = (o, k, work) => { let v; return Object.defineProperty(o, k, { enumerable: true, get: () => (v ??= work()) }); };
/** How many offers wait at once, and how many names are weighed for them: the ones with the most money on them first. */
const WAITING = 100, WEIGHED = 3000;
/** The names of [{ name, cents, ...}] that are near one item of the pool and clear of every other, as offers. hopeless(r): known at a glance to be near none. */
function offersOf(names, pool, idOf, may, offer, hopeless = () => false) {
  const near = nearest(pool, idOf, may), out = [];
  for (const x of [...names].sort((a, b) => b.cents - a.cents).slice(0, WEIGHED)) {
    const r = { ...readName(x.name), x };
    if (hopeless(r)) continue;
    const hit = near(r);
    if (hit.best && hit.score >= OFFER && hit.score - hit.next >= CLEAR && out.push(offer(r, hit)) >= WAITING) break;
  }
  return out;
}
const few = (m, k, v) => { const l = m.get(k) ?? m.set(k, []).get(k); if (l.length < 50) l.push(v); };
const group = (m, k, v) => (m.get(k) ?? m.set(k, new Set()).get(k)).add(v);

/** A code no supplier would hit on by chance: letters, with a digit or a dash, four long or more. */
const CODED = /^(?=.*\p{L})(?=.*[\d-])[\p{L}\d][\p{L}\d./-]{3,}$/u;
export function joinBillItems(rows = [], bills = [], refused = () => false) {
  // every bill line has its code, as most files do: nothing to join and nothing to offer
  if (bills.every((b) => b.code || !b.what)) return { bills, joined: [], proposals: [] };
  // the items that have a code, by each name as it is written and as it reads, and which suppliers bill it
  const pool = new Map(), byName = new Map(), byRead = new Map(), suppliers = new Map(), named = new Map();
  const add = (code, name, supplier) => {
    if (!code || !name) return;
    if (supplier) group(suppliers, code, supplier);
    // a code's name is the same on nearly every line, so it is looked for under the code before a key is made of the two
    const known = named.get(code) ?? named.set(code, new Set()).get(code);
    if (known.has(name)) return;
    known.add(name);
    pool.set(`${code}\u0000${name}`, { code, name });
    group(byName, fold(name), code);
    group(byRead, exactly(name), code);
  };
  for (const r of rows) add(r.code, r.what, null);
  for (const b of bills) add(b.code, b.what, b.supplier);
  // a bill whose whole name for a thing is one of the shop's own codes: "SPR-2YD". A number alone may be the supplier's own, and a word alone is a word
  const byCode = new Map(); for (const r of rows) if (r.code && CODED.test(r.code)) group(byCode, fold(r.code), r.code);
  const joined = [], left = new Map(), costs = new Map(), decided = new Map();
  const decide = (b) => {
    for (const [codes, exact, coded] of [[byName.get(fold(b.what)), true], [byCode.get(fold(b.what)), false, true], [byRead.get(exactly(b.what)), false]]) {
      const all = [...(codes ?? [])].filter((c) => !refused("item", b.what, c)), theirs = all.filter((c) => suppliers.get(c)?.has(b.supplier));
      // one name two codes share is neither's, unless this supplier bills only one of them
      const code = theirs.length === 1 ? theirs[0] : all.length === 1 ? all[0] : null;
      if (code) { if (!exact) joined.push({ kind: "item", from: b.what, to: code, why: `${coded ? "its own code" : "the same name, written another way"}${theirs.length ? `, and ${b.supplier} bills it` : ""}` }); return code; }
    }
    return null;
  };
  const out = bills.map((b) => {
    if (b.code || !b.what) return b;
    const k = `${b.supplier}\u0000${b.what}`;
    if (!decided.has(k)) decided.set(k, decide(b));
    const code = decided.get(k);
    if (!code) { left.set(b.what, (left.get(b.what) ?? 0) + (b.cents ?? 0)); few(costs, b.what, centsEach(b)); }
    return code ? { ...b, code } : b;
  });
  return later({ bills: out, joined }, "proposals", () => {
    const all = left.size ? [...pool.values()].map((x) => ({ ...readName(x.name), code: x.code })) : [];
    const prices = new Map();
    if (left.size) for (const r of rows) if (r.code) few(prices, r.code, centsEach(r));
    const cost = new Map([...costs].map(([k, v]) => [k, half(v)])), price = new Map([...prices].map(([k, v]) => [k, half(v)]));
    return offersOf([...left].map(([name, cents]) => ({ name, cents })), all, (x) => x.code, (a, x) => !refused("item", a.name, x.code) && fair(cost.get(a.name), price.get(x.code)),
      (r, hit) => ({ kind: "item", from: r.name, to: hit.best.code, score: hit.score, why: differs(r, hit.best) }));
  });
}

/** A supplier's cost for what is truly one item sits under what you sell it for, and not far under: else a box is set beside an each. */
const COST = { least: 0.1, most: 1.5 };
const middle = (x, k) => (x.middle[k] ??= half(x[k]) ?? 0);
/** A cost that could be this price's: either may be unknown. */
const fair = (cost, price) => !cost || !price || (cost >= price * COST.least && cost <= price * COST.most);
const half = (xs) => { const s = xs.filter((x) => x > 0).sort((a, b) => a - b); return s.length ? s[Math.floor(s.length / 2)] : null; };

export function twinProposals(rows = [], bills = [], refused = () => false) {
  const items = new Map();
  const at = (id, code) => items.get(id) ?? items.set(id, { id, code: code ?? null, names: new Map(), sold: 0, cents: 0, first: null, last: null, prices: [], costs: [], orders: new Set(), middle: {} }).get(id);
  for (const r of rows) {
    if (!r.what) continue;
    const x = at(r.code ?? r.what, r.code);
    x.sold += 1; x.cents += r.cents ?? 0; x.names.set(r.what, (x.names.get(r.what) ?? 0) + 1);
    if (r.when && (!x.first || r.when < x.first)) x.first = r.when;
    if (r.when && (!x.last || r.when > x.last)) x.last = r.when;
    if (x.prices.length < 50) x.prices.push(centsEach(r));
    if (r.no) x.orders.add(r.no);
  }
  for (const b of bills) if (b.what && !b.credit) { const x = at(!b.code ? b.what : items.get(b.code)?.sold ? b.code : partOf(b.code, b.supplier), b.code); if (!x.sold) { x.cents += b.cents ?? 0; x.names.set(b.what, (x.names.get(b.what) ?? 0) + 1); } if (x.costs.length < 50) x.costs.push(centsEach(b)); }
  const nameOf = (x) => [...x.names].sort((a, b) => b[1] - a[1])[0][0];
  const named = [...items.values()].filter((x) => x.names.size), sold = named.filter((x) => x.sold);
  // a code still sold when the last new code first was took over from none, so nothing need be set beside it
  const lastNew = sold.reduce((d, x) => (x.code && x.first > d ? x.first : d), "");
  const asks = named.filter((x) => !x.sold || !x.code || (x.last && x.last < lastNew)).map((x) => ({ name: nameOf(x), cents: x.cents, item: x }));
  if (!asks.length) return [];
  const pool = sold.map((x) => ({ ...readName(nameOf(x)), item: x }));
  // an old code is only offered toward one first sold after it (couldBe): where those are few and none is near enough to
  // be offered, the rest of the pool need not be searched
  const newest = pool.filter((s) => s.item.code && s.item.first).sort((a, b) => (a.item.first < b.item.first ? 1 : a.item.first > b.item.first ? -1 : 0));
  const hopeless = (r) => {
    const from = r.x.item;
    if (!from.sold || !from.code) return false;
    for (let i = 0; i < newest.length && newest[i].item.first > from.last; i++) if (i >= FEW || likeness(r, newest[i]) >= OFFER) return false;
    return true;
  };
  return offersOf(asks, pool, (s) => s.item.id,
    ({ x: { item: from } }, { item: to }) => from !== to && !twoCodes(nameOf(from), nameOf(to)) && couldBe(from, to) && !refused("item", from.id, to.id),
    (r, hit) => {
      const from = r.x.item, to = hit.best.item;
      return { kind: "item", from: from.id, ...(from.code ? { said: r.name } : {}), to: to.id, score: hit.score,
        why: `${differs(r, hit.best)}${!from.sold ? "; on your bills, never on an invoice under this name" : from.code && to.code ? `; the first was last sold ${from.last}, the second first sold ${to.first}` : ""}` };
    }, hopeless);
}
/** So many newer codes are set beside an old one by themselves; past that the whole pool is searched as for any other. */
const FEW = 60;

/** Whether what the files say of two items allows them to be one, read from the first toward the second. */
function couldBe(from, to) {
  const cost = from.sold ? 0 : middle(from, "costs"), price = middle(to, "prices");
  if (!fair(cost, price)) return false;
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

/** Each word starts with the same letter: a slip inside a word ("Harow"), not another word ("Tank" and "Bank"); "Store 12" and "Store 13" are two. */
const sameDigits = (a, b) => a.replace(/\D/g, "") === b.replace(/\D/g, "");
const sameStarts = (a, b) => { const s = (n) => fold(n).replace(/[^a-z0-9 ]/g, " ").split(/\s+/).filter(Boolean).map((w) => w[0]).join(""); return s(a) === s(b); };

const listed = (xs) => (xs.length < 3 ? xs.join(" or ") : `${xs.slice(0, -1).join(", ")} or ${xs.at(-1)}`);

const listedAnd = (xs) => (xs.length < 2 ? String(xs[0]) : `${xs.slice(0, -1).join(", ")} and ${xs.at(-1)}`);

export function nameProposals(rows = [], bills = [], others = []) {
  const out = [];
  const look = (kind, names, papers = []) => {
    const count = new Map();
    for (const n of names) if (n) count.set(n, (count.get(n) ?? 0) + 1);
    const list = [...count].map(([name, n]) => ({ name, n, key: businessKey(name) })).filter((x) => x.key.length >= 6);
    // one name with two kinds of company after it, or one and none: the rarer toward the commoner, since they may well be two
    const alike = new Map();
    for (const [name, n] of count) { const k = businessKey(name); if (k) (alike.get(k) ?? alike.set(k, []).get(k)).push({ name, n, co: companyKind(name) }); }
    const ends = (x) => (x.co ? `one ends in ${x.name.trim().split(/\s+/).at(-1).replace(/[.,]+$/, "")}` : "one says no kind of company");
    for (const xs of alike.values()) if (new Set(xs.map((x) => x.co).filter(Boolean)).size > 1) {
      // one that says neither could be any of them: it is asked which, however many lines it is on, and never the other way round
      const [to, ...rest] = xs.filter((x) => x.co).sort((a, b) => b.n - a.n || (a.name < b.name ? -1 : 1)), all = [to, ...rest];
      for (const x of xs.filter((y) => !y.co)) for (const y of all) out.push({ kind, from: x.name, to: y.name, score: 0.9, either: all.map((z) => z.name), why: `it could be ${listed(all.map((z) => z.name))}; ${x.n} line${x.n === 1 ? "" : "s"} say${x.n === 1 ? "s" : ""} only "${x.name}"` });
      for (const x of rest) if (x.co !== to.co) out.push({ kind, from: x.name, to: to.name, score: 0.9, why: `the same name, but ${ends(x)} and ${ends(to)}; ${x.n} line${x.n === 1 ? "" : "s"} beside ${to.n}` });
    }
    // two names one slip apart read the same once some letter is left out of one or of both, so only those are set beside each other
    const near = new Map(), reads = (key) => new Set([key, ...Array.from(key, (_, i) => key.slice(0, i) + key.slice(i + 1))]);
    list.forEach((x, i) => { for (const k of reads(x.key)) (near.get(k) ?? near.set(k, []).get(k)).push(i); });
    for (const x of list) for (const j of [...new Set([...reads(x.key)].flatMap((k) => near.get(k)))].sort((a, b) => a - b)) {
      const y = list[j];
      // the rarer spelling toward the commoner; names of seven letters or more, and the slip inside a word, so "Ashby Tank" and "Ashby Bank" are left alone
      if (x === y || x.n > y.n || (x.n === y.n && x.name > y.name) || x.key.length < 7) continue;
      if (oneSlip(x.key, y.key) && sameDigits(x.key, y.key) && sameStarts(x.name, y.name)) out.push({ kind, from: x.name, to: y.name, score: 0.9, why: `one letter apart; ${x.n} line${x.n === 1 ? "" : "s"} beside ${y.n}` });
    }
    // one name cut short beside the same one whole, and two names on one invoice of one day: names that start with the same word are set beside each other
    const said = new Set(out.filter((p) => p.kind === kind).flatMap((p) => [`${p.from}|${p.to}`, `${p.to}|${p.from}`])), both = new Map();
    for (const xs of papers) for (let i = 0; i < xs.length; i++) for (let j = 0; j < i; j++) { const [a, b] = [xs[i], xs[j]]; (both.get(`${a.name}|${b.name}`) ?? both.set(`${a.name}|${b.name}`, []).get(`${a.name}|${b.name}`)).push(a.no); }
    const starts = Map.groupBy(list, (x) => x.name.trim().toLowerCase().split(/[^a-z0-9]+/)[0]);
    for (const xs of starts.values()) if (xs.length > 1 && xs.length <= 40) for (const [i, a] of xs.entries()) for (const b of xs.slice(0, i)) {
      if (a.key === b.key || said.has(`${a.name}|${b.name}`)) continue;
      const nos = [...new Set([...(both.get(`${a.name}|${b.name}`) ?? []), ...(both.get(`${b.name}|${a.name}`) ?? [])])].sort(), why = shortFor(a.name, b.name);
      if (!why && !(nos.length && mayBeOne(a.name, b.name))) continue;
      // toward the name written out in full
      const [from, to] = a.name.length < b.name.length ? [a, b] : [b, a];
      out.push({ kind, from: from.name, to: to.name, score: 0.9, why: [why, nos.length ? `both are on invoice${nos.length === 1 ? "" : "s"} ${listedAnd(nos.slice(0, 4))}${nos.length > 4 ? ` and ${nos.length - 4} more` : ""}` : `${from.n} line${from.n === 1 ? "" : "s"} beside ${to.n}`].filter(Boolean).join("; ") });
    }
  };
  // the invoices with more than one name on them
  const papers = new Map();
  for (const r of rows) if (r.invoice && r.who) { const k = `${r.invoice}|${r.when}`; (papers.get(k) ?? papers.set(k, new Map()).get(k)).set(r.who, { name: r.who, no: r.invoice }); }
  look("customer", rows.map((r) => r.who), [...papers.values()].filter((m) => m.size > 1).map((m) => [...m.values()]));
  look("supplier", [...bills, ...others].map((b) => b.supplier));
  return out;
}

/** As many names on their sheets as are looked up at once. */
const SHEET_NAMES = 5000;
/**
 * The names their own sheets give a customer, a supplier or an item, where the files have no such name: { joined, asks }.
 * Worked out from the files as they stand each time, never written into a sheet, so a name that could be one customer
 * today and could be two once a new one buys is asked about then. An item is only ever asked about: "Elbow 90" is short
 * for a size too.
 */
export function sheetNames(inputs = {}) {
  const setup = inputs.setup ?? {}, said = { customer: new Map(), supplier: new Map(), item: new Map() }, joined = [], asks = [];
  for (const [id, k] of Object.entries(setup.kinds ?? {})) for (const l of Array.isArray(k?.links) ? k.links : []) {
    const m = Object.hasOwn(said, l?.to) ? said[l.to] : null;
    if (m) for (const r of Array.isArray(setup.entered?.[id]) ? setup.entered[id] : []) { const v = r?.[l.by]; if (typeof v === "string" && v.trim() && (m.has(v) || m.size < SHEET_NAMES)) m.set(v, (m.get(v) ?? 0) + 1); }
  }
  if (!Object.values(said).some((m) => m.size)) return { joined, asks };
  const rows = inputs.rows ?? [], bills = inputs.bills ?? [], others = [...(inputs.pos ?? []), ...(inputs.sheet ?? [])], no = refusals(setup);
  const full = { customer: () => rows.map((r) => r.who), supplier: () => [...bills, ...others].map((b) => b.supplier), item: () => [...rows, ...bills].map((r) => r.what) };
  for (const [kind, m] of Object.entries(said)) {
    if (!m.size) continue;
    const names = [...new Set(full[kind]())].filter(Boolean), told = joins(setup.aliases?.[kind]), codes = kind === "item" ? new Map([...rows, ...bills].filter((r) => r.code && r.what).map((r) => [r.what, r.code])) : new Map(), has = new Set(kind === "item" ? [...codes.values()].map(fold) : []);
    const got = shortNames(names, new Map([...m].filter(([v]) => !told.has(fold(v)) && !has.has(fold(v)))), { refused: (a, b) => no(kind, a, codes.get(b) ?? b), askOnly: kind === "item" });
    for (const j of got.joined) joined.push({ kind, ...j, short: true });
    for (const p of got.asks) asks.push({ kind, ...p, to: codes.get(p.to) ?? p.to, short: true, score: 0.9 });
  }
  return { joined, asks };
}
/** The offers as they are asked. A short name that could be several is one question with a press for each and one for none: { ...offer, tos: [{ to, key }], key }. */
export function askedOnce(proposals) {
  const out = new Map();
  for (const p of proposals) {
    const k = p.short ? `${p.kind}|${fold(p.from)}|` : apartKey(p), had = out.get(k), one = { to: p.to, key: apartKey(p) };
    if (had) { had.tos.push(one); had.key = noneOf(p); } else out.set(k, { ...p, tos: [one], key: one.key });
  }
  return [...out.values()];
}
/** The no to every name one short name could be, as a key. */
export const noneOf = (p) => `${p.kind}|${fold(p.from)}|*`;

/** Their own names joined to the ones in their files, laid over the owner's own joins, which stand. */
const withNames = (inputs, joined) => {
  if (!joined.length) return inputs;
  const had = inputs.setup.aliases ?? {}, aliases = { ...had };
  for (const { kind, from, to } of joined) aliases[kind] = { ...(aliases[kind] ?? {}), [from]: to };
  return { ...inputs, setup: { ...inputs.setup, aliases } };
};
const resolved = onceFor((inputs) => {
  const names = sheetNames(inputs);
  const rows = inputs.rows ?? [], refused = refusals(inputs.setup), items = joinBillItems(rows, inputs.bills ?? [], refused);
  // nothing joined: the files as given, so what else was worked out from them is found again
  return later({ inputs: withNames(items.bills === inputs.bills ? inputs : { ...inputs, bills: items.bills }, names.joined), joined: names.joined.length ? [...items.joined, ...names.joined] : items.joined }, "proposals", () => {
    const asked = new Set(items.proposals.map((p) => p.from));
    return [...names.asks, ...items.proposals, ...twinProposals(rows, items.bills, refused).filter((p) => !asked.has(p.from)), ...nameProposals(rows, inputs.bills ?? [], [...(inputs.pos ?? []), ...(inputs.sheet ?? [])]).filter((p) => !refused(p.kind, p.from, p.to))];
  });
});
export const resolveInputs = (inputs = {}) => resolved(inputs);

/** At most this many other spellings a kind in the crosswalk. */
export const MAX_ALIASES = 2000;
/**
 * One kind's joins (setup.aliases[kind]) as a map: each other spelling, folded, to the name it goes by now. A join may
 * lead to one joined since (a customer renamed twice, a code changed twice), and is followed there, never in a circle.
 */
export function joins(m) {
  const one = new Map(Object.entries(m && typeof m === "object" ? m : {}).slice(0, MAX_ALIASES).filter(([, to]) => typeof to === "string").map(([from, to]) => [fold(from), to]));
  return new Map([...one].map(([from, to]) => { for (const seen = new Set([from]); one.has(fold(to)) && !seen.has(fold(to));) { seen.add(fold(to)); to = one.get(fold(to)); } return [from, to]; }));
}
/**
 * The owner's joins (setup.aliases) applied to the rows themselves: a customer's other spelling becomes the spelling
 * it was joined to, a supplier's the same, and a line that names an item another way, by its words or by another code,
 * takes the item it was joined to. A supplier's part number is joined for that supplier alone ("1001 from Fastco").
 */
export const joinedRows = onceFor((inputs) => markLines(joinedIn(inputs)));
const joinedIn = (inputs) => {
  const al = inputs?.setup?.aliases;
  if (!al || typeof al !== "object") return inputs;
  const cust = joins(al.customer), sup = joins(al.supplier), item = joins(al.item);
  if (!cust.size && !sup.size && !item.size) return inputs;
  const spelt = new Map(), spelled = (names, to) => {
    const had = spelt.get(names) ?? spelt.set(names, new Map()).get(names);
    return had.get(to) ?? had.set(to, names.find((n) => fold(n) === fold(to)) ?? to).get(to);
  };
  const whos = [...new Set((inputs.rows ?? []).map((r) => r.who))], sups = [...new Set((inputs.bills ?? []).map((b) => b.supplier))];
  const codes = new Map([...(inputs.rows ?? []), ...(inputs.bills ?? [])].filter((r) => r.code).map((r) => [fold(r.code), r.code]));
  const itemTo = (r, by) => item.get([...(r.code ? by.map((s) => partOf(r.code, s)) : []), r.code ?? r.what].map(fold).find((x) => item.has(x))) ?? null;
  const asItem = (r, by = []) => { const to = item.size ? itemTo(r, by) : null; return !to ? r : codes.has(fold(to)) ? { ...r, code: codes.get(fold(to)) } : r.code ? { ...r, code: null, what: to } : { ...r, what: to }; };
  const rows = cust.size || item.size ? (inputs.rows ?? []).map((r) => asItem(cust.has(fold(r.who)) ? { ...r, who: spelled(whos, cust.get(fold(r.who))) } : r)) : inputs.rows;
  const bills = (inputs.bills ?? []).map((b) => {
    let x = b;
    if (sup.has(fold(b.supplier))) x = { ...x, supplier: spelled(sups, sup.get(fold(b.supplier))) };
    return asItem(x, [x.supplier, b.supplier]);
  });
  // the stock count and the purchase orders name the same suppliers and items, so they follow too
  const theirs = (x) => { const y = sup.has(fold(x.supplier)) ? { ...x, supplier: spelled(sups, sup.get(fold(x.supplier))) } : x; return asItem(y, [y.supplier, x.supplier]); };
  const sheet = inputs.sheet?.length ? oneCount(inputs.sheet.map((s) => { const x = theirs(s); return { was: s, now: x.code ? x : { ...x, code: x.what } }; }), inputs) : inputs.sheet;
  const pos = inputs.pos?.map(theirs);
  // who to reach at a customer, kept under its old name, is who to reach under its new one
  const list = inputs.setup.accounts, known = new Set((Array.isArray(list) ? list : []).map((a) => fold(a?.name)));
  const accounts = Array.isArray(list) ? list.map((a) => { const to = cust.get(fold(a?.name)); return to && !known.has(fold(to)) ? { ...a, name: spelled(whos, to) } : a; }) : list;
  return { ...inputs, setup: { ...inputs.setup, ...(accounts ? { accounts } : {}) }, ...(inputs.rows ? { rows } : {}), ...(inputs.bills ? { bills } : {}), ...(sheet ? { sheet } : {}), ...(pos ? { pos } : {}) };
};

/**
 * A stock count's lines once two codes are one item: the last count of each code, brought forward to the later day by
 * what was bought and sold of that code in between, added into one line. Codes that nobody joined are left as they are.
 */
function oneCount(lines, { rows, bills }) {
  const by = new Map();
  for (const l of lines) (by.get(l.now.code) ?? by.set(l.now.code, []).get(l.now.code)).push(l);
  return [...by.values()].flatMap((ls) => {
    const last = new Map();
    // two lines of one code on one day are two shelves, and add up; a later day replaces an earlier one
    for (const l of ls) { const had = last.get(l.was.code); if (!had || l.was.counted > had.was.counted) last.set(l.was.code, l); else if (l.was.counted === had.was.counted) last.set(l.was.code, { ...had, was: { ...had.was, onHand: had.was.onHand + l.was.onHand } }); }
    if (last.size < 2) return ls.map((l) => l.now);
    const newest = [...last.values()].reduce((a, b) => (b.was.counted > a.was.counted ? b : a));
    const moved = (xs, code, from) => (xs ?? []).filter((r) => (r.code ?? r.what) === code && !r.credit && r.when > from && r.when <= newest.was.counted).reduce((n, r) => n + (r.qty ?? 0), 0);
    const onHand = [...last.values()].reduce((n, { was }) => n + was.onHand + moved(bills, was.code, was.counted) - moved(rows, was.code, was.counted), 0);
    return [{ ...newest.now, onHand }];
  });
}

/**
 * A kept list's own words, as the owner's joins now have them, so a list kept before a yes still finds what it named:
 * the accounts it is only for, the item it watches, and any condition on a name. A condition keeps its words and also
 * takes what those words now go by (also, read by lib/model.js matches). joined: the same files after joinedRows.
 */
export function joinedList(o, files, joined) {
  const al = files?.setup?.aliases;
  if (!o || !al || typeof al !== "object") return o;
  const cust = joins(al.customer), sup = joins(al.supplier), item = joins(al.item);
  if (!cust.size && !sup.size && !item.size) return o;
  // [what it was written as, what it goes by now], read off the files' own lines before and after the joins
  const pairs = { account: [...cust], supplier: [...sup], item: [] };
  if (item.size) for (const f of ["rows", "bills", "pos"]) (files[f] ?? []).forEach((r, i) => {
    const now = joined[f][i];
    if (now.code !== r.code || now.what !== r.what) for (const was of [r.code, r.what]) if (was) pairs.item.push([fold(was), now.code ?? now.what]);
  });
  const whos = [...new Set((joined.rows ?? []).map((r) => r.who))];
  const account = (v) => { const to = cust.get(fold(v)); return to ? whos.find((w) => fold(w) === fold(to)) ?? to : v; };
  const code = (v) => [...new Set(String(v).split(" + ").map((c) => pairs.item.find(([was]) => was === fold(c))?.[1] ?? c))].join(" + ");
  const supplier = (v) => { const to = sup.get(fold(v)); return to ? (joined.bills ?? []).find((b) => fold(b.supplier) === fold(to))?.supplier ?? to : v; };
  const now = { account, supplier, code };
  const named = (w) => (["=", "!="].includes(w?.op) && Object.hasOwn(now, w.property) ? { ...w, value: now[w.property](w.value) } : w);
  const meets = { "=": (a, b) => a === b, "!=": (a, b) => a === b, contains: (a, b) => a.includes(b), starts_with: (a, b) => a.startsWith(b) };
  const where = (w) => {
    const list = pairs[w.field === "code" ? "item" : w.field], hit = meets[w.op];
    const also = list && hit ? [...new Set(list.filter(([was]) => hit(was, fold(w.value))).map(([, to]) => fold(to)))] : [];
    return also.length ? { ...w, also } : w;
  };
  return { ...o, ...(Array.isArray(o.accounts) ? { accounts: [...new Set(o.accounts.map(account))] } : {}),
    ...(o.item?.code ? { item: { ...o.item, code: code(o.item.code) } } : {}),
    // a recipe's item is its code; a composed tool names things in its own filter
    ...(typeof o.inputs?.item === "string" ? { inputs: { ...o.inputs, item: code(o.inputs.item) } } : {}),
    ...(Array.isArray(o.tool?.where) ? { tool: { ...o.tool, where: o.tool.where.map(named), ...(Array.isArray(o.tool.any) ? { any: o.tool.any.map(named) } : {}) } } : {}),
    ...(Array.isArray(o.only) ? { only: o.only.map(named) } : {}),
    ...(o.query?.where ? { query: { ...o.query, where: o.query.where.map(where) } } : {}) };
}
