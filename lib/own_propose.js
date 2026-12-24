/**
 * Built, ready before the owner lifts a finger (docs/build/FDE.md, "Ready on day one", 2026-12-13). Hagen: "Works
 * without AI; the owner's AI amplifies." Three lists proposed for Built, each one of lib/own.js's own kinds (a measure
 * with its line, or a shared reading), checked by lib/own.js readOwn and worked out by lib/own.js ownResult on the
 * owner's own file, with today's names. A proposal stays a proposal until the owner taps Keep in the signed-in app
 * (lib/owner_route.js); keeping one sends nothing, like every list (lib/own.js). What a kept list of costs or prices
 * shows is sealed on the Record by the agent's next run and counted once its month is read (lib/agent.js steps 3 and 4).
 *
 * Three sources, in this order, and no AI in any:
 *   1. what the owner told Hagen on the demo (lib/demo.js DISCOVERY: where their software makes them work its way, what
 *      they still do by hand, what they'd have built), carried into their setup (lib/discovery_carry.js) and read by
 *      plain word rules (INTENTS): an item of theirs named (who stopped buying it, or who never has), or stock,
 *      payments, a supplier's rises, prices, spending, reorders;
 *   2. what Hubris found in the owner's files (FOUND: prices behind cost, suppliers that went up, slow payers, accounts
 *      gone quiet), where today's list shows somebody; it used to act on these itself, and no longer does (lib/agent.js);
 *   3. the owner's own items, the one most of their accounts buy again and again first: "Who usually buys fryer oil and
 *      hasn't in over 20 days?", twice the gap most of its buyers keep.
 * A proposal's name, words and line are written here, never taken from a request: Keep names a proposal by its key and
 * the server works the proposals out again from the owner's own files (the red team's fix for kept lists, FDE.md).
 *
 *   discoveryOf(raw)                                   -> { bend, gaps, wish }: the answers by key, from setup.discovery
 *   proposeLists({ inputs, asOf, discovery, kept })    -> up to three, or one for each thing asked for on the call: { key, from, name, asked, why, said, when, own,
 *                                                         rows, total, needs }; `heard` names the answer it came from
 *   proposeForGaps({ inputs, asOf, gaps })              -> one for each gap said in the app that the word rules can build
 *   keysHeard(answer, { inputs, asOf })                 -> the keys of the lists one answer asks for
 *   keepProposal(list, key, proposals, at)              -> { list, kept } or { say }
 *
 * Pure: no clock, no storage, no network.
 */
import { PEOPLE, fitsWords, plainly, ruleOf } from "./shows.js";
import { DISCOVERY } from "./demo.js";
import { HEARD, HEARD_LEAD, INTENTS, fold, intentsIn, spelled } from "./own_intents.js";
import { asksIn } from "./own_asks.js";
import { askedWith, asksFor, bothHear, partsOf as partsSaid, wantsKind } from "./ear.js";
import { namesSteps } from "./takes.js";
import { figuresSaid, sinceSaid } from "./figures_said.js";
import { theirsIn } from "./their_names.js";
import { CUSTOMER_KINDS } from "./groups_book.js";
import { ownKindList } from "./own_kind_lists.js";
import { viewAsked } from "./board_views.js";
import { SHARED, mapShape } from "./ontology.js";
import { dayNo, partsOf, remember } from "./model.js";
import { itemSaid } from "./attack.js";
import { joinedRows } from "./resolve.js";
import { MAX_OWN, MEASURES, ownResult, ownSaid, readOwn, sameList, togetherSaid, toolOf } from "./own.js";
import { EACH, codesOf, propSaid } from "./tool.js";

// the answers proposals read and the lists their words become live in a file of their own, so the demo (a browser page)
// reads them without the server's modules (scripts/browser-graph.test.mjs)
export { HEARD, INTENTS };

const median = (xs) => { const s = [...xs].sort((a, b) => a - b); return s.length ? (s.length % 2 ? s[(s.length - 1) / 2] : (s[s.length / 2 - 1] + s[s.length / 2]) / 2) : null; };
const same = (a, b) => String(a ?? "").trim().toLowerCase() === String(b ?? "").trim().toLowerCase();
const WHEN = { day: "every morning", 1: "every Monday", 5: "every Friday" };
/** What one row of a list is, by the kind of thing the list is of. Never read from its sentence, which can name a supplier or a customer in passing. */
const ROW_IS = { customer: "account", accounts: "account", account: "account", order: "invoice", orders: "invoice", order_line: "invoice line", invoice_lines: "invoice line", return: "return", returns: "return", items: "item", stock: "item", item: "item", material: "material", materials: "material", price: "price", prices: "price", purchase_order: "item on order", purchase_orders: "item on order",
  po: "purchase order", supplier_bill: "bill line", bills: "bill line", supplier: "supplier", suppliers: "supplier", quote: "quote", quotes: "quote", job: "job", jobs: "job", payment: "payment", payments: "payment", agreed_price: "agreed price", answer: "answer", correction: "correction", quote_line: "quote line" };
const READING_IS = { running_low: "item", supplier_rises: "item" }, SEVERAL = { "item on order": "items on order" };
export function nounOf(own, map = SHARED) {
  const tool = own?.recipe ? toolOf(own) : own?.tool, kind = map.kinds[tool?.of], grid = tool?.blocks?.find((b) => b.block === "table" || b.block === "pivot");
  if (grid?.block === "pivot") { const by = grid.rows?.[0]; return by?.bucket ?? ROW_IS[by?.property] ?? propSaid(by?.property ?? "row"); }
  if (kind) return kind.own ? kind.name.toLowerCase() : ROW_IS[tool.of] ?? kind.name.toLowerCase();
  const by = own?.query?.group_by?.[0]?.split(":");
  if (own?.query) return by ? by[1] ?? ROW_IS[by[0]] ?? propSaid(by[0]) : ROW_IS[own.query.table] ?? "line";
  // a list kept by a measure this release doesn't know is held, and says so elsewhere
  return MEASURES[own?.measure] ? ROW_IS[MEASURES[own.measure].of] : READING_IS[own?.reading] ?? "account";
}
/** The same, several of them: "items on order". */
export const nounsOf = (own, map = SHARED) => { const one = nounOf(own, map), k = map.kinds[own?.tool?.of]; return k?.own && one === k.name.toLowerCase() ? k.plural.toLowerCase() : SEVERAL[one] ?? `${one}s`; };
/** Both, for a list as it is shown: `nouns` only where it is more than the one with an s on it. */
export const rowsSaid = (own, map = SHARED) => { const noun = nounOf(own, map), nouns = nounsOf(own, map); return { noun, ...(nouns === `${noun}s` ? {} : { nouns }) }; };

/** "Fryer oil, 35 lb jug" as an owner says it: "fryer oil". A word in capitals ("BBQ sauce", "DEF") keeps them. */
export function itemWords(what = "") {
  const s = String(what).split(",")[0].replace(/ \(\d+ items\)$/, "").trim();
  return /^[A-Z][a-z]/.test(s) ? s[0].toLowerCase() + s.slice(1) : s;
}

/**
 * The demo's answers as setup keeps them (lib/discovery_carry.js): [{ question, answer }] as lib/demo.js answersOf
 * gives them, or { answers: [...] }, or already by key ({ bend, gaps, wish }). Only the three proposals read, each
 * trimmed to 300 characters.
 */
export function discoveryOf(raw) {
  const out = {};
  const list = Array.isArray(raw) ? raw : Array.isArray(raw?.answers) ? raw.answers : null;
  const byQ = new Map(DISCOVERY.map((d) => [d.q, d.key]));
  const put = (key, v) => { const s = typeof v === "string" ? v.replace(/\s+/g, " ").trim().slice(0, 300) : ""; if (s && HEARD.includes(key)) out[key] = s; };
  if (list) for (const x of list) put(byQ.get(x?.question) ?? x?.key, x?.answer);
  else if (raw && typeof raw === "object") for (const k of HEARD) put(k, raw[k]);
  return out;
}

/**
 * What Hubris finds in the owner's files that used to become a move of its own (a price raised, a note sent), offered
 * instead as a list to keep, most money first: the lists of the INTENTS that ask for them, so a list heard on the call and the same list found are one proposal, not two.
 */
export const FOUND = ["price", "supplier", "pay"];
const LAPSED = { key: "lapsed", intent: "lapsed", raw: { name: "Gone quiet", asked: "Who's been quiet far longer than they ever have?", reading: "lapsed", every: 1 },
  why: "Each account against the longest it has ever gone between orders, from your invoices." };

/**
 * The owner's items most of their accounts buy again and again (three days of it or more), most such accounts first,
 * each with the gap most of those accounts keep between buying it.
 */
