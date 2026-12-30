/**
 * What the days on a shop's own sheets already say is wrong, for any trade (docs/build/ONTOLOGY.md, "Gaps from their own sheets"). Three readings, each only
 * what the sheet itself proves:
 *
 *   out     a day its own heading calls the last one ("Cert good until", "Expires"), gone by, on a line nothing says is done with
 *   past    a day its heading calls due ("Promised", "Set by"), gone by, on a line nothing on the sheet says is over (lib/line_over.js). It is never called late
 *           or unfinished: it says how many, a few by name with the day, and what the sheet does say of them: the tab they are on ("Open jobs"), or how far along it
 *           marks them. Only of a line with neither does it say that the sheet doesn't say whether it is finished
 *
 *   short   a count under the figure its own line calls the one to order at ("On hand" 85, "Reorder at" 150), with no other column about an order for it
 *
 *   sheetGaps({ inputs, ont, today })  -> [{ id, icon, title, says, act, facts: [[name, said]], on: { thing, title }, lines: [key] }], the kind with the most lines first
 *
 * Left out on purpose: two lines on one day for one truck or one crew (two stops are as likely as a mistake), a count under a figure its heading doesn't call a least,
 * and an old log nobody marks, where most of many lines have long gone by (LOG below, chosen by scripts/trial/due_bench.mjs). Pure.
 */
import { fold } from "./ontology.js";
import { kindLook } from "./icons.js";
import { dueSaid, isBuying, openReader, overReader } from "./line_over.js";

const said = (p) => p.replace(/_/g, " ");
const LAST = /\b(?:good (?:until|till|thru|through|to)|valid (?:until|till|thru|through|to)|expires?|expiry|expiration|expired? (?:on|date))\b/;
const NOT_BEGUN = /^(?:not (?:yet )?started|not begun)$/;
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
/** The figure a line says to order at, and the count it is held to: a sheet with one column of each, and nothing about what is already ordered. */
const LEAST = /^(?:re ?order (?:at|point|level|when)|re ?order|order at|order when|min|minimum|min (?:qty|quantity|stock|level|on hand)|par|par level|low at)$/;
const COUNT = /^(?:on hand|qty on hand|quantity on hand|on hand qty|on hand now|in stock|stock on hand|qty in stock|count|counted|count now|have|we have)$/, ORDERED = /\b(?:order|orders|ordered|po|incoming|inbound|coming|eta|arriv\w*|due)\b/;
const shortOn = (fields) => { const nums = fields.filter(([, f]) => f.type === "number"), least = nums.filter(([p]) => LEAST.test(said(p))), count = nums.filter(([p]) => COUNT.test(said(p)));
  return least.length === 1 && count.length === 1 && !fields.some(([p]) => p !== least[0][0] && ORDERED.test(said(p))) ? { least: least[0][0], count: count[0][0] } : null; };
const NAMED = 3, few = (xs, day, who = () => "") => { const s = xs.slice(0, NAMED).map((x) => `${x._title}${who(x)} (${dayOf(day(x))})`), more = xs.length - s.length; return `${s.join(xs.slice(0, NAMED).some((x) => x._title.includes(",")) ? "; " : ", ")}${more ? ` and ${n(more)} more` : ""}`; };

/** An old log nobody marks: so many lines, few or none of those gone by ever said to be over, and many of them long gone by. Chosen by scripts/trial/due_bench.mjs. */
export const LOG = { lines: 10, long: 30, share: 0.4, marked: 0.2 };
const DAY = 86400000, before = (day, k) => new Date(Date.parse(`${day}T00:00:00Z`) - k * DAY).toISOString().slice(0, 10);
const oldLog = (dated, left, p, today, came, L = LOG) => dated.length >= L.lines && 1 - left.length / dated.filter((x) => x[p] < today).length < L.marked && left.filter((x) => x[p] < before(came, L.long)).length >= dated.length * L.share;
/** What isn't known of them, in the words of what they are. */
const unsaid = (def, name, one) => (/\bback\b/.test(name) ? `${one ? "it is" : "they are"} back` : isBuying(def) ? `${one ? "it" : "they"} came in` : /\b(?:pay|payments?|bills?|invoices?|rent|loans?)\b/.test(`${fold(def.name)} ${name}`) ? `${one ? "it is" : "they are"} paid` : /\bdue\b/.test(name) && !/^(?:date |day )?due(?: (?:date|day|by|on|out))?$/.test(name) ? `${one ? "it has" : "they have"} been done since` : `${one ? "it is" : "they are"} finished`);

