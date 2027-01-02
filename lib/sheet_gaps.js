/**
 * What the days on a shop's own sheets already say is wrong, for any trade (docs/build/ONTOLOGY.md, "Gaps from their own sheets"). Four readings, each only
 * what the sheet itself proves:
 *
 *   out     a day its own heading calls the last one ("Cert good until", "Expires"), gone by, on a line nothing says is done with
 *   past    a day its heading calls due ("Promised", "Set by"), gone by, on a line nothing on the sheet says is over (lib/line_over.js). It is never called late
 *           or unfinished: it says how many, a few by name with the day, and what the sheet does say of them: the tab they are on ("Open jobs"), or how far along it
 *           marks them. Only of a line with neither does it say that the sheet doesn't say whether it is finished
 *
 *   short   a count at or under the figure its own line calls the one to order at ("Sticks on rack" 10, "Reorder at" 12), or under the least it is to be
 *           ("Min", "Par"), with no other column about an order for it
 *   unbilled  a line the sheet says is finished with nothing under its own invoice column, where finished lines nearly always have it, and what the prices
 *           on those lines come to
 *
 *   Each has brief too, what a row of a screen says after how many: "past "Promised"".
 *   sheetGaps({ inputs, ont, today })  -> [{ id, icon, title, says, act, facts: [[name, said]], on: { thing, title }, lines: [key] }], the kind with the most lines first
 *
 * Left out on purpose: two lines on one day for one truck or one crew (two stops are as likely as a mistake), a count under a figure its heading doesn't call a least,
 * and an old log nobody marks, where most of many lines have long gone by (LOG below, chosen by scripts/trial/due_bench.mjs). Pure.
 */
import { fold } from "./ontology.js";
import { kindLook } from "./icons.js";
import { INVOICED, LEAST, NOT_BEGUN, STATUS, doneReader, dueSaid, boxesOf, isBuying, laterReader, lends, openReader, overReader, tabSays } from "./line_over.js";
import { spelled } from "./spelled.js";

const said = (p) => spelled(p);
const LAST = /\b(?:good (?:until|till|thru|through|to)|valid (?:until|till|thru|through|to)|expires?|expiry|expiration|expired? (?:on|date))\b/;
/** A word that a line is over with, in any of its boxes. */
const OVER = /\b(?:done|closed?|complete[d]?|finished|shipped|delivered|cancel(?:l?ed)?|retired|scrapped|sold|void(?:ed)?|replaced|renewed|returned|used up|gone|expired|inactive|old|archived?|n\/?a|lapsed|out of (?:service|use)|empty|disposed|left|quit|former|dead|lost)\b/;
/** A file of nothing but what is over. */
const CLOSED = /\b(?:done|finished|completed|closed|archived?|history|delivered|shipped|old)\b/;
/** A column that says who a line is for or from. */
export const PARTY = /^(?:customer|cust|client|for|who|owner|account|company|vendor|supplier|grower|buyer)(?: name)?$/;
/** A quote runs out as a matter of course. */
const PASSING = /\b(?:quotes?|quoted|estimates?|bids?|proposals?|offers?)\b/i;
const MONTH = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"], dayOf = (d) => `${MONTH[+d.slice(5, 7) - 1]} ${+d.slice(8, 10)}, ${d.slice(0, 4)}`;
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1), low = (s) => (s === s.toUpperCase() ? s : s.charAt(0).toLowerCase() + s.slice(1)), n = (x) => x.toLocaleString("en-US");
/** The least there is to be, or one to stay over: a count that is just that is no reason to order yet. */
const UNDER = /^(?:min|minimum|par)\b|\b(?:below|under)$/;
/** What is there now: the usual names for it, or what the thing is counted in and where it is kept ("Sticks on rack", "Rolls in stock", "Yds left"), never hours or days. */
const COUNT = /^(?:on hand|qty on hand|quantity on hand|on hand qty|on hand now|in stock|stock on hand|qty in stock|count|counted|count now|have|we have|(?:qty|quantity) left|(?!(?:hours|hrs|days|weeks|months|years|shifts|jobs|orders|runs) )(?:qty |quantity )?\p{L}+s (?:(?:on|in|at) (?:the )?(?:hand|racks?|shelf|shelves|stock|floor|bins?|yard|stores?|warehouse|cooler|freezer|barn|crib|cage|shop)|left))$/u, ORDERED = /\b(?:order|orders|ordered|po|incoming|inbound|coming|eta|arriv\w*|due)\b/;
/** The figure a line says to order at, and the count it is held to: a sheet with one column of each, and nothing about what is already ordered. */
const shortOn = (fields) => { const nums = fields.filter(([, f]) => f.type === "number"), least = nums.filter(([p]) => LEAST.test(said(p))), count = nums.filter(([p]) => COUNT.test(said(p)));
  return least.length === 1 && count.length === 1 && !fields.some(([p]) => p !== least[0][0] && ORDERED.test(said(p))) ? { least: least[0][0], count: count[0][0] } : null; };
