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
 *       [{ key, from: "unseen", name, title, why, act, asked, said, when, own, rows, total, noun }]
 *     key is what Keep sends back; the server works the list out again from the owner's own files (lib/owner_route.js)
 *
 * Each is one of lib/own.js's own lists, so what is built is what was shown. Pure: no clock, no storage, no network.
 */
import { INTENTS } from "./own_intents.js";
import { MAX_OWN, ownResult, ownSaid, readOwn } from "./own.js";
import { listFor, nounOf } from "./own_propose.js";

const theirs = (r) => String(r.who).split(" · ")[0];
const intent = (key, inputs) => listFor(INTENTS.find((x) => x.key === key), "", inputs).raw;
const UNSEEN = [
  { key: "dropped", raw: () => ({ name: "Dropped an item", asked: "Who still orders from us but stopped buying something they used to?", reading: "dropped", every: 1 }),
    title: "Still ordering, with one item missing", why: "Every order that came in looks normal. No report shows the line that isn't on it.",
    act: (r) => `Ask ${theirs(r)} about it on their next order.` },
  { key: "late", raw: () => ({ name: "Late on their usual", asked: "Who is late on their own usual order, or ordering less?", reading: "slipping", every: "day" }),
    title: "An order that should have come by now", why: "Your books hold the orders that came. An order that didn't has no page of its own.",
    act: (r) => `Call ${theirs(r)} before somebody else does.` },
  { key: "price", raw: (i) => intent("price", i),
    title: (raw) => (raw.recipe === "margin_fell" ? "Selling, and making you less than it did" : "Your cost went up and their price didn't"),
    why: "The cost is on a supplier's bill and the price is on an invoice. Nothing puts the two side by side.",
    act: (r) => `Look at the price of ${theirs(r)} before the next order.`, actOf: { customer: (r) => `Look at what ${theirs(r)} pays before their next order.` } },
  { key: "supplier", raw: (i) => intent("supplier", i),
    title: "Bought for more than a few months ago", why: "Each bill looks right on its own. The rise only shows against the ones from months back.",
    act: (r) => (String(r.who).includes(" · ") ? `Ask ${theirs(r)} about it before you buy it again.` : "Ask the supplier about it before you buy it again.") },
];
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
    const customer = shown.rows[0] && rows.some((r) => r.who === shown.rows[0].who);
    out.push({ key, from: "unseen", name: own.name, title: typeof u.title === "function" ? u.title(raw) : u.title, why: u.why,
      act: ((customer && u.actOf?.customer) || u.act)(shown.rows[0]), asked: own.asked, said: ownSaid(own), when: WHEN[own.every] ?? "every week", noun: nounOf(own), own, ...shown });
  }
  return out;
}
