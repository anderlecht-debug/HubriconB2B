/**
 * Built, ready before the owner lifts a finger (docs/build/FDE.md, "Ready on day one", 2026-12-13). Hagen: "Works
 * without AI; the owner's AI amplifies." Three lists proposed for Built, each one of lib/own.js's own kinds (a measure
 * with its line, or a shared reading), checked by lib/own.js readOwn and worked out by lib/own.js ownResult on the
 * owner's own file, with today's names. A proposal stays a proposal until the owner taps Keep in the signed-in app
 * (lib/owner_route.js); keeping one sends nothing, seals nothing and charges nothing, like every list (lib/own.js).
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
 *   proposeLists({ inputs, asOf, discovery, kept })    -> up to three: { key, from, name, asked, why, said, when, own,
 *                                                         rows, total, needs }; `heard` names the answer it came from
 *   proposeForGaps({ inputs, asOf, gaps })              -> one for each gap said in the app that the word rules can build
 *   keysHeard(answer, { inputs, asOf })                 -> the keys of the lists one answer asks for
 *   keepProposal(list, key, proposals, at)              -> { list, kept } or { say }
 *
 * Pure: no clock, no storage, no network.
 */
import { DISCOVERY } from "./demo.js";
import { MAX_OWN, ownResult, ownSaid, readOwn } from "./own.js";

const DAY = 86400000;
const dayNo = (iso) => Math.floor(Date.parse(`${String(iso).slice(0, 10)}T00:00:00Z`) / DAY);
const median = (xs) => { const s = [...xs].sort((a, b) => a - b); return s.length ? (s.length % 2 ? s[(s.length - 1) / 2] : (s[s.length / 2 - 1] + s[s.length / 2]) / 2) : null; };
const fold = (s) => String(s ?? "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[’']/g, "'").replace(/[^a-z0-9'/]+/g, " ").trim();
const same = (a, b) => String(a ?? "").trim().toLowerCase() === String(b ?? "").trim().toLowerCase();
const WHEN = { day: "every morning", 1: "every Monday", 5: "every Friday" };
/** What a list's rows are, as the owner counts them: items for a supplier's rises and what's running low, else accounts. */
export const nounOf = (own) => (own?.reading === "supplier_rises" || own?.reading === "running_low" ? "item" : "account");

/** The three answers proposals read, as Hagen typed them on the demo. */
export const HEARD = ["bend", "gaps", "wish"];
/** How each answer is said back to the owner, above its proposal. */
const HEARD_LEAD = {
  bend: "On the call you said your software makes you work its way here",
  gaps: "On the call you said you still do this by hand",
  wish: "On the call you said you'd have it built to do this",
};