const NAMED = 3, few = (xs, day, who = () => "") => { const s = xs.slice(0, NAMED).map((x) => `${x._title}${who(x)} (${dayOf(day(x))})`), more = xs.length - s.length; return `${s.join(xs.slice(0, NAMED).some((x) => x._title.includes(",")) ? "; " : ", ")}${more ? ` and ${n(more)} more` : ""}`; };

/** An old log nobody marks: so many lines, few or none of those gone by ever said to be over, and many of them long gone by. Chosen by scripts/trial/due_bench.mjs. */
export const LOG = { lines: 10, long: 30, share: 0.4, marked: 0.2 };
const DAY = 86400000, before = (day, k) => new Date(Date.parse(`${day}T00:00:00Z`) - k * DAY).toISOString().slice(0, 10);
const oldLog = (dated, left, p, today, came, L = LOG) => dated.length >= L.lines && 1 - left.length / dated.filter((x) => x[p] < today).length < L.marked && left.filter((x) => x[p] < before(came, L.long)).length >= dated.length * L.share;
/** What isn't known of them, in the words of what they are. */
const unsaid = (def, name, one) => (/\bback\b/.test(name) ? `${one ? "it is" : "they are"} back` : isBuying(def) ? `${one ? "it" : "they"} came in` : /\b(?:pay|payments?|bills?|invoices?|rent|loans?)\b/.test(`${fold(def.name)} ${name}`) ? `${one ? "it is" : "they are"} paid` : /\bdue\b/.test(name) && !/^(?:date |day )?due(?: (?:date|day|by|on|out))?$/.test(name) ? `${one ? "it has" : "they have"} been done since` : `${one ? "it is" : "they are"} finished`);

/** The day it was last done, on a list of what comes round again: "Last checked" beside "Next due". What was last ordered, paid or said is another thing. */
const LAST_DONE = /^(?:date )?last (?!order|paid|pay|call|contact|spoke|talk|update|edit|price|cost|quote|sale|sold|name|invoice|bill)\p{L}+/u, AGAIN = /^next\b|\bnext (?:due|date)\b|\b\p{L}{3,} due\b/u;
const lastOf = (name, fields) => { const days = AGAIN.test(name) ? fields.filter(([p, f]) => f.type === "date" && LAST_DONE.test(said(p))) : []; return days.length === 1 ? days[0][0] : null; };

/** Whether a count may have a newer one further down: the same thing on two lines, however the sheet tells its things apart. */
function counted(def, things, fields, s) {
  if (def.keyProp !== "entry") return things.some((x) => / \(\d+\)$/.test(x[def.keyProp] ?? ""));
  const day = fields.find(([, f]) => f.type === "date")?.[0], once = !day || new Set(things.map((x) => x[day] ?? "")).size < 2;
  // counted all on one day, sizes tell two lines apart; over several days only names do, since any figure may have moved
  const by = fields.filter(([p, f]) => p !== "entry" && p !== s.least && p !== s.count && !ELSE.test(said(p)) && (f.type === "text" || (once && f.type === "number"))).map(([p]) => p);
  return !by.length || new Set(things.map((x) => JSON.stringify(by.map((p) => (typeof x[p] === "string" ? fold(x[p]) : x[p] ?? null))))).size < things.length;
}
/** Where a thing is kept, who counted it and what was noted say nothing of which thing it is. */
const ELSE = /\b(?:rack|racks|shelf|bin|aisle|row|bay|location|place|where|spot|kept|by|who|counter|initials|notes?|comments?|remarks?)\b|_in_the_sheet$| in the sheet$/;

