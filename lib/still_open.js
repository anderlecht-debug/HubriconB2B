/**
 * Who still has something on order, by the shop's own sheets (docs/build/ONTOLOGY.md, "Still on order"). The invoices say what was
 * billed, and an order board says what is being made: a customer with an open line on it has not gone quiet, and has not stopped
 * buying what that line is for, whatever their last invoice says.
 *
 *   stillOpen(ont)   -> { any, of(customer, item, last) }   of: the open line of theirs, { kind, key, title, one, day }, one being what a line of that sheet is called, or null.
 *        customer, item: as the map keys them; with no item, a line for anything. last: the day they last bought it, or last ordered
 *
 * Which sheets: the ones whose lines come to an end (lib/line_over.js runsOut) and name a customer. A list of the customers themselves
 * is none of them. Which lines: what nothing on the line says is over (overReader), that came in after `last`, since one from before it
 * is as likely the very order that was billed. With only the day it is due, that day is after `last` and no more than LONG days gone. No line counts once it is FORGOTTEN days past its due day, or in with none.
 * A line with no day counts where it names an item. A job entered in Hubris reads the same way. Read once for a map. Pure.
 */
import { fold } from "./trade_words.js";
import { dueSaid, overReader, runsOut } from "./line_over.js";

/** A line due longer ago than this, with no day it came in, may only never have been marked. */
export const LONG = 30;
/** And one that says the day it came in, once it is this long past its due day, or since it came in where no due day is said: a line nobody closed must not hide a customer who left. */
export const FORGOTTEN = 90;
const before = (day, n) => new Date(Date.parse(`${day}T00:00:00Z`) - n * 86400000).toISOString().slice(0, 10);

const read = new WeakMap();
export function stillOpen(ont) {
  if (read.has(ont)) return read.get(ont);
  const by = new Map(), put = (who, x) => { if (who) (by.get(who) ?? by.set(who, []).get(who)).push(x); };
  for (const [kind, def] of Object.entries(ont.kinds)) {
    if (!def.own) continue;
    const link = (to) => Object.values(ont.links).find((l) => l.own && l.from === kind && l.to === to), who = link("customer"), what = link("item");
    if (!who || !runsOut(def)) continue;
    const things = ont.things(kind);
    // keyed by who it is for, it is a list of customers: "Active" on one says nothing of an order
    if (!things.length || (def.keyProp !== "entry" && things.every((x) => ont.get("customer", x[def.keyProp])))) continue;
    const over = overReader({ def, colorOver: Boolean(ont.read?.setup?.pile?.[kind]?.color_over), today: ont.day });
    const days = Object.entries(def.fields).filter(([, f]) => f.type === "date").map(([p]) => p), due = days.filter((p) => dueSaid(p.replace(/_/g, " "))), came = days.filter((p) => !due.includes(p));
    const first = (x, ps) => ps.reduce((m, p) => (x[p] && (!m || x[p] < m) ? x[p] : m), "");
    for (const x of things) {
      if (over(x)) continue;
      const day = first(x, came), by_ = first(x, due); if (by_ ? by_ < before(ont.day, day ? FORGOTTEN : LONG) : day && day < before(ont.day, FORGOTTEN)) continue;
      put(who.a(x, ont), { kind, key: x._key, title: x._title, one: def.name, day: day || by_, item: (what && what.a(x, ont)) || null });
    }
  }
  for (const j of ont.things("job")) if (!j.done && j.status !== "done" && !(j.due && j.due < before(ont.day, FORGOTTEN))) put(ont.same("customer", j.account), { kind: "job", key: j._key, title: j.job, one: ont.kinds.job.name, day: j.due ?? "", item: j.item ? ont.itemByName(j.item) ?? fold(j.item) : null });
  const out = { any: by.size > 0, of: (customer, item = null, last = "") => (by.get(customer) ?? []).filter((x) => (item == null || x.item === item) && (x.day ? x.day > (last ?? "") : x.item != null)).sort((a, b) => (a.day < b.day ? 1 : -1))[0] ?? null };
  read.set(ont, out);
  return out;
}