/** "Fryer oil, 35 lb jug" as an owner says it: "fryer oil". A word in capitals ("BBQ sauce", "DEF") keeps them. */
export function itemWords(what = "") {
  const s = String(what).split(",")[0].trim();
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
 * What an answer can be asking for, each with the list it becomes. Read in the order the words come in the answer; these
 * are lib/own.js LIST_READINGS and MEASURES with a line, the item ones are built per item (itemList, itemFitList).
 * "supplier" wants a supplier or vendor named as the one that went up: "my costs went up" alone stays with "price".
 */
export const INTENTS = [
  { key: "stock", re: /\b(stock|inventory|run(?:ning)? (?:out|low)|out of stock|stockouts?|purchase orders?|what to (?:re-?)?order|order(?:ing)? from (?:my |our |the )?(?:suppliers?|vendors?))\b/,
    list: { name: "Running low", reading: "running_low", every: "day" }, asked: "What's running low before a new order would arrive?",
    why: "Each item you counted, at its own pace from your invoices, against when an order would arrive." },
  { key: "pay", re: /\b(payments?|collect(?:ing|ions?)?|receivables?|a\/r|overdue|past due|late pay\w*|slow pay\w*|who owes|owes? me|get(?:ting)? paid|chas\w* (?:money|checks?|payments?|invoices?))\b/,
    list: { name: "Slow to pay", reading: "slow_payers", every: 5 }, asked: "Who's paying slower than they usually do?",
    why: "Each account against its own usual days to pay, from your invoices." },
  { key: "supplier", re: /\b(?:(?:suppliers?|vendors?)(?: \w+){0,3} (?:(?:went|go|goes|going|gone) up|rais\w+|increas\w+|hik\w+|bump\w+|put(?:s|ting)? (?:\w+ ){0,4}up)|(?:supplier|vendor) (?:price |cost )?(?:increases?|rises?|hikes?)|(?:price|cost) (?:increases?|rises?|hikes?) from (?:my |our |the |a )?(?:suppliers?|vendors?))\b/,
    list: { name: "Suppliers that went up", reading: "supplier_rises", every: 1 }, asked: "Which suppliers went up on me lately, and on what?",
    why: "Each item on your supplier bills, what it cost you before against what it costs now, where the rise has held." },
  { key: "price", re: /\b(prices?|pricing|price (?:list|sheet)s?|margins?|price increases?|raise (?:my |our )?prices|costs? (?:went|go|goes|going) up)\b/,
    list: { name: "Prices behind cost", reading: "stale_prices", every: 1 }, asked: "Whose prices haven't moved while my cost went up?",
    why: "What each account pays for an item, against what your supplier bills say it costs you now." },
  { key: "spend", re: /\b(spend(?:ing)?|buying less|ordering less|smaller orders?|orders? (?:are |getting )*smaller|dropp(?:ed|ing) off|volume)\b/,
    list: { name: "Spending less", measure: "spend_change_pct", op: "under", value: -25, every: 1 }, asked: "Who's spending a quarter less than usual?",
    why: "Each account's last 4 weeks against its usual 4 weeks, from your invoices." },
  { key: "reorder", re: /\b(re-?order(?:s|ed|ing)?|hasn'?t ordered|haven'?t ordered|not ordered|stopp?(?:ed)? ordering|quit ordering|gone quiet|went quiet|who'?s late|late on|follow(?:ing)?[ -]?ups?|check(?:ing)? in|call(?:ing)? (?:them|customers|accounts)|chas\w* (?:customers|accounts|orders))\b/,
    list: { name: "Late on their usual", measure: "days_past_usual", op: "over", value: 7, every: "day" }, asked: "Who's more than a week past their usual order?",
    why: "Each account against its own usual gap between orders, from your invoices." },
];

/**
 * What Hubris finds in the owner's files that used to become a move of its own (a price raised, a note sent), offered
 * instead as a list to keep: the shared readings of lib/own.js, most money first. The same names and words as the
 * INTENTS that ask for them, so a list heard on the call and the same list found are one proposal, not two.
 */
const intentList = (key) => { const x = INTENTS.find((i) => i.key === key); return { key, intent: key, raw: { name: x.list.name, asked: x.asked, ...x.list }, why: `Found in your files. ${x.why}` }; };
export const FOUND = [
  intentList("price"),
  intentList("supplier"),
  intentList("pay"),
  { key: "lapsed", intent: "lapsed", raw: { name: "Gone quiet", asked: "Who's been quiet far longer than they ever have?", reading: "lapsed", every: 1 },
    why: "Found in your files. Each account against the longest it has ever gone between orders, from your invoices." },
];

/**
 * The owner's items most of their accounts buy again and again (three days of it or more), most such accounts first,
 * each with the gap most of those accounts keep between buying it.
 */
export function regularItems(rows = [], asOf = null) {
  const end = asOf ? dayNo(asOf) : null;
  const items = new Map();
  for (const r of rows) {
    if (!r.who || !r.when || (end != null && dayNo(r.when) > end)) continue;
    const code = r.code ?? r.what;
    if (!code) continue;
    const it = items.get(code) ?? { code, what: r.what ?? code, days: new Map() };
    const d = it.days.get(r.who) ?? new Set();
    d.add(String(r.when).slice(0, 10));
    it.days.set(r.who, d);
    items.set(code, it);
  }
  return [...items.values()].map((it) => {
    const gaps = [...it.days.values()].filter((d) => d.size >= 3).map((d) => {
      const ds = [...d].sort().slice(-10);
      return median(ds.slice(1).map((x, i) => dayNo(x) - dayNo(ds[i])));
    });
    return { code: it.code, what: it.what, regulars: gaps.length, gap: gaps.length ? Math.round(median(gaps)) : null };
  }).filter((it) => it.regulars > 0 && it.gap > 0).sort((a, b) => b.regulars - a.regulars || a.what.localeCompare(b.what));
}

/** The list for one item: its regular buyers who have gone over twice the gap most of them keep. */
function itemList(it, rank) {
  const spoken = itemWords(it.what), short = String(it.what).split(",")[0].trim();
  const days = Math.min(730, Math.max(7, Math.round(it.gap * 2)));
  return {
    key: `item:${it.code}`, intent: "item",
    raw: { name: `${short} watch`.slice(0, 60), asked: `Who usually buys ${spoken} and hasn't in over ${days} days?`, measure: "days_since_item", op: "over", value: days, item: it.code, every: "day" },
    why: `${it.regulars} of your accounts buy ${spoken} again and again${rank === 0 ? ", more than buy any other item" : ""}. Most buy it about every ${it.gap} days; this shows who has gone over twice that.`,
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
    why: `Accounts with no ${spoken} on any invoice, whose own buying is mostly what its ${it.regulars} regular buyer${it.regulars === 1 ? "" : "s"} buy and your other accounts mostly do not.`,
  };
}

/** Where an answer names one of the owner's items, the first one it names. */
function itemIn(answer, items) {
  const a = ` ${fold(answer)} `;
  let best = null;
  for (const it of items) {
    const w = fold(itemWords(it.what));
    if (w.length < 3) continue;
    const at = a.indexOf(` ${w} `);
    if (at >= 0 && (!best || at < best.at)) best = { at, it };
  }
  return best;
}

/**
 * Every list a sentence of the owner's asks for, in the order its words come: an item of theirs it names (who stopped
 * buying it, or, where the words ask who never has, who should be buying it), then INTENTS.
 */
function hitsIn(words, items) {
  const a = fold(words);
  const hits = [];
  const named = itemIn(words, items);
  if (named) hits.push({ at: named.at, ...(NEVER.test(a) && !STOPPED.test(a) ? itemFitList(named.it) : itemList(named.it, items.indexOf(named.it))) });
  for (const intent of INTENTS) {
    const m = intent.re.exec(a);
    if (m) hits.push({ at: m.index, key: intent.key, intent: intent.key, raw: { name: intent.list.name, asked: intent.asked, ...intent.list }, why: intent.why });
  }
  return hits.sort((x, y) => x.at - y.at);
}
/** The owner's words as they are quoted back: whole when short, else cut at a word, with no full stop of their own. */
const quoted = (words) => (words.length > 140 ? `${words.slice(0, 140).replace(/\s+\S*$/, "")}…` : words).replace(/[.\s]+$/, "");

/** Every list an answer of the call asks for, in the order its words come, each carrying the answer it was heard in. */
function heardIn(key, answer, items) {
  return hitsIn(answer, items).map((h) => ({ ...h, from: "discovery", heard: key, why: `${HEARD_LEAD[key]}: “${quoted(answer)}.” ${h.why}` }));
}

/**
 * Up to three proposals: what the demo's answers ask for first, in the order the owner said it, then what Hubris found
 * (FOUND), then the owner's own items, then accounts spending less. Each is checked by readOwn and worked out by ownResult on the owner's own file,
 * with today's names. A proposal the owner already keeps (by its key or its name) is left out, and none is proposed
 * once Built holds MAX_OWN lists.
 */
export function proposeLists({ inputs = null, asOf = null, discovery = null, kept = [] } = {}) {
  const rows = inputs?.rows ?? [];
  if (!rows.length || !asOf) return [];
  const items = regularItems(rows, asOf);
  const heard = discoveryOf(discovery);
  const candidates = [];
  for (const k of HEARD) if (heard[k]) candidates.push(...heardIn(k, heard[k], items));
  // what Hubris found in the owner's files, offered as a list to keep and never acted on (Hagen, 2026-12-19, on a card:
  // "Only what owners name or keep"; lib/agent.js OWN_MOVES): each only where it shows somebody today
  for (const f of FOUND) {
    const c = { ...f, from: "found", raw: { ...f.raw } };
    const r = readOwn(c.raw, { rows });
    if (r.own && ownResult(r.own, inputs, asOf).total) candidates.push(c);
  }
  // the owner's items: the first two whose list shows somebody today, else the most-bought
  const shown = [];
  for (const [i, it] of items.entries()) {
    if (shown.length >= 2) break;
    const c = { ...itemList(it, i), from: "items" };
    const r = readOwn(c.raw, { rows });
    if (r.own && ownResult(r.own, inputs, asOf).total) shown.push(c);
  }
  candidates.push(...(shown.length ? shown : items.slice(0, 1).map((it) => ({ ...itemList(it, 0), from: "items" }))));
  const spend = INTENTS.find((x) => x.key === "spend");
  candidates.push({ key: "spend", intent: "spend", from: "items", raw: { name: spend.list.name, asked: spend.asked, ...spend.list }, why: spend.why });

  const keptList = Array.isArray(kept) ? kept : [];
  if (keptList.length >= MAX_OWN) return [];
  const out = [], seen = new Set();
  for (const c of candidates) {
    if (out.length >= 3) break;
    if (seen.has(c.key) || seen.has(c.raw.name.toLowerCase())) continue;
    seen.add(c.key); seen.add(c.raw.name.toLowerCase());
    const r = readOwn(c.raw, { rows });
    if (!r.own) continue;
    out.push({ key: `p:${c.key}`, from: c.from, ...(c.heard ? { heard: c.heard } : {}), name: r.own.name, asked: r.own.asked, why: c.why, said: ownSaid(r.own), when: WHEN[r.own.every] ?? "every week", noun: nounOf(r.own), own: r.own });
  }
  return out.filter((p) => !keptList.some((o) => o?.proposed === p.key || same(o?.name, p.name)))
    .map((p) => ({ ...p, ...ownResult(p.own, inputs, asOf) }));
}

/**
 * The keys of the lists one answer of the call asks for ("p:reorder", "p:item:CTF-5"), whether or not each is still
 * proposed: lib/owner_gaps.js reads them to say which answers a kept list was built from.
 */
export function keysHeard(answer, { inputs = null, asOf = null } = {}) {
  const rows = inputs?.rows ?? [];
  if (!rows.length || !asOf || !answer) return [];
  return hitsIn(String(answer), regularItems(rows, asOf)).filter((h) => readOwn(h.raw, { rows }).own).map((h) => ({ key: `p:${h.key}`, name: h.raw.name }));
}

/**
 * What the owner said in the signed-in app, any day after the call (lib/owner_gaps.js), read by the same word rules as
 * the call's answers: for each gap, the first list its words ask for that the owner's files can fill. The list is asked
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
  const items = regularItems(rows, asOf);
  const out = [];
  for (const g of gaps) {
    if (!g?.id || typeof g.words !== "string") continue;
    for (const h of hitsIn(g.words, items)) {
      const r = readOwn({ ...h.raw, asked: g.words }, { rows });
      if (!r.own) continue;
      // its `asked` is the owner's own sentence, so `why` says only how the list is worked out
      out.push({ gap: g.id, key: `g:${g.id}`, from: "gap", name: r.own.name, asked: r.own.asked, why: h.why, said: ownSaid(r.own),
        when: WHEN[r.own.every] ?? "every week", noun: nounOf(r.own), own: r.own, ...ownResult(r.own, inputs, asOf) });
      break;
    }
  }
  return out;
}

/** A proposal kept by its key: the list with it added, and the one kept. It carries its key, so it is not proposed again. */
export function keepProposal(list = [], key = "", proposals = [], at = null) {
  const all = Array.isArray(list) ? list : [];
  const p = proposals.find((x) => x.key === key);
  if (!p) return { say: "That one isn't ready any more. Built shows the ones that are." };
  if (all.length >= MAX_OWN) return { say: `Built holds ${MAX_OWN} lists at most. Take one out, then keep this one.` };
  if (all.some((o) => same(o?.name, p.name))) return { say: `You already keep one called ${p.name}.` };
  const kept = { ...p.own, proposed: p.key, ...(at ? { made_at: at } : {}) };
  return { list: [...all, kept], kept, said: `Kept: ${p.name}. It shows on Today ${p.when}.` };
}