export const regularItems = (rows = [], asOf = null) => regularsOf(rows, asOf).map((it) => ({ ...it }));
/** The same, worked out once for one reading of the invoices and shared inside this file: never changed here. */
const regularsOf = (rows, asOf) => remember(rows, `regular items|${asOf}`, [rows.length], () => regularsMade(rows, asOf), 8);
function regularsMade(rows, asOf) {
  const said = itemSaid(rows);
  const end = asOf ? dayNo(asOf) : null;
  const items = new Map(), called = new Map();
  for (const r of rows) {
    if (!r.who || !r.when || (end != null && dayNo(r.when) > end)) continue;
    const code = r.code ?? r.what;
    if (!code) continue;
    const it = items.get(code) ?? { code, what: r.what ?? code, days: new Map() };
    const d = it.days.get(r.who) ?? new Set();
    d.add(String(r.when).slice(0, 10));
    it.days.set(r.who, d);
    if (!items.has(code)) { const name = itemWords(it.what).toLowerCase(); called.set(name, [...(called.get(name) ?? []), it]); }
    items.set(code, it);
  }
  return [...items.values()].map((it) => {
    const gaps = [...it.days.values()].filter((d) => d.size >= 3).map((d) => {
      const ds = [...d].sort().slice(-10);
      return median(ds.slice(1).map((x, i) => dayNo(x) - dayNo(ds[i])));
    });
    return { code: it.code, what: it.what, said: said(it.what), regulars: gaps.length, gap: gaps.length ? Math.round(median(gaps)) : null, alike: called.get(itemWords(it.what).toLowerCase()).map((x) => ({ code: x.code, what: x.what })) };
  }).filter((it) => it.regulars > 0 && it.gap > 0).sort((a, b) => b.regulars - a.regulars || a.what.localeCompare(b.what))
    // the most only where no other has as many: two that tie are neither of them it
    .map((it, i, all) => ({ ...it, most: i === 0 && it.regulars > (all[1]?.regulars ?? 0) }));
}

/** The list for one item: its regular buyers who have gone over twice the gap most of them keep. */
function itemList(it) {
  const spoken = itemWords(it.what), short = String(it.what).split(",")[0].replace(/ \(\d+ items\)$/, "").trim();
  const days = Math.min(730, Math.max(7, Math.round(it.gap * 2)));
  return {
    key: `item:${it.code}`, intent: "item",
    raw: { name: `${short} watch`.slice(0, 60), asked: `Who usually buys ${spoken} and hasn't in over ${days} days?`, measure: "days_since_item", op: "over", value: days, item: it.code, every: "day" },
    why: it.several ? `Your ${it.several} items called ${spoken}, together. Each account that has bought one of them at least three times, from your invoices.` : !it.regulars ? "Each account that has bought it before, from your invoices." : `${it.regulars} of your accounts buy ${it.said} again and again${it.most ? ", more than buy any other item" : ""}. They usually buy it about every ${it.gap} days; this shows who has gone over ${days === it.gap * 2 ? "twice that" : `${days} days`}.`,
  };
}

/**
 * Words that ask who does not buy an item at all ("aren't buying", "never bought", "should be buying", "who else would
 * buy"), as against who bought it and stopped. STOPPED words win: "not buying it any more" is the watch, not this.
 */
const NEVER = /\b(?:(?:aren'?t|isn'?t|not|never|don'?t|doesn'?t|should(?: be)?|ought to(?: be)?|could(?: be)?|who else (?:would|could|should|might)) (?:buy|buys|buying|bought|order(?:s|ed|ing)?|get(?:s|ting)?|tak(?:e|es|ing)))\b/;
const STOPPED = /\b(?:any ?more|no longer|stopp?(?:ed|ing|s)?|quit|used to|lately|in (?:a while|weeks|months)|since)\b/;
/** The line of the item-fit list: over a third of an account's own repeat buying is what the item's buyers buy
 *  (lib/own.js item_fit_pct; the line the proving ground's invented wholesaler was read at, docs/build/PROVING.md). */
const FIT_LINE = 33;

/** The list for an item nobody stopped buying, because they never started: accounts that buy like its buyers and have none. */
function itemFitList(it) {
  const spoken = itemWords(it.what);
  return {
    key: `fit:${it.code}`, intent: "item_fit",
    raw: { name: `Not buying ${spoken}`.slice(0, 60), asked: `Who buys like the accounts that buy ${spoken}, and has never bought it?`, measure: "item_fit_pct", op: "over", value: FIT_LINE, item: it.code, every: 1 },
    why: `Accounts with no ${spoken} on any invoice, whose own buying is mostly what its ${it.several ? "regular buyers" : `${it.regulars} regular buyer${it.regulars === 1 ? "" : "s"}`} buy and your other accounts mostly do not.`,
  };
}

// ── the owner's own names in a sentence: an item they sell, a material they buy, a kind of customer ──
const PLAIN = new Set(["a", "an", "and", "the", "of", "in", "per", "for", "with", "box", "pack", "case", "set", "kit", "gal", "lb", "ft", "pair", "dozen"]);
/** A word as it is matched: its plural s off ("inserts", "boxes" as "box"). */
const stem = (w) => (w.length > 3 ? w.replace(/(?:(?<=x|ch|sh|ss)es|(?<!s)s)$/, "") : w);
const stems = (s) => fold(s).split(/[ /]+/).map(stem).filter(Boolean);

/** Each item's words, and how many items have each word: the same for every sentence read on one reading of the invoices. */
const namesOf = (items) => remember(items, "their words", [items.length], () => {
  // "the safety yellow" is an item by the words after its comma: two or more of them together count as its own do
  const names = items.map((it) => ({ it, words: stems(itemWords(it.what)) })).filter((x) => x.words.join("").length >= 3)
    .map(({ it, words }) => ({ it, words, own: new Set(words.filter((w) => !PLAIN.has(w))), rest: new Set(stems(it.what).filter((w) => !PLAIN.has(w) && !/\d/.test(w))) }));
  const having = new Map();
  // counted by name and not by item: a topcoat sold in two colours is still the only topcoat
  for (const said of new Set(names.map((x) => x.words.join(" ")))) for (const w of new Set(said.split(" "))) having.set(w, (having.get(w) ?? 0) + 1);
  return { names, having };
});
/**
 * The one item a sentence names, as people say it: every word of its short name ("cutting fluid"), or two or more of
 * its words together ("zinc primer" for "Zinc-rich primer"), or the word it ends on when no other item ends on it
 * ("flap discs", "the reducer"). A word several of them end on is all of them ("primer" for the epoxy and the zinc).
 * Other words that fit two items name neither. Items come most-bought first.
 */
const PAIRED = /\s(?:and|&|n|'n')\s/i;
function itemIn(answer, items) {
  const all = stems(answer), at = all.map((_, i) => i).filter((i) => !["and", "n", "'n'"].includes(all[i])), closed = at.map((i) => all[i]);
  const { names, having } = namesOf(items);
  let best = null, tied = false;
  for (const { it, words, own, rest } of names) {
    // an "and" that is part of the item's own name ("tap and die sets") parts nothing
    const paired = PAIRED.test(it.what), said = paired ? closed : all;
    for (let i = 0; i < said.length; i++) {
      let n = 0;
      while (i + n < said.length && own.has(said[i + n]) && !said.slice(i, i + n).includes(said[i + n])) n++;
      let r = 0;
      while (i + r < said.length && rest.has(said[i + r]) && !said.slice(i, i + r).includes(said[i + r])) r++;
      const last = words.at(-1), alone = n === 1 && words.length > 1 && said[i] === last && last.length >= 5 && having.get(last) === 1;
      const score = n === own.size && n ? 100 + n : n >= 2 ? 10 + n : r >= 2 ? 5 + r : alone ? 1 : 0;
      if (!score) continue;
      if (!best || score > best.score) { best = { it, score, word: paired ? at[i] : i, words }; tied = false; }
      else if (score === best.score && best.it !== it && best.words.join(" ") !== words.join(" ")) tied = true;
    }
  }
  if (!best || tied) {
    const i = all.findIndex((w) => w.length >= 4 && !PLAIN.has(w) && having.get(w) > 1 && names.filter((x) => x.words.at(-1) === w).length > 1), alike = i < 0 ? [] : names.filter((x) => x.words.at(-1) === all[i]).map((x) => x.it);
    if (alike.length) return { at: fold(answer).split(/[ /]+/).slice(0, i).join(" ").length, it: allOf({ ...alike[0], alike: [...new Map(alike.flatMap((x) => x.alike).map((x) => [x.code, x])).values()] }, all) };
  }
  return best && !tied ? { at: fold(answer).split(/[ /]+/).slice(0, best.word).join(" ").length, it: allOf(best.it, all) } : null;
}
/** Their sentence cut where it asks for two things, and never inside the name of an item of theirs. */
function halvesOf(words, items) {
  const names = [...new Set(items.filter((it) => PAIRED.test(it.what)).map((it) => fold(itemWords(it.what)).split(" ")).flatMap((w) => w.flatMap((x, i) => (x === "and" && w[i - 1] && w[i + 1] ? [`${stem(w[i - 1])}\\w* and ${stem(w[i + 1])}`] : []))))];
  const whole = names.length ? String(words).replace(new RegExp(`\\b(?:${names.join("|")})`, "gi"), (x) => x.replace(/ and /i, (y) => y.replace(/ $/, "_ "))) : String(words);
  return whole.split(ALSO).map((x) => x.replace(/ and_ /gi, (y) => y.replace("_", "")).trim()).filter((x) => x.split(" ").length > 2);
}
/** One name that several items go by is all of them ("alkyd enamel": a pail and a drum), unless their words say which ("the drum"). */
function allOf(it, said) {
  const own = new Set(stems(itemWords(it.what))), hits = it.alike.map((x) => stems(`${x.what} ${x.code}`).filter((w) => !own.has(w) && !PLAIN.has(w) && said.includes(w)).length), most = Math.max(...hits), named = it.alike.filter((_, i) => hits[i] === most).slice(0, 12);
  return named.length < 2 ? { ...it, ...named[0] } : { ...it, code: named.map((x) => x.code).join(EACH), what: togetherSaid(named.map((x) => x.what)), most: false, several: named.length };
}

