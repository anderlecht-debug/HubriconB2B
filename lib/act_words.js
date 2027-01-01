/**
 * What an owner types into an action's form (lib/owner_business.js), read the way they write it: "$149.9", "1,250 ea",
 * "12 boxes", "next friday", "3/14", "net 30", "the 60 grit flap discs". Read before the map checks it
 * (lib/ontology.js checkAction), so what is kept is still held to every rule there, and what can't be read is said in
 * their words with what they typed left in the box.
 *
 *   readNumber(text)                 { v } or { say }: a price or a count, never guessed ("149,90" could be two numbers)
 *   readDay(text, today, { ahead })  { v } or { say }: a day as written; one with no year is the nearest the box can mean
 *   readArgs(ont, kind, name, args, { day, customer })   an action's boxes, read: { args } or { say, field }
 *   keptSaid(name, thing, args, ont) what was kept, said back with each number and day as it was read
 *
 * Pure: the day it is comes from the caller.
 */
import { bare } from "./ai_words.js";
import { ACTIONS } from "./ontology.js";
import { searchAll } from "./ontology_search.js";

const DAY = 86400000;
const at = (iso) => Date.parse(`${iso}T00:00:00Z`);
const iso = (ms) => new Date(ms).toISOString().slice(0, 10);
const plus = (day, k) => iso(at(day) + k * DAY);
const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
const SHORT = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const WEEK = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"];
export const daySaid = (d) => `${WEEK[new Date(at(d)).getUTCDay()].replace(/^./, (c) => c.toUpperCase()).slice(0, 3)}, ${SHORT[+d.slice(5, 7) - 1]} ${+d.slice(8, 10)}, ${d.slice(0, 4)}`;