/** What a sheet says of lines past their day: "has 4 on its "Open jobs" tab, and doesn't say whether the rest are finished". */
function stands(xs, open, unknown) {
  const by = new Map(), one = xs.length === 1; let rest = 0;
  for (const x of xs) { const o = open(x); if (!o) { rest += 1; continue; } const k = o.tab ? `on its "${o.tab}" tab` : `marked "${low(o.mark)}"`; by.set(k, (by.get(k) ?? 0) + 1); }
  if (!by.size) return `doesn't say whether ${unknown(one)}.`;
  const all = [...by].sort((a, b) => b[1] - a[1]), top = all.slice(0, NAMED), more = all.slice(NAMED).reduce((t, [, c]) => t + c, 0);
  const has = `has ${!rest && all.length === 1 ? `${one ? "it" : "them"} ${all[0][0]}` : [...top.map(([k, c]) => `${n(c)} ${k}`), ...(more ? [`${n(more)} marked still open`] : [])].join(", ")}`;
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
    const done = overReader({ def, colorOver: Boolean(pile.color_over), today }), open = openReader({ def }), whole = pile.files.length > 0 && pile.files.every((f) => CLOSED.test(fold(f)));
    // one thing on two lines, or a log by the day: a later line may be the newer count. A place alone ("A2") is said by what is on it
    const again = things.some((x) => / \(\d+\)$/.test(x[def.keyProp] ?? "")) || (def.keyProp === "entry" && fields.some(([, f]) => f.type === "date"));
    const s = !again && !whole && shortOn(fields), calls = (x) => (/\p{L}{3}/u.test(x._title) ? x._title : words.map((p) => x[p]).find((v) => v && /\p{L}{3}/u.test(v)) ?? x._title);
    if (s && !ont.hides?.(kind, s.least) && !ont.hides?.(kind, s.count)) {
      const xs = things.filter((x) => x[s.least] > 0 && x[s.count] != null && x[s.count] >= 0 && x[s.count] < x[s.least] && !over(x)).sort((a, b) => a[s.count] / a[s.least] - b[s.count] / b[s.least]), top = xs.slice(0, NAMED);
      const stale = pile.day && pile.day <= before(today, 7), at = low(said(s.least)), what = `${n(xs.length)} ${low(xs.length === 1 ? def.name : def.plural)}`;
      if (xs.length) out.push({ id: `sheet:${kind}:${s.least}`, n: xs.length, icon: kindLook(kind)[0], lines: xs.map((x) => x._key), on: { thing: kind, title: def.plural }, title: `${what} under ${xs.length === 1 ? "its" : "their"} own "${at}"`,
        says: `${top.map((x) => `${calls(x)} (${n(x[s.count])}, ${at} ${n(x[s.least])})`).join(top.some((x) => calls(x).includes(",")) ? "; " : ", ")}${xs.length > NAMED ? ` and ${n(xs.length - NAMED)} more` : ""}. ${stale ? `Your sheet came in on ${dayOf(pile.day)}, so what came since isn't in it.` : "Your own sheet says so."}`,
        act: "Hear of each one the day it runs low", facts: [[`Under "${cap(said(s.least))}"`, `${n(xs.length)} of ${n(things.length)}`], ...(pile.files.length ? [["Read from", pile.files.at(-1)]] : [])] });
    }
    for (const [p, f] of fields) {
      if (f.type !== "date" || ont.hides?.(kind, p)) continue;
      const name = said(p), by = (x) => x[p], sorted = (xs) => xs.toSorted((a, b) => (a[p] < b[p] ? -1 : a[p] > b[p] ? 1 : 0)), many = (xs) => `${n(xs.length)} ${low(xs.length === 1 ? def.name : def.plural)}`;
      const put = (xs, g) => out.push({ id: `sheet:${kind}:${p}`, n: xs.length, icon: kindLook(kind)[0], lines: xs.map((x) => x._key), on: { thing: kind, title: def.plural }, facts: [[`Past "${cap(name)}"`, `${n(xs.length)} of ${n(things.length)}`], ["The oldest", dayOf(xs[0][p])], ...(pile.files.length ? [["Read from", pile.files.length > 1 ? `${pile.files.at(-1)} and ${n(pile.files.length - 1)} more` : pile.files[0]]] : [])], ...g });
      if (LAST.test(name)) {
        const xs = renewed ? [] : sorted(things.filter((x) => x[p] && x[p] < today && !over(x)));
        if (xs.length) put(xs, { title: `${many(xs)} past ${xs.length === 1 ? "its" : "their"} "${name}" day`, says: `${few(xs, by)}. Your own sheet says so.`, act: "Hear of each one before its day comes" });
      } else if (dueSaid(name) && !whole) {
        // one name on two lines: over where either says so, and still to come where the later one is
        const came = pile.day && pile.day < today ? pile.day : today, dated = things.filter((x) => x[p]), same = Map.groupBy(things, (x) => (def.keyProp === "entry" ? x._key : fold(String(x[def.keyProp] ?? x._key)).replace(/ \(\d+\)$/, ""))), last = [...same.values()].flatMap((xs) => (xs.some((x) => done(x)) ? [] : [xs.toSorted((a, b) => ((a[p] ?? "") < (b[p] ?? "") ? 1 : -1))[0]]));
        const xs = sorted(last.filter((x) => x[p] && x[p] < today)); if (!xs.length || oldLog(dated, dated.filter((x) => x[p] < today && !done(x)), p, today, came)) continue;
        const idle = xs.filter((x) => words.some((w) => x[w] && NOT_BEGUN.test(fold(x[w])))), act = "Hear of each one before its day comes";
        if (idle.length === xs.length) { put(xs, { title: `${many(xs)} past due and not started`, says: `${few(xs, by, who)}. Your own sheet says so.`, act }); continue; }
        const one = xs.length === 1, paint = xs.filter((x) => x.colored_in_the_sheet).length, idling = idle.filter((x) => !open(x)).length, stale = came <= before(today, 7);
        put(xs, { title: `${many(xs)} past the day under "${cap(name)}"`, says: `${few(xs, by, who)}. Your sheet${stale ? ` came in on ${dayOf(came)} and` : ""} ${stands(xs, open, (single) => unsaid(def, name, single))}${idling ? ` ${n(idling)} ${idling === 1 ? "is" : "are"} marked not started.` : ""}${paint ? ` ${one ? "It is" : `${n(paint)} ${paint === 1 ? "is" : "are"}`} colored in it.` : ""}`, act });
      }
    }
  }
  return out.sort((a, b) => b.n - a.n).map(({ n: _, ...g }) => g);
}