/** The item a sentence names, bought again and again or once: what itemIn finds, else by any part of its name that is no other's (lib/their_names.js). */
const REST = 60;
function itemOf(words, items, inputs) {
  const had = itemIn(words, items);
  if (had) return had;
  const named = [...new Map(theirsIn(words, inputs).items.map((x) => [x.code, x])).values()].slice(0, 12), [one] = named;
  if (!one) return null;
  const it = items.find((x) => x.code === one.code) ?? { code: one.code, what: one.what, said: itemWords(one.what), regulars: 0, gap: REST / 2, most: false };
  return { at: 0, it: named.length < 2 ? { ...it, alike: [one] } : { ...it, code: named.map((x) => x.code).join(EACH), what: togetherSaid(named.map((x) => x.what)), most: false, several: named.length } };
}
/** Whether a sentence names something the owner buys and never sells: a material ("zinc dust", "resin"). */
function namesMaterial(answer, inputs) {
  const said = new Set(stems(answer)), { sold, sells } = remember(inputs?.rows, "what is sold", [inputs?.rows?.length], () => {
    const rows = inputs?.rows ?? [];
    return { sold: new Set(rows.map((r) => r.code ?? r.what)), sells: new Set([...new Set(rows.map((r) => r.what ?? ""))].flatMap((what) => stems(itemWords(what)))) };
  });
  return [...new Set((inputs?.bills ?? []).filter((b) => b.code && !sold.has(b.code)).map((b) => b.what))]
    .some((what) => { const w = stems(itemWords(what ?? "")).filter((x) => !PLAIN.has(x)); return w.length > 0 && (w.every((x) => said.has(x)) || (said.has(w.at(-1)) && !sells.has(w.at(-1)))); });
}

