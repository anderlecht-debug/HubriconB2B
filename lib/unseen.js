/**
 * What the owner's books hold and don't say: the first screen once their data is in (lib/onboarding.js), each with what
 * to do about it now and the list Hubris builds from it.
 *
 * Hagen, 2026-12-22, on seeing his sales added up there: "all this is stuff that they already would have in their
 * QuickBooks anyway. So we're just regurgitating information that's not helping them", and "if a billion-dollar company
 * has obvious gaps ... they would have filled them already". So a line is here only when no list of papers can show it:
 *   - something that did not happen (an item missing from an order that came, an order that never came), or
 *   - two papers no report lays side by side (a supplier's bill and a customer's price), or
 *   - one paper against many months of its own past (a supplier's rise).
 * What is overdue, who pays late, what was sold and who buys the most are in every accounting program, so they are never here.
 *
 *   unseenOf({ inputs, asOf, kept })   -> the ones with somebody on them today, not yet kept, in the order above:
 *       [{ key, from: "unseen", name, title, fact, act, icon, pic, asked, said, when, own, rows, total, noun }]
 *   drawnRows(own, shown, inputs, asOf)   -> the first rows of one that is built, each with its title and picture
 *     key is what Keep sends back; the server works the list out again from the owner's own files (lib/owner_route.js)
 *
 * Each has a picture made of the same lines (lib/unseen_pic.js), and each is one of lib/own.js's own lists, so what is built
 * is what was shown. Pure: no clock, no storage, no network.
 */
import { INTENTS } from "./own_intents.js";
import { MAX_OWN, ownResult, ownSaid, readOwn } from "./own.js";
import { listFor, rowsSaid } from "./own_propose.js";
import { productSaid } from "./notes.js";
import { joinedRows } from "./resolve.js";
import { picOf } from "./unseen_pic.js";

const intent = (key, inputs) => listFor(INTENTS.find((x) => x.key === key), "", inputs).raw;
const parts = (r) => String(r.who).split(" · "), money = (r, re) => String(r.says).match(re)?.[1] ?? null;
/** title: what is going on, by name, in one line. fact: what it is worth. act: what to do about it now. icon: its mark (lib/icons.js). */
const UNSEEN = [
  { key: "dropped", icon: "customer", raw: () => ({ name: "Dropped an item", asked: "Who still orders from us but stopped buying something they used to?", reading: "dropped", every: 1 }),
    title: (r, pic) => `${r.who} still orders, but not ${pic?.item ?? "one item it used to"}`, fact: (r) => { const v = money(r, /(\$[\d,]+) of it in the last year/); return v ? `They bought ${v} of it in the last year.` : r.says; },
    act: () => "Ask about it on their next order." },
  { key: "late", icon: "clock", raw: () => ({ name: "Late on their usual", asked: "Who is late on their own usual order, or ordering less?", reading: "slipping", every: "day" }),
    title: (r) => (/no steady pace/.test(r.says) ? `${r.who} has gone quiet` : /Its last order came/.test(r.says) ? `${r.who} should have ordered by now` : `${r.who} is ordering less than it did`), fact: (r) => { const v = money(r, /about (\$[\d,]+) each time/); return v ? `Worth about ${v} an order.` : r.says; },
    act: () => "Call them today." },
  { key: "price", icon: "price", raw: (i) => intent("price", i),
    // the item is named and the money is that item's alone: the rest of what they buy may well have gone up
    title: (r, pic, raw) => (raw.recipe === "margin_fell" ? `${r.who} makes you less than it did` : `Your cost of ${pic?.item ?? "one item"} went up. ${r.who}'s price didn't`), fact: (r, _p, raw) => { const v = money(r, /they'd have paid you (\$[\d,]+) more in the last 90 days/); return raw.recipe !== "margin_fell" && v ? `If it had, they'd have paid you ${v} more in the last 90 days.` : r.says; },
    act: (_r, raw) => (raw.recipe === "margin_fell" ? "Look at its price before the next order." : "Look at what they pay before their next order.") },
  { key: "supplier", icon: "supplier", raw: (i) => intent("supplier", i),
    title: (r, pic) => `${parts(r)[0]} raised ${pic?.item ?? productSaid(parts(r)[1] ?? "an item you buy")}`, fact: (r) => money(r, /(You've paid \$[\d,]+ more for it since [^.]+\.)/) ?? r.says,
    act: () => "Ask about it before you buy it again." },
];
/** One row of a look, as a title that names who, what it is worth and its picture. */
const rowSaid = (u, r, raw, inputs, asOf) => { const pic = picOf(u.key, r, inputs, asOf); return { icon: u.icon, title: u.title(r, pic, raw), fact: u.fact(r, pic, raw), pic }; };
/** The first rows of a list built from one of these, each with its picture, for the screen that says it is built; null for any other list. */
export function drawnRows(o, shown, given, asOf, most = 3) {
  const u = UNSEEN.find((x) => `p:${x.key}` === o?.proposed), inputs = u && joinedRows(given);
  return u && shown?.rows?.length ? shown.rows.slice(0, most).map((r) => rowSaid(u, r, o, inputs, asOf)) : null;
}
const WHEN = { day: "every morning", 1: "every Monday", 5: "every Friday" };

export function unseenOf({ inputs = null, asOf = null, kept = [] } = {}) {
  const rows = inputs?.rows ?? [], had = Array.isArray(kept) ? kept : [];
  if (!rows.length || !asOf || had.length >= MAX_OWN) return [];
  const out = [];
  for (const u of UNSEEN) {
    const key = `p:${u.key}`, raw = u.raw(inputs), { own } = readOwn(raw, { rows });
    if (!own || had.some((o) => o?.proposed === key || String(o?.name).toLowerCase() === own.name.toLowerCase())) continue;
    const shown = ownResult(own, inputs, asOf);
    if (!shown.total) continue;
    const [r] = shown.rows;
    out.push({ key, from: "unseen", name: own.name, ...rowSaid(u, r, raw, joinedRows(inputs), asOf), act: u.act(r, raw),
      asked: own.asked, said: ownSaid(own), when: WHEN[own.every] ?? "every week", ...rowsSaid(own), own, ...shown });
  }
  return out;
}