/** A number with the words people write round it: a dollar sign, thousands, "each", "boxes", "k" for thousand. */
export function readNumber(text) {
  const s = String(text ?? "").trim(), no = (why) => ({ say: why });
  if (/^\$?\s*\d+,\d{1,2}(?!\d)/.test(s)) return no(`"${s}" could be two numbers. Write a point before the cents, like 149.90.`);
  if (/^\(|^\$?\s*-|^-/.test(s)) return no(`"${s}" is below zero. Write it as 0 or more.`);
  const m = /^(?:about |around |net |usd )?\$?\s*(\d{1,3}(?:,\d{3})+|\d+)?(\.\d+)?\s*(k)?(?=$|[\s/a-z])\s*(.*)$/i.exec(s);
  if (!m || (!m[1] && !m[2]) || /\d|%/.test(m[4])) return no(`I couldn't read "${s}" as a number. Write just the number, like 149.90.`);
  return { v: Number(`${(m[1] ?? "0").replace(/,/g, "")}${m[2] ?? ""}`) * (m[3] ? 1000 : 1) };
}

/**
 * A day as people write it. ahead: the box is for a day still to come (a due day), so "3/14" with no year is the next
 * one; else it is the nearest one. A weekday alone is the next to come where the box looks ahead and the last one
 * gone where it looks back; "next friday" is the Friday of next week, and what was read is always said back.
 */
export function readDay(text, today, { ahead = null } = {}) {
  const raw = String(text ?? "").trim(), s = raw.toLowerCase().replace(/[.,]/g, " ").replace(/(\d)(?:st|nd|rd|th)\b/g, "$1").replace(/^(?:on|by|from|due|starting) /, "").replace(/\s+/g, " ").trim();
  const no = { say: `I couldn't read "${raw}" as a day. Write it like 3/14, March 14 or next Friday.` };
  const real = (y, m, d) => { const v = `${String(y).padStart(4, "0")}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`; return y >= 1990 && y <= 2100 && m >= 1 && m <= 12 && d >= 1 && !Number.isNaN(at(v)) && iso(at(v)) === v ? { v } : no; };
  const dated = (m, d, y) => {
    if (y) return real(Number(y) < 100 ? 2000 + Number(y) : Number(y), m, d);
    const now = Number(today.slice(0, 4)), can = [now - 1, now, now + 1].map((x) => real(x, m, d).v).filter(Boolean);
    const fits = ahead === true ? can.filter((v) => v >= today) : ahead === false ? can.filter((v) => v <= today) : can;
    const v = fits.sort((a, b) => Math.abs(at(a) - at(today)) - Math.abs(at(b) - at(today)))[0];
    return v ? { v } : no;
  };
  let m;
  if ((m = /^(\d{4})[-/](\d{1,2})[-/](\d{1,2})$/.exec(s))) return real(+m[1], +m[2], +m[3]);
  if (!today) return no;
  if (/^(?:today|now)$/.test(s)) return { v: today };
  if (s === "tomorrow") return { v: plus(today, 1) };
  if (s === "yesterday") return { v: plus(today, -1) };
  if ((m = /^(?:in )?(\d{1,3}|a|one|two|three|four|six) (day|week|month)s?( ago| from now| out)?$/.exec(s))) {
    const k = { a: 1, one: 1, two: 2, three: 3, four: 4, six: 6 }[m[1]] ?? Number(m[1]), back = m[3] === " ago" ? -1 : 1;
    if (m[2] !== "month") return { v: plus(today, back * k * (m[2] === "week" ? 7 : 1)) };
    const d = new Date(at(today)), day = d.getUTCDate(); d.setUTCDate(1); d.setUTCMonth(d.getUTCMonth() + back * k);
    d.setUTCDate(Math.min(day, new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate()));
    return { v: iso(d.getTime()) };
  }
  if ((m = /^(?:(next|last|this) )?(week|month)$/.exec(s)) && m[1] === "next") return m[2] === "week" ? { v: plus(today, 7) } : real(+today.slice(0, 4) + (today.slice(5, 7) === "12" ? 1 : 0), (+today.slice(5, 7) % 12) + 1, 1);
  if ((m = /^(?:the )?end of (?:the |this )?month$/.exec(s))) return { v: iso(Date.UTC(+today.slice(0, 4), +today.slice(5, 7), 0)) };
  if ((m = /^(?:(next|last|this) )?([a-z]{3,9})$/.exec(s))) {
    const w = WEEK.findIndex((x) => x === m[2] || (m[2].length <= 5 && x.startsWith(m[2]))), here = new Date(at(today)).getUTCDay();
    if (w >= 0) {
      const to = (w - here + 7) % 7;
      if (m[1] === "last" || (!m[1] && ahead === false)) return { v: plus(today, -(((here - w + 7) % 7) || (m[1] ? 7 : 0))) };
      // weeks run Monday to Sunday: "next Friday" said on a Tuesday is not the one three days off
      if (m[1] === "next") return { v: plus(today, 7 - ((here + 6) % 7) + ((w + 6) % 7)) };
      return { v: plus(today, to || (m[1] ? 0 : 7)) };
    }
  }
  if ((m = /^(\d{1,2})[-/](\d{1,2})(?:[-/](\d{2}|\d{4}))?$/.exec(s))) return dated(+m[1], +m[2], m[3]);
  const month = (w) => { const i = MONTHS.indexOf(w.slice(0, 3)); return i >= 0 && ["january", "february", "march", "april", "may", "june", "july", "august", "september", "october", "november", "december", "sept"].some((x) => x.startsWith(w)) ? i + 1 : 0; };
  if ((m = /^([a-z]{3,9}) (\d{1,2})(?: (\d{4}|\d{2}))?$/.exec(s)) && month(m[1])) return dated(month(m[1]), +m[2], m[3]);
  if ((m = /^(\d{1,2}) ([a-z]{3,9})(?: (\d{4}|\d{2}))?$/.exec(s)) && month(m[2])) return dated(month(m[2]), +m[1], m[3]);
  return no;
}

/** Which way a day box looks: a due day is to come, a day something was given or done is past. The day a price holds from may be either. */
export const LOOKS = { due: true, until: true, day: true, date: false, decided: false, done: false };

/** An item named loosely: one of the customer's own where only one of those fits, else the one item that fits, else the nearest named. */
function itemNamed(ont, words, customer) {
  if (ont.itemByName(words)) return { v: words };
  const found = searchAll(ont, words, { only: "item", per: 200 }), hits = (found.kinds.find((k) => k.kind === "item")?.things ?? []).map((h) => ont.get("item", h.key)).filter(Boolean);
  const theirs = customer ? new Set(ont.linked(customer, "places").flatMap((o) => ont.linked(o, "has_line")).map((l) => ont.linked(l, "line_item")[0]?._key)) : new Set();
  const own = hits.filter((x) => theirs.has(x._key)), pick = own.length === 1 ? own[0] : hits.length === 1 ? hits[0] : null;
  const name = (x) => x.code ?? x.item;
  if (pick) return { v: name(pick) };
  const some = (own.length ? own : hits).slice(0, 4);
  return { say: some.length ? `"${words}" could be more than one of your items: ${some.map((x) => (x.code ? `${x.item} (${x.code})` : x.item)).join("; ")}. Pick one from the list, or write its code.` : `None of your items is called "${words}". Start typing part of its name and pick it from the list, or write its code.` };
}

export function readArgs(ont, kind, name, args, { day = null, thing = null } = {}) {
  const def = ACTIONS[name], out = { ...args };
  for (const [k, spec] of Object.entries(def.inputs)) {
    const v = out[k];
    if (v == null || String(v).trim() === "") {
      if (spec.required) return { field: k, say: `Fill in "${spec.means.replace(/^./, (c) => c.toUpperCase())}", then keep it.` };
      continue;
    }
    const r = spec.type === "number" ? readNumber(v) : spec.type === "date" ? readDay(v, day, { ahead: LOOKS[k] ?? null })
      : spec.thing === "item" ? itemNamed(ont, String(v).trim(), thing?._kind === "customer" ? thing : null) : { v };
    if (r.say) return { field: k, say: `${r.say}${spec.thing === "item" && !spec.required && def.inputs.what ? " If it isn't one of your items, clear this box and say it in your own words in the next one." : ""}` };
    out[k] = typeof r.v === "number" ? String(r.v) : r.v;
  }
  // a value set by hand is read as its property is: "net 30" for days, "$4" for dollars
  // (a kind of the business's own may hold a number below zero, so its own rule reads that: lib/ontology.js ownValue)
  const f = def.edits && Object.hasOwn(ont.propertiesOf(kind), out.property ?? "") ? ont.propertiesOf(kind)[out.property] : null;
  if ((f?.type === "number" && !ont.kinds[kind].own) || f?.type === "date") {
    const r = f.type === "number" ? readNumber(out.value) : readDay(out.value, day);
    if (r.say) return { field: "value", say: r.say };
    out.value = String(r.v);
  }
  return { args: out };
}

const money = (x) => `$${x.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 6 })}`;
const count = (x) => x.toLocaleString("en-US");
/** What was kept, with every number and day as it was read, so one read wrong is seen at once. */
export function keptSaid(name, thing, a, ont) {
  const who = thing._title, what = a.item ?? a.what ?? null;
  if (name === "set_agreed_price") {
    const item = ont.get("item", bare(a.code ?? a.item)), last = item ? ont.linked(thing, "pays").find((p) => p.current && ont.linked(p, "price_item")[0]?._key === item._key)?.unit_price_usd ?? null : null;
    const far = last > 0 && a.unit_price_usd > 0 && Math.abs(Math.log(a.unit_price_usd / last)) > Math.log(1.5);
    return `Kept: ${a.item} at ${money(a.unit_price_usd)} for ${who}, from ${daySaid(a.from)}.${last > 0 && last !== a.unit_price_usd ? ` They last paid ${money(last)}.` : ""}${far ? " That is a long way apart, so check the price." : ""}`;
  }
  if (name === "log_quote") return `Kept: a quote for ${who}, ${money(a.total_usd)}${what ? ` for ${what}` : ""}, given ${daySaid(a.date)}.`;
  if (name === "log_job") return `Kept: a job for ${who}${what ? `, ${a.qty != null ? `${count(a.qty)} ` : ""}${what}` : ""}, due ${daySaid(a.due)}${a.price_usd != null ? `, at ${money(a.price_usd)}` : ""}.`;
  if (name === "mark_quote") return `Kept: ${who} is ${a.status}, ${daySaid(a.decided)}.`;
  if (name === "finish_job") return `Kept: ${who} is done, ${daySaid(a.done)}.`;
  if (name === "heard_from") return `Kept: ${who} said ${a.said === bare(a.said) ? `"${a.said}"` : a.said}${a.until ? `. Look again ${daySaid(a.until)}` : ""}.`;
  if (name === "dispute_bill" || name === "fix_invoice") return `Kept: ${a.paper ? `${a.paper} ` : `a ${name === "dispute_bill" ? "bill" : "invoice"} `}${name === "dispute_bill" ? "from" : "to"} ${who} is wrong${a.until ? `. Look again ${daySaid(a.until)}` : ""}.`;
  if (name === "mark_fixed") return `Kept: put right ${daySaid(a.fixed)}.`;
  if (name === "set_price") return `Kept: ${who} is ${money(a.unit_price_usd)} from now on. Your quotes fill it in. Change it in your accounting too.`;
  if (name === "mark_order") return `Kept: ${who} ${a.did === "it came" ? "came" : a.did === "still coming" ? `is coming ${daySaid(a.day)}` : a.did === "canceled" ? "is canceled" : "is as your files have it"}.`;
  if (name === "add_material") return `Kept: each ${who} takes ${count(a.qty_per)} of ${a.item}${a.unit_cost_usd != null ? `, at ${money(a.unit_cost_usd)} each` : ""}.`;
  return null;
}
/** What a box may be called, where the map's own words for a property are not the owner's. */
export const PROPERTY = {
  kind: "What kind of business they are", terms_days: "Payment terms, in days", units: "How many were sold", supplier: "Who supplies it", product_line: "Product line", lead_days: "Days an order takes to arrive", box_of: "How many are in one box", bill_days: "Days its bill comes after the goods",
};