/** The owner's customers a sentence names in full, or by a name's first two words where the first is no other customer's. */
function namedAccounts(answer, inputs) {
  const said = ` ${fold(answer)} `, all = remember(inputs?.rows, "customers' names", [inputs?.rows?.length], () => [...new Set((inputs?.rows ?? []).map((r) => r.who).filter(Boolean))]
    .map((who) => { const folded = fold(who), words = folded.split(" "); return { who, folded, words, short: words.slice(0, 2).join(" ") }; }));
  const own = ({ words: [first] }) => first.length >= 4 && all.filter((x) => x.words.includes(first)).length === 1;
  return all.filter((x) => said.includes(` ${x.folded} `) || (x.short.includes(" ") && said.includes(` ${x.short} `) && own(x))).slice(0, 5).map((x) => x.who);
}
/** What a sentence names of the owner's own, for lib/own_asks.js: up to two items, one either side of a "but not", and customers. */
function namesIn(words, items, inputs) {
  const parts = String(words).split(/\b(?:but|without|and (?:not|no|never|don't|doesn't))\b/i), named = parts.length > 1 ? parts.map((x) => itemOf(x, items, inputs)?.it) : [itemOf(words, items, inputs)?.it];
  const theirs = theirsIn(words, inputs), accounts = [...new Set([...namedAccounts(words, inputs), ...theirs.customers])].slice(0, 5), said = new Set((String(words).match(/[a-z]{4,}/gi) ?? []).filter((w) => /^[A-Z]/.test(w) || !askedWith(w)).map((w) => w.toLowerCase()));
  const all = [...new Set((inputs?.rows ?? []).map((r) => r.who).filter(Boolean))], first = (who) => String(who).split(/\s+/)[0];
  const word = accounts.length ? null : [...new Set(all.map(first))].find((x) => said.has(x.toLowerCase()));
  return { inputs, items: named.filter((it, i, xs) => it && xs.findIndex((x) => x?.code === it.code) === i).slice(0, 2), accounts, suppliers: OF_THEM_ALL.test(fold(words)) ? [] : theirs.suppliers, beside: OF_THEM_ALL.test(fold(words)) ? theirs.suppliers : [], called: word ? { word, names: all.filter((who) => first(who) === word) } : null };
}
/** Everything of theirs a sentence names, for lib/left_out.js: items, customers, a kind of customer. */
export const namedIn = (words, { inputs, asOf }) => ({ ...namesIn(spelled(String(words).replace(/['’]s\b/g, "")), regularsOf(inputs?.rows ?? [], asOf), inputs), kind: kindIn(words, inputs?.setup) });
const ORDERS = /\b(?:order\w*|bu(?:y|ys|ying)|bought|hear(?:d)? from|quiet|spend\w*|slow\w*)\b/;
/** A watch on the customers named: late on their own usual, or spending less. */
function watchOn(accounts, pick) {
  const who = accounts.length === 1 ? accounts[0] : `${accounts.length} accounts`, spend = pick === "spend";
  return { key: `on:${accounts.map(fold).join("+")}:${pick}`, intent: pick,
    raw: { name: `${who} watch`.slice(0, 60), asked: spend ? `Is ${who} spending a quarter less than usual?` : `Is ${who} more than a week past their usual order?`, accounts, every: "day",
      ...(spend ? { measure: "spend_change_pct", op: "under", value: -25 } : { measure: "days_past_usual", op: "over", value: 7 }) },
    why: "Only who you named, from your invoices." };
}

/** "Which suppliers went up on me" asks about all of them, whoever is named beside it as the one that set it off. */
const OF_THEM_ALL = /\b(?:which|what|any|all|other|every|each) (?:of (?:my|our|the) |my |our |the )?(?:suppliers?|vendors?)\b/;
/** Whether a sentence names one of the owner's suppliers, by the first word of its name that is its own ("Halvard's"). */
function namesSupplier(answer, inputs) {
  if (theirsIn(answer, inputs).suppliers.length) return true;
  const said = new Set(stems(String(answer).replace(/['’]s\b/g, "")));
  const items = remember(inputs?.bills, "words of items", [inputs?.bills?.length, inputs?.rows, inputs?.rows?.length], () => new Set([...new Set([...(inputs?.rows ?? []), ...(inputs?.bills ?? [])].map((r) => r.what ?? ""))].flatMap((what) => stems(what))));
  return [...new Set((inputs?.bills ?? []).map((b) => b.supplier).filter(Boolean))].some((s) => { const w = stems(s)[0]; return w?.length >= 4 && !items.has(w) && said.has(w); });
}

/** The kind of customer a sentence names ("which fabricators"), among the kinds the owner has given their customers. */
function kindIn(answer, setup) {
  const said = stems(answer), kinds = [...new Set((setup?.edits ?? []).filter((e) => e?.kind === "customer" && e.property === "kind" && e.value).map((e) => String(e.value)))];
  const hits = kinds.filter((k) => { const w = stems(k); return w.every((x) => said.includes(x)) || (said.includes(w.at(-1)) && kinds.filter((o) => stems(o).at(-1) === w.at(-1)).length === 1); });
  return hits.length === 1 ? hits[0] : null;
}

/** The most days an account may take to pay before it is slow: 15 past the terms most invoices carry, else 45. */
const slowAfter = (rows) => remember(rows, "slow after", [rows.length], () => slowMade(rows));
function slowMade(rows) {
  const terms = median(rows.filter((r) => r.due && r.when && r.due >= r.when).map((r) => dayNo(r.due) - dayNo(r.when)));
  return terms == null ? 45 : Math.min(120, Math.max(30, Math.round(terms) + 15));
}

const CUSTOMER = /\b(?:customers?|accounts?|clients?|buyers?|who)\b/;
/** An intent's list as this business can have it: a maker's margin is over its materials, a top account's drop is looked for among the top, and months are by item where the words are about items and not customers. */
export function listFor(intent, words, inputs) {
  const w = fold(words), sells = () => { const sold = new Set((inputs.rows ?? []).map((r) => r.code ?? r.what)); return inputs.bills.some((b) => b.code && sold.has(b.code)); };
  const maker = intent.maker && inputs.bills?.length && !sells();
  const top = intent.top && /\b(?:top|biggest|big|best|largest|key|main|half)\b/.test(w);
  const byItem = intent.item && /\b(?:items?|products?|skus?|parts?|lines?|things?)\b/.test(w) && !CUSTOMER.test(w);
  const it = maker ? { ...intent, ...intent.maker } : top ? { ...intent, ...intent.top } : byItem ? { ...intent, ...intent.item } : intent;
  // "who owes me" is a customer to call; "which invoices are late" is an invoice to chase
  const people = it.list.recipe === "late_invoices" && /\b(?:who|who's|whose|people|everyone|everybody|anybody|customers?|accounts?|clients?)\b.{0,20}\b(?:ow(?:e|es|ing)|behind|late|overdue|past|paid|pay|over|outstanding)\b/.test(w);
  // one of their suppliers named beside a price: that one's rises and nobody else's
  const [supplier] = it.list.recipe === "supplier_rises" && !OF_THEM_ALL.test(fold(words)) ? theirsIn(words, inputs).suppliers : [];
  if (supplier) return { key: `${intent.key}:${fold(supplier)}`, intent: intent.key, raw: { ...it.list, name: `What ${supplier} raised`.slice(0, 60), inputs: { ...it.list.inputs, supplier }, asked: it.asked }, why: it.why };
  const list = it.list.recipe === "slow_payers" ? { ...it.list, inputs: { days: slowAfter(inputs.rows ?? []) } } : people ? { ...it.list, name: "Who owes you past due", inputs: { by: "customer" } } : it.list;
  return { key: intent.key, intent: intent.key, raw: { ...list, asked: people ? "Who owes me past due, and how much?" : it.asked }, why: people ? "Every open invoice against its own due day, added up for each customer, from your invoices." : it.why };
}

/** Asked for what did happen ("who ordered in the past week"), not for what stopped. */
const DID = /\b(?:who|everyone (?:who|that)|anyone (?:who|that)|accounts (?:who|that)|customers (?:who|that)) (?:has |have )?(?:ordered|bought|placed an order)\b(?! (?:less|half|from us before))/;
/** One order and no second, as against the new accounts and whether each came back. */
const ONCE = /\b(?:once|one time|one order|a single order|one and done)\b.{0,30}\b(?:never|didn't|haven't|hasn't|no|gone|disappear\w*|vanish\w*)\b|\b(?:only|just) (?:ever )?(?:ordered|bought) (?:from us |from me )?once\b/;
const NOT_COUNTED = "past their usual";
/** Buying more than usual, as against more days, more accounts or "any more". */
const MORE = /\b(?:(?:buy|bought|order|spend|spent|tak)(?:s|ed|ing)? (?:\w+ ){0,3}(?<!any )more(?! than (?:\d|a |one|two|three))|(?:is|are|who's) up (?:\d|on|from|over|against)|growing|(?:percent|half|third|quarter) (?:more|up|above|higher)|up \d+ percent)\b/;
const NOT = /\b(?:not|no|none|never|without|nothing|\w+n't|stopp?\w*|quit|quiet|dropp?\w*|used to)\b/;
const BOUGHT = /\b(?:who|which|anyone|everyone|accounts|customers|everybody|anybody)\b.{0,24}\b(?:bought|ordered|got|took|buys|buying)\b/;
/** A supplier that did not raise, as against us not raising after one did. */
const NOT_RAISED = /\b(?:suppliers?|vendors?)\b.{0,12}\b(?:(?:have|has|did|do|does) not|haven't|hasn't|didn't|don't|doesn't|never) (?:\w+ )?(?:rais|gone up|go up|went up|increas|chang|put)/;
const plural = (n, unit) => `${n} ${unit}${n === 1 ? "" : "s"}`;
const itemShort = (h, inputs) => { const [code] = codesOf(h.raw.inputs?.item ?? h.raw.item); return itemWords((inputs.rows ?? []).find((r) => (r.code ?? r.what) === code)?.what ?? "it").slice(0, 34).trim(); };
/**
 * A list with the numbers the owner said out loud in it (lib/figures_said.js): "no order in 60 days" is drawn at 60
 * days and not at the list's own line. `short` names a number said as a line that the list has no place for: the list
 * is then not what was asked, and the ear is no longer sure (hitsIn). null: what was asked is the other side of the
 * list's line, and no part draws that side. A list with a number in it has it in its name, so two of them are two lists.
 */
function carrying(h, words, inputs) {
  const f = figuresSaid(words), w = fold(words), raw = { ...h.raw, inputs: { ...h.raw.inputs } };
  const as = (list, why = h.why) => ({ ...h, raw: { asked: raw.asked, every: raw.every, ...list, ...(f.weekday ? { every: f.weekday } : {}) }, why });
  const put = (name, v) => { if (v != null) raw.inputs[name] = v; };
  const list = () => { const { asked: _a, inputs: i, ...rest } = raw; return as({ ...rest, ...(rest.recipe ? { inputs: i } : {}) }); };
  // "who do I call this week" is the day they will call, not how long anyone has been quiet
  const days = f.days ?? (/\bcall\b.{0,20}\b(?:today|this week|this month)\b/.test(w) ? null : f.period), less = /\b(?:less|lower|below|under|down|off|drop\w*|fewer|smaller|half)\b/.test(w);
  if (["reorder", "spend"].includes(h.intent) && f.pct && less) {
    if (raw.recipe === "ordering_less") { put("pct", -f.pct); if (f.pct !== 50) raw.name = `Top accounts down ${f.pct}%`; return list(); }
    return as({ name: `Spending ${f.pct}% less`, measure: "spend_change_pct", op: "under", value: -f.pct, ...(h.raw.accounts ? { accounts: h.raw.accounts } : {}) }, "Each account's last 4 weeks against its usual 4 weeks, from your invoices.");
  }
  // "who is buying 20% more": the other way round is another list
  if (["reorder", "spend"].includes(h.intent) && MORE.test(w) && !less) return as({ name: f.pct ? `Spending ${f.pct}% more` : "Spending more", measure: "spend_change_pct", op: "over", value: f.pct ?? 25, ...(h.raw.accounts ? { accounts: h.raw.accounts } : {}) }, "Each account's last 4 weeks against its usual 4 weeks, from your invoices.");
  if (h.intent === "reorder" && days) {
    if (w.includes(NOT_COUNTED)) { if (f.days) { put("days", f.days); raw.name = `${plural(f.days, "day")} past their usual`; } return list(); }
    // who did then and has not since is a question of two stretches, and this list draws one
    if (DID.test(w) && NOT.test(w)) return null;
    const did = DID.test(w), only = h.raw.accounts ? { accounts: h.raw.accounts } : {};
    return as(did ? { name: `Ordered in the last ${days} days`, measure: "days_since_order", op: "under", value: days, ...only } : { name: `No order in ${days} days`, measure: "days_since_order", op: "over", value: days, ...only },
      "Each account's last invoice, against the days you said.");
  }
  if (h.intent === "item" && days && BOUGHT.test(w) && !NOT.test(w)) return as({ name: `Bought ${itemShort(h, inputs)}, last ${days} days`, measure: "days_since_item", op: "under", value: days, item: raw.inputs.item ?? raw.item }, "Every account with it on an invoice in the days you said.");
  if (h.intent === "item" && days) { raw.name = `No ${itemShort(h, inputs)} in ${days} days`; if (raw.recipe) put("days", days); else raw.value = days; raw.asked = raw.asked.replace(/over \d+ days/, `over ${days} days`); return { ...list(), why: "Accounts that bought it more than once, against the days you said." }; }
  // the parts have no list for the other side of these lines, and the opposite is never offered in its place
  if (h.intent === "late" && f.under) return null;
  if (h.intent === "supplier" && NOT_RAISED.test(w)) return null;
  if (h.intent === "late") { if (f.days) { put("late_by", f.days); raw.name = `${raw.inputs.by === "customer" ? "Who is over" : "Over"} ${plural(f.days, "day")} past due`; } return list(); }
  if (h.intent === "pay" && f.under) return as({ name: `Pays inside ${plural(f.days, "day")}`, measure: "days_to_pay", op: "under", value: f.days }, "Each account's own days from invoice to payment, from your invoices.");
  if (h.intent === "pay") { if (f.days) { put("days", f.days); raw.name = `Over ${plural(f.days, "day")} to pay`; } return list(); }
  if (h.intent === "supplier") { if (f.pct) { put("pct", f.pct); raw.name = `Suppliers up over ${f.pct}%`; } return { ...list(), ...(f.days ? { short: true } : {}) }; }
  if (h.intent === "opened" && ONCE.test(w)) return as({ name: "Ordered once", query: { table: "accounts", where: [{ field: "orders", op: "=", value: 1 }], fields: ["account", "first_order", "spend_usd"], sort: [{ by: "first_order", dir: "desc" }] } },
    "Each account with one invoice and no more, the newest first.");
  if (h.intent === "opened") { put("days", days); if (days && days !== 365) raw.name = `Opened in the last ${days} days`; return list(); }
  if (h.intent === "biggest") { put("days", days); put("top", f.top); raw.name = `${f.top ? `Top ${f.top}` : "Biggest"} customers${days && days !== 90 ? `, ${days} days` : ""}`; return list(); }
  const thin = h.intent === "price" && raw.reading && f.pct && less;
  if (thin) return as({ name: `Under ${f.pct}% margin`, query: { table: "items", where: [{ field: "margin_pct", op: "<", value: f.pct }], fields: ["item", "margin_pct", "last_price_usd", "last_cost_usd"], sort: [{ by: "margin_pct", dir: "asc" }] } },
    "What each item sells for now against what your supplier bills say it costs you.");
  return { ...list(), ...(f.days || f.pct ? { short: true } : {}) };
}

/** How sure the ear is of a list that leaves out a number the owner said: not enough to stand by (lib/ai_build.js SURE). */
const UNSURE = 0.3;
export const SURE_ENOUGH = 0.6;
/** Under this, with no word rule beside it, the ear's guess is no list at all, only a question (lib/owner_gaps.js nearOf). */
const GUESS = 0.2;
/** The most lists the call's three answers propose at once: an answer can ask for two things. */
const MAX_HEARD = 6;
/** A supplier named with one of these is about what it charges. */
const PRICED = /\b(?:pric\w*|cost\w*|up|rais\w*|increas\w*|charg\w*)\b/;
/** Costing more than it did; what we charge for what we make of it is another question. */
const COSTS_MORE = /\b(?:(?:went|go|goes|going|gone|creep\w*|crept|are|is|been|shot|prices?|costs?) up|rais\w*|ris(?:es?|en|ing)|rose|increas\w*|hik(?:e|es|ed|ing)|climb\w*|jump\w*|higher|expensive|pric(?:i?er|e?y)|dearer|(?:cost\w*|pay|paying|paid|charg\w*)(?: \w+){0,3} more|more(?: \w+){0,2} (?:cost\w*|pay|paying|paid))\b/;
const OUR_PRICE = /\b(?:(?:my|our) (?:own |selling )?pric\w*|margins?|markups?|mak(?:e|ing) (?:\w+ )?(?:less|money|anything|nothing)|quot\w*|customers?|accounts?|eat(?:ing)? (?:it|the|that)|absorb\w*|pass\w* (?:it|that|them) (?:on|along))\b/, SHORTAGE = /\b(?:short|shortage|low|r[ua]n(?:ning|s)? out)\b/;
/** A material named with one of these is about to run short, or was found to have. */
const SHORT = /\b(?:low|out|short|enough|empty|waiting|stuck|gone|left)\b/;
const BUYS = /\b(?:(?:get|got|getting)|buyer|bu(?:y|ys|ying)|bought|(?:re-?)?order(?:s|ed|ing)?|tak(?:e|es|ing)|us(?:e|es|ing)|quit|stop(?:s|ped|ping)?|quiet|cold|drop(?:s|ped|ping)?|switch\w*|lost|losing)\b/;

/**
 * Every list a sentence of the owner's asks for, in the order its words come, the one it is most about marked
 * `pick`: an item of theirs it names (who stopped buying it, or, where the words ask who never has, who should be buying
 * it), else what the ear hears (lib/ear.js) and the word rules beside it. An item named with words
 * for buying is what the sentence is about, so "gone quiet on zinc primer" is the item's list and not every late account.
 */
function hitsIn(typed, items, inputs) {
  const words = spelled(typed);
  const asks = asksIn(words, namesIn(words, items, inputs));
  if (asks.length) return asks.map((a, i) => ({ at: i, ...(i ? {} : { pick: true }), sure: 1, ruled: true, ...a }));
  return listsIn(words, items, inputs).flatMap((h) => {
    const c = carrying(h, words, inputs);
    if (!c) return [];
    const key = c.raw.name === h.raw.name ? h.key : `${h.key}:${fold(c.raw.name).replace(/[ /]+/g, "-")}`;
    // a number of theirs that the list has a place for bears the reading out as a word rule does ("30% less", "in 45 days")
    return [{ ...c, key, ...(!c.short && c.raw.name !== h.raw.name ? { ruled: true } : {}), ...(h.pick && c.short ? { sure: Math.min(h.sure, UNSURE) } : {}) }];
  });
}
function listsIn(words, items, inputs) {
  const a = fold(words), of1 = (key) => INTENTS.find((x) => x.key === key), ear = bothHear(words);
  // a list heard too faintly to be a guess is not what the sentence is about, unless a word rule hears it too
  let pick = ear.sure >= GUESS || intentsIn(words).some((x) => x.intent.key === ear.key) ? ear.key : null, sure = ear.sure;
  // what a sentence names of the owner's own settles what the words alone leave open: one of their suppliers beside a
  // price is that supplier's rises, whether or not they say "supplier"; a thing they buy and never sell is a material
  if (pick !== "supplier" && PRICED.test(a) && namesSupplier(words, inputs)) { pick = "supplier"; sure = 1; }
  if (["stock", null].includes(pick) && SHORT.test(a) && namesMaterial(words, inputs)) { pick = "material"; sure = 1; }
  // what they make things of, said to cost more now: what it cost before and costs now is on their supplier bills
  if (["price", "agreed", "stock", "material", "never_came", "spend", "late", "pay", null].includes(pick) && !OUR_PRICE.test(a) && COSTS_MORE.test(a) && !SHORTAGE.test(a) && (/\b(?:raw )?materials?\b|\braw (?:goods|stock)\b|\bingredients?\b/.test(a) || namesMaterial(words, inputs))) { pick = "supplier"; sure = 1; }
  if (sure < SURE_ENOUGH && MORE.test(a) && CUSTOMER.test(a)) { pick = "spend"; sure = 1; }
  // one of their customers named beside an order is that customer's, to be watched against what they said or its usual
  const only = [null, "reorder", "spend"].includes(pick) && ORDERS.test(a) ? namedAccounts(words, inputs) : [];
  if (only.length) { if (!pick) { pick = "reorder"; sure = 1; } return [{ at: 0, pick: true, ruled: true, sure: Math.max(sure, 0.9), ...watchOn(only, pick) }]; }
  // a sentence can ask for two things ("who owes me and who's stopped ordering"): the word rules hear each
  const said = intentsIn(words), ruled = (key) => said.some((x) => x.intent.key === key), all = said.some((x) => x.intent.key === pick) ? said : pick ? [{ at: 0, intent: of1(pick) }] : [];
  const heard = all.map((x) => ({ at: x.at, ...(x.intent.key === pick ? { pick: true, sure } : {}), ruled: sure === 1 || ruled(x.intent.key), ...listFor(x.intent, words, inputs) }));
  const named = BUYS.test(a) && !((sure >= SURE_ENOUGH || ruled(pick) || !NEVER.test(a)) && ["stock", "material", "supplier", "price", "agreed", "late", "pay", "quotes", "cost_up", "never_came", "twice", "slips"].includes(pick)) ? itemOf(words, items, inputs) : null;
  if (!named) return heard;
  const kind = kindIn(words, inputs.setup), never = NEVER.test(a) && !STOPPED.test(a) && !figuresSaid(words).days;
  const base = never ? itemFitList(named.it) : itemList(named.it);
  const of = kind ? ` Only the ones you marked as ${kind}.` : "", spoken = itemWords(named.it.what);
  const list = never ? (kind ? { ...base, raw: { name: base.raw.name, asked: base.raw.asked, recipe: "never_bought", inputs: { item: named.it.code, kind }, every: 1 }, why: `Accounts that ordered in the last 90 days with no ${spoken} on any invoice.${of}` } : base)
    : { ...base, raw: { name: base.raw.name, asked: base.raw.asked, recipe: "item_lapsed", inputs: { item: named.it.code, days: base.raw.value, ...(kind ? { kind } : {}) }, every: base.raw.every }, why: `${base.why}${of}` };
  return [...heard.filter((h) => !["reorder", "spend", "opened", "biggest", "dropped"].includes(h.key) && !(h.pick && !h.ruled && h.sure < SURE_ENOUGH)), { at: named.at, pick: true, sure: 1, ruled: true, ...list }].sort((x, y) => x.at - y.at);
}
/** The owner's words as they are quoted back: whole when short, else cut at a word, with one stop at the end. */
const quoted = (words) => { const s = words.length > 140 ? `${words.slice(0, 140).replace(/\s+\S*$/, "")}…` : words.replace(/[.\s]+$/, ""); return /[?!…]$/.test(s) ? s : `${s}.`; };

/** Every list an answer of the call asks for, in the order its words come, each carrying the answer it was heard in. */
function heardIn(key, answer, items, inputs) {
  return hitsIn(answer, items, inputs).map((h) => ({ ...h, from: "discovery", heard: key, why: `${HEARD_LEAD[key]}: “${quoted(answer)}” ${h.why}` }));
}

/**
 * What the demo's answers ask for first, each thing its own list, in the order the owner said it (MAX_HEARD at most);
 * then, up to three in all, what Hubris found (FOUND), then the owner's own items, then accounts spending less. Each is checked by readOwn and worked out by ownResult on the owner's own file,
 * with today's names. A proposal the owner already keeps (by its key or its name) is left out and the next one takes
 * its place, so keeping three makes room for three more; none is proposed once Build holds MAX_OWN lists.
 */
export function proposeLists({ inputs = null, asOf = null, discovery = null, kept = [] } = {}) {
  // the gaps, Built and Keep each ask for them on one reading of the files; each is handed its own copy
  return structuredClone(remember(inputs, `proposed|${asOf}|${JSON.stringify([discovery, kept])}`, partsOf(inputs), () => listsProposed({ inputs, asOf, discovery, kept }), 8));
}
function listsProposed({ inputs, asOf, discovery, kept }) {
  const rows = inputs?.rows ?? [];
  if (!rows.length || !asOf) return [];
  const items = regularsOf(joinedRows(inputs).rows, asOf);
  const heard = discoveryOf(discovery);
  const candidates = [];
  for (const k of HEARD) if (heard[k]) candidates.push(...heardIn(k, heard[k], items, inputs));
  // what Hubris found in the owner's files, offered as a list to keep and never acted on (Hagen, 2026-12-19, on a card:
  // "Only what owners name or keep"; lib/agent.js OWN_MOVES): each only where it shows somebody today
  for (const f of [...FOUND.map((key) => listFor(INTENTS.find((x) => x.key === key), "", inputs)), LAPSED]) {
    const c = { ...f, from: "found", why: `Found in your files. ${f.why}` };
    const r = readOwn(c.raw, { rows });
    if (r.own && ownResult(r.own, inputs, asOf).total) candidates.push(c);
  }
  // the owner's items: the first two whose list shows somebody today, else the most-bought
  const shown = [];
  for (const it of items) {
    if (shown.length >= 2) break;
    const c = { ...itemList(it), from: "items" };
    const r = readOwn(c.raw, { rows });
    if (r.own && ownResult(r.own, inputs, asOf).total) shown.push(c);
  }
  candidates.push(...(shown.length ? shown : items.slice(0, 1).map((it) => ({ ...itemList(it), from: "items" }))));
  const spend = INTENTS.find((x) => x.key === "spend");
  candidates.push({ key: "spend", intent: "spend", from: "items", raw: { name: spend.list.name, asked: spend.asked, ...spend.list }, why: spend.why });

  const keptList = Array.isArray(kept) ? kept : [];
  if (keptList.length >= MAX_OWN) return [];
  const out = [], seen = new Set();
  for (const c of candidates) {
    // each thing the owner asked for on the call has its list; what Hubris adds of its own stops at three
    if (out.length >= (c.from === "discovery" ? MAX_HEARD : 3)) break;
    if (seen.has(c.key) || seen.has(c.raw.name.toLowerCase())) continue;
    seen.add(c.key); seen.add(c.raw.name.toLowerCase());
    const r = readOwn(c.raw, { rows });
    if (!r.own) continue;
    // one the owner already keeps makes room for the next, so the call keeps giving after the first three are kept
    if (keptList.some((o) => o?.proposed === `p:${c.key}` || (same(o?.name, r.own.name) && (c.from !== "discovery" || sameList(o, r.own))))) continue;
    // the plain opposite of what they wished for is no answer to it
    if (c.from === "discovery" && c.heard === "wish" && fitsWords(heard[c.heard], ruleOf(r.own, { map: mapShape(inputs.setup), inputs })) < 0) continue;
    r.own.name = nameOfItsOwn(r.own, keptList);
    out.push({ key: `p:${c.key}`, from: c.from, ...(c.heard ? { heard: c.heard } : {}), name: r.own.name, asked: r.own.asked, why: c.why, said: ownSaid(r.own), when: WHEN[r.own.every] ?? "every week", ...rowsSaid(r.own), own: r.own });
  }
  return out.map((p) => ({ ...p, ...ownResult(p.own, inputs, asOf) }));
}

/**
 * The keys of the lists one answer of the call asks for ("p:reorder", "p:item:CTF-5"), whether or not each is still
 * proposed: lib/owner_gaps.js reads them to say which answers a kept list was built from.
 */
export function keysHeard(answer, { inputs = null, asOf = null } = {}) {
  const rows = inputs?.rows ?? [];
  if (!rows.length || !asOf || !answer) return [];
  return hitsIn(String(answer), regularsOf(rows, asOf), inputs).map((h) => ({ key: `p:${h.key}`, own: readOwn(h.raw, { rows }).own })).filter((h) => h.own);
}

/**
 * What a sentence asks for, thing by thing, and how sure that is: the one place a list, a piece of software, a limit or a
 * question back is chosen (docs/build/FDE.md, "The ear"). The app, the search box and the owner's own AI all come through here,
 * by proposeForGaps or lib/owner_gaps.js, so the same words get the same answer everywhere.
 *
 *   readingsOf(words, { inputs, asOf })  -> [{ words, kind: "list" | "software" | "limit" | "unsure", sure, plan, limit, list }], one for
 *                                           each thing asked, in the order said, three at most. list: { h, r } the list it means,
 *                                           or under "unsure" the nearest guess, or null
 *
 * What kind of answer is wanted is settled before which list it is. A word that happens to be in a list's rule ("a permit
 * about to run out") used to be enough to claim that list, and a plan was looked for only where no list had matched.
 */
export function readingsOf(words, { inputs, asOf, map = null } = {}) {
  const rows = inputs?.rows ?? [], items = regularsOf(rows, asOf), shape = map ?? mapShape(inputs?.setup), apart = partsSaid(String(words ?? "")), parts = namesSteps(words) && !apart.some(namesSteps) ? [String(words)] : apart;
  const all = parts.map((part) => readingOf(part, words, parts.length > 1, items, inputs, rows, shape));
  if (all.length > 1) return all;
  // two lists in one breath that do not come apart ("slow to pay and also ordering less"): the word rules hear each
  const [one] = all, more = one.kind === "list" ? one.heard.filter((x) => x !== one.list && x.h.ruled && !comesUpEmpty(x, inputs) && x.h.key !== one.list.h.key && (x.h.intent === "ask" || JOINED.test(fold(spelled(words)).slice(Math.min(x.h.at, one.list.h.at), Math.max(x.h.at, one.list.h.at))))) : [];
  return [one, ...more.slice(0, 2).map((x) => ({ ...one, list: x, sure: x.h.sure ?? SURE_ENOUGH }))];
}
function readingOf(said, words, piece, items, inputs, rows, map) {
  const asked = piece ? said : words;
  const a = asksFor(spelled(said)), heard = hitsIn(said, items, inputs).map((h) => ({ h, r: readOwn({ ...h.raw, asked }, { rows, map }) })).filter((x) => x.r.own);
  const best = heard.find((x) => x.h.pick) ?? heard[0] ?? null, as = (kind, sure, list = null) => ({ words: said, kind, sure, plan: a.plan, limit: a.limit, by: a.by, list, heard });
  // a question about a customer or an item of theirs, by name and read whole, is settled by that name, whatever its words
  // sound like: "what did Pecos Valley Freight buy" is not about freight
  if (best && /^a:(?:bought|buyers|but-not):/.test(best.h.key)) return as("list", 1, best);
  // the thing and the steps it moves through is something to follow it in, whatever list has the thing's name
  if (namesSteps(said) && wantsKind(spelled(said))?.kind !== "limit") return as("software", Math.max(a.by.software, STEPS_SURE));
  const k = wantsKind(spelled(said));
  if (k && k.kind !== "list") return k.kind === "none" ? as("unsure", 1 - k.sure) : { ...as(k.kind, k.sure), limit: k.limit };
  if (!best) return as("unsure", a.by.list);
  // "used to buy hinges": a thing they name that is on none of their invoices is not every customer who went quiet
  if (["reorder", "spend"].includes(best.h.intent) && namesUnknown(spelled(said), rows)) return as("unsure", GUESSED, best);
  // an item named is not yet who quit buying it: "who buys epoxy primer and no reducer" and "who has never once bought it" ask for others
  if (best.h.intent === "item" && !LEFT.test(fold(spelled(said)))) return as("unsure", GUESSED, best);
  // what names their own item or customer is the list it says where the ear leans to a list; a rule that caught a word is one only where the ear hears a list too
  const h = best.h, sure = h.intent === "item" || h.intent === "item_fit" || h.key.startsWith("on:") ? (a.by.list >= NAMED ? 1 : 0) : h.ruled ? (a.kind === "list" && (h.sure ?? 0) >= (piece ? RULED_PART : RULED) ? Math.max(h.sure, SURE_ENOUGH) : 0) : (h.sure ?? 0) >= UNRULED ? h.sure : 0;
  if (sure >= SURE_ENOUGH && !(h.ruled && onlyInTheStory(h, said))) return comesUpEmpty(best, inputs) ? { ...as("software", sure), plan: "track" } : as("list", sure, best);
  return as("unsure", Math.min(h.sure ?? 0, GUESSED), a.by.list >= NAMED && (h.ruled || (h.sure ?? 0) >= GUESS) ? best : null);
}
/** Whether a list's word is only in the story before the question ("I quoted a big job. What machine could I put it on?"): the question, long enough to stand by itself, has neither the word nor the sound of that list. */
function onlyInTheStory(h, said) {
  const parts = said.trim().split(/(?<=[.!?])\s+/), ask = parts.at(-1);
  if (parts.length < 2 || !/\?$/.test(ask) || ask.split(/\s+/).length < 8 || ["ask", "item", "item_fit"].includes(h.intent) || h.key.startsWith("on:")) return false;
  const words = spelled(ask), key = h.intent ?? h.key;
  return !intentsIn(words).some((x) => x.intent.key === key) && !bothHear(words).near.some((x) => x.key === key && x.sure >= GUESS);
}
const OBJECT = /\b(?:buy|buys|buying|bought|get|gets|getting|order|orders|ordering|ordered) (?:our |the |my |any |more |those )*([a-z]{4,})/g;
const NO_THING = new Set("from anything anymore something nothing with less more half every each again once since when what much many this that these those them their they then than your ours lately regularly regular usual usually weekly monthly monday friday like over before after because just only here there time some enough until used twice daily quarterly normally product products item items stuff things orders steady smaller bigger large small last next about year years month months week weeks days december january february march april june july august september october november first second instead elsewhere somewhere online late early late often fast slow back".split(" "));
/** Whether a sentence says who buys something by a name that no item of theirs has a word of. */
function namesUnknown(words, rows) {
  const ours = remember(rows, "words of what is sold", [rows.length], () => new Set([...new Set(rows.map((r) => r.what ?? ""))].flatMap((what) => stems(what))));
  return [...fold(words).matchAll(OBJECT)].some(([, w]) => !NO_THING.has(w) && !ours.has(stem(w)));
}
/** The recipes whose rows are in no file an owner sends, by the kind they are entered as, and how sure the steps of a thing are of software. */
const BY_HAND = { quotes: "quote" }, STEPS_SURE = 0.8;
/** A list of what only gets into Hubris by hand, with none in yet: what they need first is what to keep it in, so that is the answer. */
export const noneEntered = (own, inputs) => { const kind = BY_HAND[own?.recipe]; return Boolean(kind) && !inputs?.setup?.entered?.[kind]?.length; };
const comesUpEmpty = (x, inputs) => noneEntered(x.r.own, inputs);
/** What says somebody left an item, or that time has gone by without it. */
const LEFT = /\b(?:any ?more|no longer|stopp?\w*|quit\w*|used to|lately|since|gone|went|go|going|lost|losing|lose|left|leave|leaving|drop\w*|drift\w*|switch\w*|quiet|cold|slow\w*|less|fewer|down|back|past|over|in|for|usual\w*|overdue|late|(?:haven|hasn|hadn|didn|isn|aren)'t|days?|weeks?|months?)\b/;
/** How far the ear must lean to a list for one that names their own item to stand, how sure it must be of one a word rule bears out (more so in a piece of a longer message, which may be only its story) and of one none does, and the most a guess is ever said to be. */
const NAMED = 0.35, RULED = 0.4, RULED_PART = 0.5, UNRULED = 0.75, GUESSED = 0.5;

/** The lists they pressed for one ask before the one they pressed last: each still opens where it was, and is that ask's once it is on. */
export const pressedBefore = (gaps) => (gaps ?? []).flatMap((g) => (Array.isArray(g?.before) ? g.before : []).map((picked, i) => ({ ...g, id: `${g.id}:b${i + 1}`, picked })));
/** The key a list is kept by: of one pressed before, the ask's own. */
export const keptKey = (key) => (key == null ? key : String(key).replace(/^(g:[^:]+):b\d+$/, "$1"));
/**
 * What the owner said in the signed-in app, any day after the call (lib/owner_gaps.js), read by the same word rules as
 * the call's answers: for each gap, the list the AI
 * built from the words where the ear was unsure (the gap's `spec`, lib/ai_build.js), checked again by readOwn, else the
 * list the ear hears (`sure`: how sure it is). In the app only a gap with `picked`, the list they pressed, comes here. The list is asked
 * in the owner's own words, and its name and conditions are written here, never taken from a request. Unlike the three
 * of proposeLists these are not capped at three: each is something the owner asked for by name. A gap whose words ask
 * for nothing the parts build is left out; the gap itself stays, heard (lib/owner_gaps.js).
 *
 *   proposeForGaps({ inputs, asOf, gaps: [{ id, words }] })  -> [{ gap, key: "g:<id>", from: "gap", name, asked, why,
 *                                                                said, when, own, rows, total, needs }]
 */
export function proposeForGaps({ inputs = null, asOf = null, gaps = [] } = {}) {
  const rows = inputs?.rows ?? [];
  if (!rows.length || !asOf || !Array.isArray(gaps) || !gaps.length) return [];
  const map = mapShape(inputs.setup), kept = Array.isArray(inputs.own) ? inputs.own : [];
  const make = (g, r, extra) => ({ gap: g.id, key: `g:${g.id}`, from: "gap", ...extra, name: r.own.name, asked: r.own.asked, said: ownSaid(r.own, map), when: WHEN[r.own.every] ?? "every week", ...rowsSaid(r.own, map), own: r.own, ...ownResult(r.own, inputs, asOf) });
  const out = [];
  for (const g of gaps) {
    if (!g?.id || typeof g.words !== "string") continue;
    const called = (x) => { if (!kept.some((o) => o?.proposed === `g:${g.id}`)) x.own.name = nameOfItsOwn(x.own, [...kept, ...out.map((p) => p.own)]); return x; };
    // the one they pressed on "Is it one of these?" (lib/nearest.js): that list and no other
    const picked = g.picked && typeof g.picked === "object" ? readOwn({ ...g.picked, asked: g.words }, { rows, map }) : null;
    if (picked) { if (picked.own) out.push(make(g, called(picked), { why: "" })); continue; }
    // its `asked` is the owner's own sentence, so `why` says only how the list is worked out
    // a sentence about a kind of thing only this business has is read against its own map (lib/own_kind_lists.js), and
    // where nothing kept on that kind answers, no list of customers or items is offered in its place
    // "put my machines on a board by state" asks for a view their page has already, so that very view is offered
    const theirs = viewAsked(g.words, inputs) ?? ownKindList(g.words, inputs, asOf);
    const only = theirs?.raw ? { pick: true, ruled: true, ...theirs } : null, r = only && readOwn({ ...only.raw, asked: g.words }, { rows, map });
    const reads = theirs ? (r?.own ? [{ kind: "list", sure: only.sure ?? 0, list: { h: only, r } }] : []) : readingsOf(g.words, { inputs, asOf, map }).filter((x) => x.list);
    // the list Hubris built from the words with the AI (lib/ai_build.js), stored on the gap by the server and checked
    // again here like any other: the request never carries it. It was asked for only where the ear was unsure
    const spec = g.spec && typeof g.spec === "object" ? readOwn({ ...g.spec, asked: g.words }, { rows, map }) : null;
    if (spec?.own) { out.push(make(g, called(spec), { built_by: "hubris", why: `Built by Hubris from your words: ${ownSaid(spec.own, map)}` })); continue; }
    // two or three asks in one breath ("who owes me, and I never know who's stopped ordering"): each is a list of its own
    const sure = reads.filter((x) => x.kind === "list"), mine = [];
    for (const x of sure.length ? sure : reads.slice(0, 1)) {
      if (mine.some((p) => sameList(p.own, x.list.r.own)) || (mine.length && out.some((p) => sameList(p.own, x.list.r.own)))) continue;
      const p = { ...make(g, called(x.list.r), { why: x.list.h.why, sure: x.sure, ...(x.kind === "unsure" ? { guess: true } : {}) }), ...(mine.length ? { key: `g:${g.id}:${mine.length + 1}` } : {}), ...(x.words && x.words !== g.words ? { part: x.words } : {}) };
      mine.push(p); out.push(p);
    }
  }
  return out;
}

/**
 * Every list worth showing for a sentence, the likeliest first (lib/nearest.js shows three of them): what each part of it is read as, then
 * what the ear hears in it, then what else is kept on an item or a customer it names. What they call their own customers ("which steel shops")
 * is read as customers too. Nothing here is claimed to be what they meant.
 *
 *   candidatesOf(words, { inputs, asOf, map })  -> { lists: [{ own, why }], software: true | false }
 */
export function candidatesOf(words, { inputs, asOf, map = mapShape(inputs?.setup) }) {
  let faint = false; // what the ear only leans to, as against what a rule or a name heard
  const rows = inputs?.rows ?? [], items = regularsOf(rows, asOf), out = [], add = (h, spare = false) => { if (["late", "pay"].includes(h?.intent) && !OWED.test(fold(spelled(words)))) return; const r = h?.raw && readOwn({ ...h.raw, asked: words }, { rows, map }); if (r?.own && !out.some((x) => sameList(x.own, r.own) || same(x.own.name, r.own.name))) out.push({ own: r.own, faint, intent: h.intent ?? null, why: h.why ?? "", spare: spare === true || spare === "last", last: spare === "last" }); };
  const heardAs = (key, said) => add(carrying({ pick: true, ...listFor(INTENTS.find((i) => i.key === key), said, inputs) }, said, inputs));
  const theirs = viewAsked(words, inputs) ?? ownKindList(words, inputs, asOf), says = [words, asCustomers(words, rows)].filter((w, i, xs) => xs.indexOf(w) === i);
  add(theirs);
  // two asks in one sentence: each half that is one by itself, sure of its list
  const halves = halvesOf(words, items), each = halves.length > 1 ? halves.map((w) => readingsOf(w, { inputs, asOf, map }).find((r) => r.kind === "list")) : [];
  const asks = each.length > 1 && each.every(Boolean) ? halves : [words];
  if (asks.length > 1) for (const r of each) add(r.list.h);
  const reads = says.flatMap((w) => readingsOf(w, { inputs, asOf, map })), lists = reads.filter((r) => r.list);
  for (const r of lists) if (r.kind === "list") add(r.list.h);
  // an item they name: who never had it, who stopped and who buys it, the one their words lean to first
  const ofItem = (first) => { for (const w of says) {
    const said = spelled(w), a = fold(said), it = namesIn(said, items, inputs).items[0]; if (!it || first !== ((HAS_IT.test(a) || (NEVER_HAD.test(a) && figuresSaid(said).days) || a.split(" ").filter((x) => !stems(it.what).includes(stem(x))).length < 4) && !PRICED.test(a))) continue;
    const how = first ? true : "last", buyers = () => asksIn("who buys it", { inputs, items: [it] }).forEach((x) => add(x, how)), gone = () => add(carrying({ pick: true, ...itemList(it) }, said, inputs), how), days = figuresSaid(said).days, never = () => add(itemFitList(it), how);
    for (const put of days ? [gone, never, buyers] : NEVER_HAD.test(a) && !STOPPED.test(a) ? [never, gone, buyers] : GONE.test(a) ? [gone, never, buyers] : [buyers, gone, never]) put();
  } };
  ofItem(true);
  // a customer they name, and nothing said of money owed or of who stopped: what that customer bought is on their invoices
  const ofOne = () => { for (const w of says) { const said = spelled(w), a = fold(said), n = namesIn(said, items, inputs), one = n.accounts.length === 1 ? n.accounts[0] : null; if (one && !n.items.length && !OWED.test(a) && !PRICED.test(a) && !GONE.test(a) && !NOT_BUYING.test(a)) asksIn(`what did ${one} buy${figuresSaid(said).days ? ` in the last ${figuresSaid(said).days} days` : ""}`, { inputs, accounts: [one] }).forEach((x) => add(x, true)); } };
  ofOne();
  const since = sinceSaid(words, asOf)?.words;
  for (const w of says) for (const [re, key, asks, only] of LOOSELY) if (re.test(fold(spelled(w))) && (!only || only(fold(spelled(w))))) { const ask = typeof asks === "function" ? asks(fold(spelled(w)), figuresSaid(spelled(w)).pct) : asks; if (key === "ask") asksIn(since ? `${ask} ${since}` : ask, { inputs, loose: true }).forEach(add); else heardAs(key, ask ?? spelled(w)); }
  faint = true;
  for (const r of lists) add(r.list.h);
  for (const r of reads) for (const x of r.heard ?? []) add(x.h);
  for (const w of says) {
    const said = spelled(w), h = bothHear(said), near = h.key == null && h.sure > NOTHING_LIKE_IT ? [] : h.near.filter((x) => x.sure >= Math.max(NEAR, h.near[0].sure / 4)), put = (key) => heardAs(key, said);
    for (const key of EITHER.find(([re]) => re.test(fold(said)))?.[1] ?? []) put(key);
    for (const x of near) put(x.key);
  }
  ofItem(false);
  // a sale, or a customer of theirs, is looked at in their files and not typed in by hand
  const sold = says.some((w) => namesIn(spelled(w), items, inputs).items.length > 0 || PEOPLE.test(plainly(w)));
  return { lists: out, asks, sold, software: reads.some((r) => r.kind === "software"), sure: reads.some((r) => r.kind === "list") };
}
const NOT_BUYING = /\b(?:not|never|no|\w+n't)\b/;
const NEVER_HAD = /\b(?:never|not|no|don't|doesn't|haven't|hasn't|without|should|could)\b/, GONE = /\b(?:stopp?\w*|quit\w*|quiet|used to|gone|went|lost|losing|drop\w*|any ?more|lately|since|cold|slow\w*|less|down|days?|weeks?|months?|switch\w*)\b/;
/** Words money owed is asked with: "in the past 20 days" alone is no invoice past due. */
const OWED = /\b(?:ow(?:e|es|ed|ing)|pa(?:y|ys|id|ying|yments?|yers?)|unpaid|due|overdue|late|behind|invoic\w*|bill\w*|balances?|collect\w*|chas\w*|money|cash|terms|net|outstanding|open|credit|checks?|receivables?|aging|a\/?r|statements?|stiff\w*|slow\w*|deadbeat\w*|(?<!the )past (?:\d+|thirty|sixty|ninety)(?: days?)?$|\d+ (?:days? )?(?:past|out|over|and over|plus))\b/;
const OF_ITEMS = /\b(?:items?|products?|parts?|skus?|things?|stuff|what|what's|sellers?)\b/;
/** Customers taking more than they did, as people say it; never a price, a cost or money owed that went up. */
const GROWS = /^(?!.*\b(?:pric\w*|cost\w*|suppliers?|vendors?|owe\w*|pay\w*|unpaid|late|overdue|charg\w*|more than (?:\d|once|twice)|used to\b(?!$))\b).*\b(?:ramp\w* up|(?:tak|took)\w* off|pick\w* up(?! the phone)|pick\w* up steam|(?:way|big|huge|sharply|a lot|really|nicely) up|up (?:big|bigly|huge|a lot|a ton|lately|nicely|sharply|recently)|(?:who|orders?|customers?|accounts?|volume|spending)(?:'s)? (?:is |are |has |have )?(?:been )?(?:up|growing|climbing|rising)|(?:doubl|tripl|quadrupl)(?:e|ed|es|ing)|(?:twice|two times|double|triple|3 times) (?:as much|as many|the|their|what)|(?:bigger|larger) orders|gangbusters|on a tear|expanding|trending up|(?:increas|rais)\w* (?:their|her|his) (?:orders?|spend\w*|volume)|(?:bu(?:y|ys|ying)|order(?:s|ing)?|spend(?:s|ing)?|tak(?:e|es|ing)) (?:a lot |way |much |even )?more|(?:customers?|accounts?|orders?) (?:that are |who are )?up|surg\w*|soar\w*|climbing|booming|heating up|on the rise|growing|grew|grown|growth|(?:step|scal|load|stock)\w* up)\b/;
/** "Doubled" and "tripled" are a line of their own. */
const growing = (w, pct) => (/\b(?:doubl\w*|twice|two times)\b/.test(w) ? "who is spending 100 percent more" : /\b(?:tripl\w*|3 times)\b/.test(w) ? "who is spending 200 percent more" : `who is spending ${pct ? `${pct} percent ` : ""}more than usual`);
/** Looser ways of asking for the lists of lib/own_asks.js: near enough to show one, never enough to say it is what they meant. */
const HAS_IT = /\b(?:(?:get|got|getting)|buyers?|bu(?:y|ys|ying)|bought|(?:re-?)?order(?:s|ed|ing)?|tak(?:e|es|ing)|tr(?:y|ied|ies|ying)|us(?:e|es|ing|ed(?! to be))|quit|stop(?:s|ped|ping)?|went|gone|switch\w*|lost|losing|recall\w*|has|have|who)\b/;
const LOOSELY = [[GROWS, "ask", "best sellers", (w) => OF_ITEMS.test(w.replace(/\bwhat (?:they|he|she|it)\b/g, " ")) && !/\b(?:who|customers?|accounts?|clients?|buyers?|orders?)\b/.test(w)], [GROWS, "spend", growing], [/\b(?:customer|account|client) (?:sales|revenue|totals?|numbers)\b|\b(?:sales|revenue|sold|bill(?:ed|ings?)|volume|totals?|how much|numbers|dollars)\b.{0,24}\b(?:by|per|for|each|every) (?:each |every |the )?(?:customers?|accounts?|clients?|buyers?)\b/, "monthly", "sales by customer by month"], [/\b(?:sales|revenue|sold|volume|totals?|how much|numbers|dollars)\b.{0,24}\b(?:by|per|for|each|every) (?:each |every |the )?(?:items?|products?|parts?|skus?)\b/, "monthly", "sales by item by month"],
  [/\b(?:one and done|once|one time|(?:one|single) order)\b/, "opened", "ordered once and never again"], [/\b(?:fat finger\w*|typos?|typed wrong|wrong price|instead of)\b/, "slips", "a price typed wrong"], [/\b(?:missing|left off|used to be on)\b/, "dropped", "an item they dropped"],
  [/^(?:who(?:'s| is)? |anyone |anybody |still )?late(?: since\b.*)?$/, "late", null], [/\b(?:owes?|owing|unpaid|(?:haven't|hasn't|not|never|nobody|who|don't) (?:\w+ )?pa(?:id|ys?))\b/, "late", null], [/\b(?:spent|spends?|grand|biggest|largest|top|best customers?)\b/, "biggest", null],
  [/\b(?:number one|no 1|top|best|popular|hot(?:test)?|favou?rite|sells?|selling|move) .{0,20}\b(?:items?|products?|things?|stuff|sellers?|most|best)\b/, "ask", "best sellers"], [/\bslow\w* (?:mov|sell)\w*|\bquit carrying\b/, "ask", "slowest sellers"], [/\b(?:slow\w* mov\w*|collect\w* dust|quit carrying|sitting|dead)\b/, "ask", "what has not sold"],
  [/\b(?:single|only one|just one|same one|one) (?:item|thing|product)\b/, "ask", "who only buys one thing"], [/\b(?:margins?|profit\w*|mark ?ups?|clearing|making \d+|making on|lose money|losing money)\b/, "ask", "margin on each item"], [/\b(?:sales|revenue|busi(?:er|ness)|money coming in)\b/, "ask", "sales by month"],
  [/\b(?:suppliers?|vendors?|lead times?|deliver\w*|get us|purchase orders?|pos?)\b/, "ask", "supplier lead times"]];
/** Under these the ear hears nothing we build in a sentence, or only the faintest of it. */
const NOTHING_LIKE_IT = 0.75, NEAR = 0.05;
/** Ways of saying it that mean one list as readily as another: both are worth showing. */
const EITHER = [[/\b(?:slipping|sliding|falling off|dropping off|dropped off)\b/, ["reorder", "spend"]], [/\bslow (?:customers?|accounts?|buyers?|clients?)\b/, ["pay", "reorder"]], [/\blate pay(?:ing|ers?)\b|\bpay(?:s|ing)? (?:me |us )?late\b/, ["late", "pay"]],
  [/\bprices?\b.*\b(?:need fixing|needs fixing|out of whack|out of date|messed up)\b/, ["price", "agreed"]]];
/** The kinds of business a customer can be ("shops", "contractors", "plumbers"), from the book customers are sorted by, and what people call them. */
const CALLED = new Set([...Object.entries(CUSTOMER_KINDS).flatMap(([k, words]) => [k, ...words]).filter((w) => !w.startsWith("!")).map((w) => stem(fold(w).split(/[ /]+/).at(-1))), "guy", "company", "companie", "firm", "dealer", "store", "place", "outfit", "business"]);
/** Their sentence with what they call their own customers put as "customers": "which steel shops are slipping". A word of what they sell stays. */
export function asCustomers(words, rows = []) {
  const ours = remember(rows, "words of what is sold", [rows.length], () => new Set([...new Set(rows.map((r) => r.what ?? ""))].flatMap((what) => stems(what))));
  return String(words).replace(/\b(which|what|any|every|each|all|the|my|our|those|these|of|show|list)?( ?)((?:[a-z]+ )?)([a-z]+s|shop|contractor|fabricator|(?<=\b(?:an?|each|every) )[a-z]+)\b/gi, (all, lead = "", gap, mod, w) => (CALLED.has(stem(w.toLowerCase())) && !ours.has(stem(w.toLowerCase())) ? `${lead}${gap}${/^(?:my|our|the|of|to|for|from|at|in|on|by|do|does|is|are|which|what|new|old|big|biggest|best|good|other)$/i.test(mod.trim()) ? mod : ""}${/^(?:an?|each|every)$/i.test(mod.trim() || lead) ? `${lead ? "" : mod}customer` : "customers"}` : all));
}

/** What stands between two asks in one sentence. */
const ALSO = /\b(?:and also|and then|also|plus|and)\b/i, JOINED = /\b(?:and|also|plus|then|another thing)\b/;

/** A list's name, or that name with a number after it where another list that shows something else has it already. */
function nameOfItsOwn(own, others) {
  let name = own.name;
  for (let n = 2; others.some((o) => same(o?.name, name) && !sameList(o, own)); n++) name = `${own.name.slice(0, 54)} (${n})`;
  return name;
}

/** A proposal kept by its key: the list with it added, and the one kept. It carries its key, so it is not proposed again. */
export function keepProposal(list = [], key = "", proposals = [], at = null) {
  const all = Array.isArray(list) ? list : [];
  const p = proposals.find((x) => x.key === key);
  if (!p) return { say: "That one isn't ready any more. Build shows the ones that are." };
  if (all.length >= MAX_OWN) return { say: `Build holds ${MAX_OWN} lists at most. Take one out, then turn this one on.` };
  if (all.some((o) => same(o?.name, p.name))) return { say: `You already have one called ${p.name}.` };
  const kept = { ...p.own, proposed: keptKey(p.key), ...(at ? { made_at: at } : {}) };
  return { list: [...all, kept], kept, said: `Turned on: ${p.name}. It shows on Today ${p.when}.` };
}