/** How many finished lines must have an invoice, and what share of them, before one without says anything. */
export const BILLED = { lines: 5, share: 0.75 };
/** Words on a line that say there is to be no invoice, or not one of its own, wherever they stand. */
const NO_BILL = /\b(?:cancel(?:l?ed)?|void(?:ed)?|scrap(?:ped)?|warrant(?:y|ee)|no (?:charge|invoice|bill)|donat\w*|not (?:to be )?(?:charged|invoiced)|do(?:n'?t| not) (?:bill|charge|invoice)|paid cash)\b/;
/** Words that say so only where a shop says how a line stands or is paid: "none" under "Parts used" and "stock" under "Steel" say nothing of a bill. */
const NO_BILL_HERE = /\b(?:n\/?c|n\/a|none|free|samples?|internal|in ?house|for (?:stock|us|the shop)|stock|shop use|redo|re ?work|remake|credit(?:ed)?|comp(?:ed)?|gift|cash|demo)\b/;
const PAYS = /\b(?:bill\w*|invoic\w*|pay\w*|paid|charge\w*|terms|type|kind|reason|why)\b/;
/** The shop itself where the customer stands: work for its own use. */
const OURS = /^(?:for )?(?:the )?(?:our )?(?:stock|shop|in ?house|internal|us|ourselves|samples?|demo)(?: (?:stock|use))?$/;
const noBill = (x, text) => text.some(([p, h]) => { if (!x[p]) return false; const v = fold(x[p]); return PARTY.test(h) ? OURS.test(v) : NO_BILL.test(v) || ((STATUS.test(h) || PAYS.test(h)) && NO_BILL_HERE.test(v)); });
const LATER = /^(?:no|n|not? (?:yet|sent|done).*|pending|tb[abd]|to (?:do|bill|send|invoice).*|waiting.*|soon|later|\?+|0|false)$/;
const PRICE = /^(?:(?:agreed|quoted|job|our|total|selling|sell|contract|sale) )?(?:price|quote|amount|total|charge|value)(?: (?:agreed|quoted|total|charged))?$|^(?:agreed|quoted|charged)$/;
function unbilled({ def, things, fields, whole, today, hides, who, pile }) {
  if (isBuying(def)) return null;
  const heads = fields.filter(([p]) => p !== def.keyProp && INVOICED.test(said(p)) && !hides(p)), [by, f] = heads.find(([, x]) => x.type === "text" || x.type === "number") ?? heads[0] ?? [];
  if (!by) return null;
  const done = doneReader({ def, today }), all = whole && pile.files.every((x) => FINISHED.test(fold(x))), text = fields.filter(([p, x]) => x.type === "text" && p !== by).map(([p]) => [p, fold(said(p))]);
  const empty = (v) => v == null || v === "" || v === false || v === 0 || (typeof v === "string" && LATER.test(fold(v)));
  // on a sheet that prices its lines, one priced at nothing has nothing to bill
  const prices = fields.filter(([p, x]) => x.type === "number" && PRICE.test(said(p)) && (x.unit === "$" || (!x.unit && /price|quote|charge/.test(said(p)))) && !hides(p)).map(([p]) => p), price = prices.length === 1 ? prices[0] : prices.find((p) => /agreed|quoted/.test(said(p))) ?? null;
  // every finished line is counted, so the figures here are the ones a count down the sheet gives; one that says there is nothing to bill is no gap, and is said apart
  const over = things.filter((x) => !x.crossed_out_in_the_sheet && (all || done(x))), bare = over.filter((x) => empty(x[by])), none = bare.filter((x) => !noBill(x, text) && !(price && x[price] === 0)), has = over.length - bare.length, free = bare.length - none.length;
  if (!none.length || has < BILLED.lines || has < (over.length - free) * BILLED.share) return null;
  const day = fields.find(([p, x]) => x.type === "date" && FINISHED.test(said(p)))?.[0], at = (x) => (day ? x[day] : null) ?? "", xs = none.toSorted((a, b) => (at(a) < at(b) ? -1 : at(a) > at(b) ? 1 : 0));
  const one = xs.length === 1, noun = low(one ? def.name : def.plural), head = said(by), numbered = f.type !== "yes/no" && f.type !== "date" && !/^(?:invoiced|billed)/.test(head), priced = price ? xs.filter((x) => x[price] > 0) : [], total = priced.reduce((t, x) => t + x[price], 0), sum = dollars(total);
  const lacks = f.type === "yes/no" ? `${one ? "is" : "are"} not marked "${head}"` : numbered ? `${one ? "has" : "have"} no ${/^bill/.test(head) ? "bill" : "invoice"} number` : `${one ? "has" : "have"} nothing under "${cap(head)}"`;
  const named = xs.slice(0, ALL).map((x) => [`${x._title}${who(x)}`, price && x[price] > 0 ? ` (${dollars(x[price])})` : ""]), more = xs.length - named.length;
  const comes = priced.length ? ` The "${said(price)}" on ${priced.length < xs.length ? `${n(priced.length)} of them` : one ? "it" : "them"} comes to ${sum}.` : "", rest = f.type === "yes/no" ? "are" : numbered ? "have one" : "have it filled in";
  return { by, lines: xs.map((x) => x._key), ...(priced.length ? { worth: total, stake: "not invoiced" } : {}), brief: `finished ${f.type === "yes/no" ? `and not marked "${brief(head)}"` : numbered ? `with no ${/^bill/.test(head) ? "bill" : "invoice"} number` : `with nothing under "${brief(cap(head))}"`}`, title: `${n(xs.length)} ${/^(?:finished|done|completed|shipped)\b/.test(noun) ? "" : "finished "}${noun} ${lacks}`,
    says: `${named.map((x) => x.join("")).join(named.some(([x]) => x.includes(",")) ? "; " : ", ")}${more ? ` and ${n(more)} more` : ""}.${comes} The other ${n(has)} finished on your sheet ${rest}${free ? `, and ${n(free)} more ${free === 1 ? "says" : "say"} there is nothing to bill` : ""}.`,
    act: "Hear of each one left without an invoice", facts: [[numbered ? "No invoice number" : `Not under "${cap(head)}"`, `${n(xs.length)} of ${n(over.length)} finished`], ...(priced.length ? [[cap(said(price)), sum]] : []), ...(pile.files.length ? [["Read from", pile.files.at(-1)]] : [])] };
}
/** A heading or a file that says its lines are finished, and not only that they were paid for. */
const FINISHED = /\b(?:done|finish(?:ed)?|completed?|shipped|delivered|picked up|collected|installed)\b/;
const dollars = (v) => `$${v.toLocaleString("en-US", { minimumFractionDigits: Number.isInteger(v) ? 0 : 2, maximumFractionDigits: 2 })}`;
/** A heading as a row of a screen has room for it: its first words. */
const brief = (h) => (h.length <= 24 ? h : `${h.slice(0, 22).replace(/\s+\S*$/, "")}\u2026`);
/** As many as are named where each one is something to act on. */
const ALL = 8;
/** What a sheet says of lines past their day: "has 4 on its "Open jobs" tab, and doesn't say whether the rest are finished". */
function stands(xs, open, unknown, files, { mark = () => null, box = null, last = null } = {}) {
  const by = new Map(), one = xs.length === 1; let rest = 0;
  for (const x of xs) { const own = mark(x), o = open(x) ?? (own ? { mark: own } : null); if (!o) { rest += 1; continue; } const k = o.tab ? `on its "${o.tab}" tab` : `marked "${low(o.mark)}"`; by.set(k, (by.get(k) ?? 0) + 1); }
  // finished lines have this box filled, and none of these has: that is the sheet saying so
  const blank = box && xs.every((x) => x[box] == null || x[box] === "" || x[box] === false) ? `nothing under "${cap(said(box))}" on ${one ? "that line" : "any of them"}` : null;
  if (!by.size && blank) return `has ${blank}.`;
  if (!by.size && last && xs.every((x) => x[last])) return `has an earlier day under "${cap(said(last))}" on ${one ? "it" : "all of them"}.`;
  // the whole file may say it in its name: "PO open"
  if (!by.size) { const name = files.at(-1)?.replace(/\.\w{2,5}$/, ""); return files.length && files.every((f) => tabSays(f.replace(/\.\w{2,5}$/, "").replace(/[_-]+/g, " ")) === "open") ? `is called "${name}".` : `doesn't say whether ${unknown(one)}.`; }
  const all = [...by].sort((a, b) => b[1] - a[1]), top = all.slice(0, NAMED), more = all.slice(NAMED).reduce((t, [, c]) => t + c, 0);
  const has = `has ${!rest && all.length === 1 ? `${one ? "it" : "them"} ${all[0][0]}` : [...top.map(([k, c]) => `${n(c)} ${k}`), ...(more ? [`${n(more)} marked another way`] : [])].join(", ")}`;
  if (blank) return `${has}${rest || all.length > 1 ? "," : ""} and ${blank}.`;
  return `${has}${rest ? ` and doesn't say whether ${unknown(rest === 1).replace(/^(?:it|they)\b/, rest === 1 ? "the other one" : "the rest")}` : ""}.`;
}
export function sheetGaps({ inputs, ont, today }) {
  if (!today || !ont) return [];
  const out = [];
  for (const [kind, def] of Object.entries(ont.kinds)) {
    const pile = inputs?.setup?.pile?.[kind];
    if (!def.own || !pile || ont.hides?.(kind) || PASSING.test(def.name)) continue;
    const things = ont.things(kind), fields = Object.entries(def.fields), words = fields.filter(([, f]) => f.type === "text").map(([p]) => p);
    // lines of a log, or one name on two lines: a later line may be the renewal, so none of them is said to have run out
    const renewed = def.keyProp === "entry" || things.some((x) => / \(\d+\)$/.test(x[def.keyProp] ?? ""));
    const over = (x) => x.crossed_out_in_the_sheet || words.some((p) => p !== def.keyProp && x[p] && OVER.test(fold(x[p]))) || fields.some(([p, f]) => f.type === "yes/no" && x[p] === true && OVER.test(said(p)));
    // a number alone names nobody, so who it is for stands beside it
    const party = fields.find(([p, f]) => p !== def.keyProp && f.type === "text" && PARTY.test(said(p)))?.[0], who = (x) => (party && x[party] && !/\p{L}{3}/u.test(x._title) ? ` ${x[party]}` : "");
    const doneFor = (due) => overReader({ def, colorOver: Boolean(pile.color_over), today, due }), open = openReader({ def }), whole = pile.files.length > 0 && pile.files.every((f) => CLOSED.test(fold(f)));
    // one thing on two lines, or a log by the day: a later line may be the newer count. A place alone ("A2") is said by what is on it
    const s = !whole && shortOn(fields), again = Boolean(s) && counted(def, things, fields, s);
    // a list with no name of its own for a line ("Boro, Dec 14, 2026 (2)") says it by what it is and its sizes: "Boro, od 16 mm, wall 1.5 mm"
    const word = def.keyProp === "entry" ? words.find((p) => p !== "entry" && things.some((x) => /\p{L}{3}/u.test(x[p] ?? ""))) : null, alike = Boolean(word) && new Set(things.map((x) => fold(x[word]))).size < things.length;
    const sizes = s && alike ? fields.filter(([p, f]) => f.type === "number" && p !== s.least && p !== s.count).slice(0, 2).map(([p]) => p) : [], size = (p, v) => { const [, h, unit] = /^(.+?)(?: (mm|cm|in|ft|m|ga|oz|lbs?))?$/.exec(said(p)); return `${h} ${n(v)}${unit ? ` ${unit}` : ""}`; };
    const calls = (x) => (word && x[word] ? [x[word], ...sizes.filter((p) => x[p] != null).map((p) => size(p, x[p]))].join(", ") : /\p{L}{3}/u.test(x._title) ? x._title : words.map((p) => x[p]).find((v) => v && /\p{L}{3}/u.test(v)) ?? x._title);
    if (s && !again && !ont.hides?.(kind, s.least) && !ont.hides?.(kind, s.count)) {
      const xs = things.filter((x) => x[s.least] > 0 && x[s.count] != null && x[s.count] >= 0 && (x[s.count] < x[s.least] || (x[s.count] === x[s.least] && !UNDER.test(said(s.least)))) && !over(x)).sort((a, b) => a[s.count] / a[s.least] - b[s.count] / b[s.least]), top = xs.slice(0, NAMED);
      const level = xs.some((x) => x[s.count] === x[s.least]) ? "at or under" : "under", stale = pile.day && pile.day <= before(today, 7), at = low(said(s.least)), what = `${n(xs.length)} ${low(xs.length === 1 ? def.name : def.plural)}`;
      if (xs.length) out.push({ id: `sheet:${kind}:${s.least}`, n: xs.length, icon: kindLook(kind)[0], lines: xs.map((x) => x._key), on: { thing: kind, title: def.plural }, brief: `${level} ${xs.length === 1 ? "its" : "their"} own ${brief(at)}`, title: `${what} ${level} ${xs.length === 1 ? "its" : "their"} own "${at}"`,
        says: `${top.map((x) => `${calls(x)} (${n(x[s.count])}, ${at} ${n(x[s.least])})`).join(top.some((x) => calls(x).includes(",")) ? "; " : ", ")}${xs.length > NAMED ? ` and ${n(xs.length - NAMED)} more` : ""}. ${stale ? `Your sheet came in on ${dayOf(pile.day)}, so what came since isn't in it.` : "Your own sheet says so."}`,
        act: "Hear of each one the day it runs low", facts: [[`${cap(level)} "${cap(said(s.least))}"`, `${n(xs.length)} of ${n(things.length)}`], ...(pile.files.length ? [["Read from", pile.files.at(-1)]] : [])] });
    }
    const u = unbilled({ def, things, fields, whole, today, hides: (p) => ont.hides?.(kind, p), who, pile });
    if (u) out.push({ id: `sheet:${kind}:${u.by}`, n: u.lines.length, icon: kindLook(kind)[0], on: { thing: kind, title: def.plural }, ...u, unbilled: true });
    for (const [p, f] of fields) {
      if (f.type !== "date" || ont.hides?.(kind, p)) continue;
      const name = said(p), by = (x) => x[p], sorted = (xs) => xs.toSorted((a, b) => (a[p] < b[p] ? -1 : a[p] > b[p] ? 1 : 0)), many = (xs) => `${n(xs.length)} ${low(xs.length === 1 ? def.name : def.plural)}`;
      const put = (xs, g) => out.push({ id: `sheet:${kind}:${p}`, n: xs.length, icon: kindLook(kind)[0], lines: xs.map((x) => x._key), on: { thing: kind, title: def.plural }, facts: [[`Past "${cap(name)}"`, `${n(xs.length)} of ${n(things.length)}`], ["The oldest", dayOf(xs[0][p])], ...(pile.files.length ? [["Read from", pile.files.length > 1 ? `${pile.files.at(-1)} and ${n(pile.files.length - 1)} more` : pile.files[0]]] : [])], ...g });
      if (LAST.test(name)) {
        const xs = renewed ? [] : sorted(things.filter((x) => x[p] && x[p] < today && !over(x)));
        if (xs.length) put(xs, { brief: `past ${xs.length === 1 ? "its" : "their"} "${brief(name)}" day`, title: `${many(xs)} past ${xs.length === 1 ? "its" : "their"} "${name}" day`, says: `${few(xs, by)}. Your own sheet says so.`, act: "Hear of each one before its day comes" });
      } else if (dueSaid(name) && !whole) {
        // one name on two lines (each time a thing is lent is its own): over where either says so, and still to come where the later one is
        const done = doneFor(p), last = lastOf(name, fields), later = laterReader({ def, things, due: p }), since = (x) => Boolean(last && x[last] && x[last] >= x[p]) || Boolean(later?.(x));
        const came = pile.day && pile.day < today ? pile.day : today, dated = things.filter((x) => x[p]), same = Map.groupBy(things, (x) => (def.keyProp === "entry" || lends(def) ? x._key : fold(String(x[def.keyProp] ?? x._key)).replace(/ \(\d+\)$/, ""))), latest = [...same.values()].flatMap((xs) => (xs.some((x) => done(x) || since(x)) ? [] : [xs.toSorted((a, b) => ((a[p] ?? "") < (b[p] ?? "") ? 1 : -1))[0]]));
        const xs = sorted(latest.filter((x) => x[p] && x[p] < today)); if (!xs.length || oldLog(dated, dated.filter((x) => x[p] < today && !done(x) && !since(x)), p, today, came)) continue;
        const idle = xs.filter((x) => words.some((w) => x[w] && NOT_BEGUN.test(fold(x[w])))), act = "Hear of each one before its day comes";
        if (idle.length === xs.length) { put(xs, { brief: `past "${brief(cap(name))}" and not started`, title: `${many(xs)} past due and not started`, says: `${few(xs, by, who)}. Your own sheet says so.`, act }); continue; }
        const one = xs.length === 1, paint = xs.filter((x) => x.colored_in_the_sheet).length, stale = came <= before(today, 7);
        put(xs, { brief: `past "${brief(cap(name))}"`, title: `${many(xs)} past the day under "${cap(name)}"`, says: `${few(xs, by, who)}. Your sheet${stale ? ` came in on ${dayOf(came)} and` : ""} ${stands(xs, open, (single) => unsaid(def, name, single), pile.files, { ...boxesOf({ def, things }), last })}${paint ? ` ${one ? "It is" : `${n(paint)} ${paint === 1 ? "is" : "are"}`} colored in it.` : ""}`, act });
      }
    }
  }
  // work nobody was billed for is money not yet asked for, so it stands over a day gone by or a low count
  return out.sort((a, b) => Boolean(b.unbilled) - Boolean(a.unbilled) || b.n - a.n).map(({ n: _, ...g }) => g);
}
