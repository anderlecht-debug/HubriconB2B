/**
 * What the days on a shop's own sheets already say is wrong, for any trade (docs/build/ONTOLOGY.md, "Everything at once"). Two readings, each only what
 * the sheet itself says, so neither can be a guess:
 *
 *   out     a day its own heading calls the last one ("Cert good until", "Expires"), gone by, on a line nothing says is done with
 *   late    a day its heading calls due, gone by, on a line whose own words are "Not started"
 *
 *   sheetGaps({ inputs, ont, today })  -> [{ id, icon, title, says, act }], the kind with the most lines first
 *
 * Left out on purpose, since the sheet can't say which it is: two lines on one day for one truck or one crew (two stops are as likely as a mistake), a due
 * day gone by with any other word beside it, and a count under a figure nobody called a least. Pure.
 */
import { fold } from "./ontology.js";
import { kindLook } from "./icons.js";

const said = (p) => p.replace(/_/g, " ");
const LAST = /\b(?:good (?:until|till|thru|through|to)|valid (?:until|till|thru|through|to)|expires?|expiry|expiration|expired? (?:on|date))\b/;
const DUE = /^(?:due|due (?:date|by|on|day)|needed by|need by|promised?(?: (?:date|for|by))?|deadline)$/, NOT_BEGUN = /^(?:not (?:yet )?started|not begun)$/;
/** A word that a line is over with, in any of its boxes. */
const OVER = /\b(?:done|closed?|complete[d]?|finished|shipped|delivered|cancel(?:l?ed)?|retired|scrapped|sold|void(?:ed)?|replaced|renewed|returned|used up|gone|expired|inactive|old|archived?|n\/?a|lapsed|out of (?:service|use)|empty|disposed|left|quit|former|dead|lost)\b/;
/** A quote runs out as a matter of course. */
const PASSING = /\b(?:quotes?|quoted|estimates?|bids?|proposals?|offers?)\b/i;
const MONTH = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"], dayOf = (d) => `${MONTH[+d.slice(5, 7) - 1]} ${+d.slice(8, 10)}, ${d.slice(0, 4)}`;
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1), low = (s) => (s === s.toUpperCase() ? s : s.charAt(0).toLowerCase() + s.slice(1)), n = (x) => x.toLocaleString("en-US");
const NAMED = 3, few = (xs, day) => { const s = xs.slice(0, NAMED).map((x) => `${x._title} (${dayOf(day(x))})`), more = xs.length - s.length; return `${s.join(", ")}${more ? ` and ${n(more)} more` : ""}`; };

export function sheetGaps({ inputs, ont, today }) {
  if (!today || !ont) return [];
  const out = [];
  for (const [kind, def] of Object.entries(ont.kinds)) {
    if (!def.own || !inputs?.setup?.pile?.[kind] || ont.hides?.(kind) || PASSING.test(def.name)) continue;
    const things = ont.things(kind);
    // lines of a log, or one name on two lines: a later line may be the renewal, so none of them is said to have run out
    if (def.keyProp === "entry" || things.some((x) => / \(\d+\)$/.test(x[def.keyProp] ?? ""))) continue;
    const fields = Object.entries(def.fields), words = fields.filter(([, f]) => f.type === "text").map(([p]) => p);
    const over = (x) => x.crossed_out_in_the_sheet || words.some((p) => p !== def.keyProp && x[p] && OVER.test(fold(x[p]))) || fields.some(([p, f]) => f.type === "yes/no" && x[p] === true && OVER.test(said(p)));
    for (const [p, f] of fields) {
      if (f.type !== "date" || ont.hides?.(kind, p)) continue;
      const name = said(p), gone = things.filter((x) => x[p] && x[p] < today), by = (x) => x[p], sorted = (xs) => xs.toSorted((a, b) => (a[p] < b[p] ? -1 : a[p] > b[p] ? 1 : 0));
      const many = (xs) => `${n(xs.length)} ${low(xs.length === 1 ? def.name : def.plural)}`;
      if (LAST.test(name)) { const xs = sorted(gone.filter((x) => !over(x))); if (xs.length) out.push({ id: `sheet:${kind}:${p}`, n: xs.length, icon: kindLook(kind)[0], title: `${many(xs)} past ${xs.length === 1 ? "its" : "their"} "${name}" day`, says: `${few(xs, by)}. Your own sheet says so.`, act: "Hear of each one before its day comes" }); }
      else if (DUE.test(name)) { const xs = sorted(gone.filter((x) => words.some((w) => x[w] && NOT_BEGUN.test(fold(x[w]))))); if (xs.length) out.push({ id: `sheet:${kind}:${p}`, n: xs.length, icon: kindLook(kind)[0], title: `${many(xs)} past due and not started`, says: `${few(xs, by)}. Your own sheet says so.`, act: "Hear of each one while there is still time to start it" }); }
    }
  }
  return out.sort((a, b) => b.n - a.n).map(({ n: _, ...g }) => g);
}
