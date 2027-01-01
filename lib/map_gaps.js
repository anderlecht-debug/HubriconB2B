/**
 * Gaps on the map: where the owner's own business is losing something, what to do about each, and the software that
 * keeps it from happening again (docs/build/GAPS.md).
 *
 * Hagen, 2026-12-22: their files go down the pipe into the map, the map "points towards gaps in their business and then
 * we solve it"; "more than insight, they want results"; and "if it doesn't build something that is even remotely useful
 * to them, then what are they paying for?" So a gap here is never only something to read:
 *   - it stands on one thing on the map and names the other things it touches, each with its page;
 *   - it says what to do today and what is at stake, worked out from the lines it cites;
 *   - it says when a list of theirs, already kept, watches it: worked out on these same files that list shows the very
 *     thing the gap is about (`proven`). No list is offered for a gap: Build it hands it to their own LLM (lib/owner_route.js).
 *
 * What waits and what looks wrong are read by lib/flow.js and lib/odd.js, as Your business reads them, so the two screens
 * never disagree: an order nobody marked in, or one from two years ago, is not called late here either.
 *
 *   gapsOf({ inputs, ont, asOf, kept, right, today, all })
 *     -> [{ id, kind, icon, on: { thing, key, title, href }, title, says, act, before, worth, stake, yearly, touches,
 *           pic: [[name, said, size], ...] | null, built: the list of theirs that watches it already | null, answer: { key, yes } | null }]
 *        the most pressing first (a year's business counts a quarter), at most EACH of a kind and one call for any one
 *        customer. `more` on the array is how many it left out, and `unpaid` the customers behind on paying past the
 *        first few: { more, worth }, or null. `rest` those past the first few themselves, at most REST_MOST, worked out when read. all: every one, handled or not, for Keep
 *        work: (g) => ..., given each gap with what only the server keeps, fills g.work (lib/gap_work.js)
 *   proven(shown, about, lines)        -> does a list's own rows hold the thing the gap is about?
 *   handleGap(inputs, key, today)      -> the owner's "I've handled this", kept in setup.handled, or all of them back. A
 *        gap handled stays away for REST days of the calendar, and comes back at once when something is in it that was
 *        not there, or what is in it changed: another late invoice, a job late against a new day, a further rise
 * Pure: no clock (today is given), no storage, no network. Server only.
 */
import { createHash } from "node:crypto";
import { dayShort } from "./day_said.js";
import { STEPS, flowOf, stuckSaid } from "./flow.js";
import { oddLeft, oddRows } from "./odd.js";
import { fold, ontologyOf } from "./ontology.js";
import { keptWrong } from "./wrongs.js";
import { nameSaid } from "./notes.js";
import { dated, heldTo, invoicesOf, leftOf, owedBy } from "./past_due.js";
import { itemSaid } from "./attack.js";
import { restsOnThem } from "./line_names.js";
import { isBought } from "./orders.js";
import { ownResult, readOwn, sameList } from "./own.js";
import { businessHref } from "./owner_business.js";
import { joinedRows } from "./resolve.js";
import { TooMuch, runTool } from "./tool.js";
import { habitIn, longestSaid } from "./rhythm.js";
import { recipe } from "./tool_recipes.js";
import { priceSaid } from "./unit_cost.js";
import { byTeam, teamOn } from "./team_said.js";

/** At most this many of one kind, and in all. A kind that names more than CROWD of the customers is how the business runs. */
export const EACH = 3, MOST = 12, CROWD = 0.5;
/** How many of the ones past those a screen carries with it, for whoever asks to see them all. */
export const REST_MOST = 100;
/** How long one handled stays away, and how many of the things in it are remembered. */
export const REST = 28;
const SEEN = 500, HANDLED_MOST = 300;
const CALL = new Set(["unpaid", "quiet", "dropped"]);

const DAY = 86400000;
const plus = (iso, n) => new Date(Date.parse(`${iso}T00:00:00Z`) + n * DAY).toISOString().slice(0, 10);
const daysTo = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / DAY);
/** A day as the owner reads it: with its year where that isn't the one they are in. */
const day = (iso, ont) => dayShort(iso, ont.day ?? ont.asOf);
const usd = (n) => `$${Math.round(n).toLocaleString("en-US")}`;
const each = priceSaid;
const many = (n, one, more = `${one}s`) => `${Math.round(n).toLocaleString("en-US")} ${Math.round(n) === 1 ? one : more}`;
const hash = (v) => createHash("sha256").update(JSON.stringify(v)).digest("hex").slice(0, 16);

/** Every thing a tool's table shows, each with its own figures, by property. */
export function setOf(tool, ont) {
  try { return runTool(tool, ont, {}).blocks.find((b) => b.block === "table")?.rows ?? []; } catch (err) { if (err instanceof TooMuch) return []; throw err; }
}

/** about: the names one row must carry, or several such; lines: where given, a row must also stand on one of them. */
export function proven(shown, about, lines = null) {
  const want = [about].flat().map(fold), on = lines && new Set(lines);
  return Boolean(shown?.total) && shown.rows.some((r) => want.some((w) => w && fold(r.who).includes(w)) && (!on || (r.lines ?? []).some((n) => on.has(n))));
}

const touch = (thing, title, key) => ({ thing, title, href: businessHref({ thing, key }) });
/** The first of the two bars of a silence: how often they usually order, or the longest they had gone where they keep no steady pace. */
const habitBar = (usual, longest, lately) => (usual != null ? ["Usually every", many(usual, "day"), usual] : [lately ? "The longest of late" : "The longest before", many(longest, "day"), longest]);
/** When a customer's next order is due: its last one and its own usual days between, never a day already gone, and never said of one with no steady pace. */
function nextOrder(c, asOf) {
  if (!c?.last_order || c.usual_gap_days == null) return null;
  const d = plus(c.last_order, c.usual_gap_days);
  return d > asOf ? d : null;
}
/** One waiting thing as it stands: given a new day, or changed in what it comes to, it is no longer the one that was handled. */
const stateOf = (id, t) => [id, t.from, t.by, t.worth, t.left].map((x) => x ?? "").join("|");
const stuckOf = (flow, step) => flow.find((s) => s.step === step)?.stuck ?? [];

/** The longest a customer has taken to pay, over the invoices it has paid. */
const slowest = (ont, key) => ont.linked(ont.get("customer", key), "places").reduce((m, o) => Math.max(m, o.days_to_pay ?? 0), 0);

/**
 * Has this supplier billed them for what is still to come on this line? Their bills carry no order number, so it is said
 * only where bills for that item, from the day it was ordered, come to more than their other orders for it account for, by
 * at least what this line still waits for. A bill that belongs to another order is never said to be for this one, and one
 * placed shortly before may be billed after it.
 */
function billedFor(ont, who, line) {
  const id = fold(line.code ?? line.item), mine = (x) => ont.same("supplier", x.supplier) === who && fold(x.code ?? x.item) === id, waits = line.to_come ?? line.qty;
  if (!(waits > 0)) return false;
  const billed = ont.things("supplier_bill").filter((b) => mine(b) && !b.credit && b.date >= line.ordered).reduce((t, b) => t + (b.qty ?? 0), 0);
  const others = ont.things("purchase_order").filter((l) => mine(l) && l._key !== line._key && l.ordered >= plus(line.ordered, -90)).reduce((t, l) => t + Math.max(0, (l.qty ?? 0) - (l.received ? 0 : l.to_come ?? l.qty ?? 0)), 0);
  return billed - others - ((line.qty ?? 0) - waits) >= waits;
}

/**
 * Who is behind on paying. lib/flow.js leaves out the weeks when many invoices were never marked paid, since an office that
 * stops marking looks the same as customers who stop paying. Your business says those apart; but an owner is never left
 * not knowing who owes them, so here each customer with a usual of its own is held to the longest it has ever taken, those
 * weeks too, and the words say the file may be what is behind. One that later invoices of theirs overtook stays out.
 */
function behind(ont, step, asOf) {
  if (!step) return [];
  const no = (d) => Math.round(Date.parse(d) / DAY), end = no(step.quiet ? asOf : step.marked), e = (o) => Math.min(end, no(heldTo(o, ont))), by = new Map(step.stuck.filter((s) => s.known && s.worth).map((s) => [s.who, s])), skip = new Set([...step.skipped, ...step.never.flatMap((s) => s.things)].map((t) => t.key));
  for (const [who, os] of Map.groupBy(invoicesOf(ont).filter((o) => o.account && o.total_usd > 0), (o) => ont.same("customer", o.account))) {
    const c = ont.get("customer", who), done = os.filter((o) => o.paid && o.days_to_pay != null), had = by.get(who), known = new Set(had?.things.map((t) => t.key));
    if (!c || done.length < OWN) continue;
    const longest = (xs) => { const ever = xs.reduce((m, o) => Math.max(m, o.days_to_pay), 0); return Math.max(ever * OVER, ever + 7); }, all = longest(done);
    // what they paid late since the one still waiting was sent is the same late spell, not what is usual for them (lib/flow.js beforeSpell)
    const limit = (o) => { const first = o.due ? done.filter((d) => d.paid <= o.date) : []; return first.length < OWN ? all : Math.min(all, longest(first)); };
    const more = os.filter((o) => o.open === true && !known.has(o._key) && !skip.has(o._key) && e(o) - no(o.date) > limit(o) && e(o) - no(o.date) <= 365 && (!o.due || no(o.due) < e(o)) && done.filter((d) => d.date > o.date).length < 4)
      .map((o) => ({ key: o._key, no: o.order ?? null, from: no(o.date), by: o.due ? no(o.due) : null, worth: leftOf(o), days: Math.max(0, no(heldTo(o, ont)) - no(o.date)) }));
    if (!more.length) continue;
    const things = [...(had?.things ?? []), ...more].sort((a, b) => b.days - a.days), usual = c.days_to_pay ?? [...done].map((o) => o.days_to_pay).sort((a, b) => a - b)[done.length >> 1];
    by.set(who, { ...(had ?? { who, name: c._title, known: true, self: true, usual }), things, count: things.length, days: things[0].days, worth: things.reduce((t, x) => t + (x.worth ?? 0), 0),
      unmarked: step.quiet ? `No payment is marked after ${day(step.marked, ont)}, so if they have paid, your file doesn't say so yet.` : "Many invoices from those weeks aren't marked paid, so if they have paid, your file doesn't say so." });
  }
  /**
   * And whoever else has an invoice past its due day, however few of theirs are paid: an owner is owed that money whether or not
   * anybody can say what is usual for them. Where the file says itself that one is open, it is; where a paid day is only blank, the signs
   * that nobody marked it (lib/flow.js) still keep it out. One no older than they have taken before is said to be their way, and weighs less.
   */
  const doubt = new Set([...skip, ...step.unmarked, ...step.old.map((t) => t.key)]);
  for (const c of ont.things("customer")) {
    if (by.has(c._key) || !(c.open_usd > 0)) continue;
    const { late } = owedBy(ont, c._key);
    if (!late.length || !dated(late) || !late.some((o) => o._told || (!doubt.has(o._key) && (!step.quiet || o.due < step.marked)))) continue;
    const done = ont.linked(c, "places").filter((o) => o.paid && o.days_to_pay != null).length;
    by.set(c._key, { who: c._key, name: c._title, due: true, days: daysTo(late[0].date, heldTo(late[0], ont)), usual: c.days_to_pay, way: done >= OWN && daysTo(late[0].date, heldTo(late[0], ont)) <= slowest(ont, c._key) + 7,
      things: late.map((o) => ({ key: o._key, no: o.order ?? null, from: no(o.date), by: no(o.due), worth: leftOf(o) })) });
  }
  return [...by.values()];
}
/** A customer has a usual of its own from this many paid invoices, and is behind this far past the longest it took (lib/flow.js T). */
const OWN = 5, OVER = 1.25;

/** What a customer called about something else has past its day, said with it: one call covers both. */
const alsoOwes = (ont, key) => { const { late } = owedBy(ont, key), owes = late.reduce((t, o) => t + leftOf(o), 0); return owes ? ` They also owe you ${usd(owes)} ${dated(late) ? "past due" : "past when they usually pay"}.` : ""; };

/** Work entered in Hubris that waits past its day or its usual: a job, a quote. Nothing is built for it: its own board is there already. */
const waits = (step, title, act, stake) => ({ icon: STEPS[step].kind, list: null,
  find: ({ flow }) => stuckOf(flow, step).map((s) => ({ on: { thing: s.known ? s.of : s.things[0].kind, key: s.known ? s.who : s.things[0].key, title: s.name }, title: title(s), pic: null, says: stuckSaid(step, s).join(" "),
    act, before: null, worth: s.worth, stake, seen: s.things.map((t) => stateOf(t.key, t)), touches: s.things.slice(0, 5).map((t) => touch(t.kind, `${STEPS[step].one.replace(/^./, (c) => c.toUpperCase())} ${t.no}`, t.key)) })) });

/** A line that looks wrong, said by what is wrong with it and whose it is. */
const WRONG = {
  price: { customer: (n) => `A price looks wrong for ${n}`, supplier: (n) => `A cost looks wrong from ${n}` },
  qty: { customer: (n) => `A quantity looks wrong for ${n}`, supplier: (n) => `A quantity looks wrong from ${n}` },
  unit: { customer: (n) => `A line for ${n} may be counted another way`, supplier: (n) => `A line from ${n} may be counted another way` },
  sum: { customer: (n) => `An invoice line for ${n} doesn't add up`, supplier: (n) => `A bill line from ${n} doesn't add up` },
  twice: { customer: (n) => `${n} may have been invoiced twice`, supplier: (n) => `${n} may have billed you twice` },
};
const wrong = (icon, is, list) => ({ icon, list, find: ({ odd, ont }) => odd.filter((x) => is(x.r) && !keptWrong(ont, x.r, x.row.worth)?.fixed).map(({ r, row }) => {
  const buy = r.of === "supplier", n = nameSaid(r.name), twice = r.what === "twice";
  return { on: { thing: r.of, key: r.who, title: n, href: row.href }, title: WRONG[r.what][r.of](n), says: twice ? row.says.replace(/ If it is one.*$/, "") : `${row.title.endsWith(`, ${r.name}`) ? row.title.slice(0, -r.name.length - 2) : row.title}, ${row.when}. ${row.says}`,
    act: twice ? (buy ? "Check it before you pay it" : "Check it before they pay it") : buy ? "Check it against their bill" : "Check it with whoever typed it in", before: null, worth: row.worth,
    stake: twice ? (buy ? "paid twice if it's one delivery" : "charged twice if it's one order") : row.worth == null ? "" : buy ? "off on one bill" : "off on one invoice", what: r.what, of: r.of, odd: r, lines: ont.get(r.thing, r.key)?._cite?.lines ?? [], seen: [row.key], touches: [], answer: { key: row.key, yes: row.yes } };
}) });

/**
 * Each kind of gap: where on the map it is read, and the list that keeps it closed. `find` gives what is there today,
 * `seen` is what is in it and how each stood, so a gap handled comes back when that grows or changes; `list` is the raw list, tried on the same files.
 */
const KINDS = {
  unpaid: { icon: "payment", list: () => ({ name: "Who owes you past due", asked: "Who stopped paying, and how much is out?", recipe: "late_invoices", inputs: { by: "customer", days: "Monday" }, every: 1 }),
    find: ({ ont, asOf, flow }) => behind(ont, flow.find((s) => s.step === "paid"), asOf).map((s) => {
      const c = ont.get("customer", s.who), next = nextOrder(c, asOf), own = (s.self || s.due) && s.usual, most = s.self ? 0 : slowest(ont, s.who);
      // held to everyone's usual only because it has paid too few to have its own: no gap while it is inside what it has taken before
      if (!s.self && !s.due && s.days <= most + 7) return null;
      // past their usual is why it is raised; what is chased, counted and said is everything of theirs past its day, as the Past due list has it
      const { late } = owedBy(ont, s.who);
      if (!late.length) return null;
      const to = heldTo(late[0], ont), oldest = daysTo(late[0].date, to), ends = `${day(to, ont)}, ${to === asOf ? "when your files end" : "the last day on your list of open invoices"}`;
      // past its due day and no longer unpaid than they always take is past due, and is not them falling behind
      const due = s.due || (Boolean(own) && dated(late) && oldest <= own), way = Boolean(s.way) || (due && Boolean(own) && oldest <= own);
      // how far past its due day, and how long it has waited: both to the last day the files say it was unpaid (lib/past_due.js heldTo)
      const over = dated(late) ? late.reduce((m, o) => Math.max(m, daysTo(o.due, heldTo(o, ont))), 0) : null, pastSaid = over == null ? null : late.length === 1 ? `1 invoice, ${many(over, "day")} past due.` : `${many(late.length, "invoice")} past due, the oldest by ${many(over, "day")}.`;
      return { on: { thing: "customer", key: s.who, title: s.name }, title: due ? `${s.name} is past due` : own ? `${s.name} is behind on paying you` : `${s.name} hasn't paid you`, pic: own ? [["Usually pays in", many(s.usual, "day"), s.usual], [`By ${day(to, ont)}`, many(oldest, "day"), oldest]] : null,
        says: due ? [pastSaid, own ? `They usually take ${many(own, "day")} to pay${way ? ", and none of these has waited longer than they have taken before" : ""}.` : "", own ? `By ${ends}, the oldest had waited ${many(oldest, "day")} and wasn't paid.` : to === asOf ? `Not paid as of your files, which end ${day(asOf, ont)}.` : `Not paid as of ${ends}.`, s.due ? "" : s.unmarked].filter(Boolean).join(" ") : `${pastSaid ?? `${many(late.length, "invoice")} past when they usually pay.`} ${own ? (c?.days_to_pay != null && s.usual < c.days_to_pay ? `Before these they usually took ${many(s.usual, "day")} to pay` : `They usually take ${many(s.usual, "day")} to pay`) : s.self || most ? "One has waited longer than they have ever taken" : dated(late) ? "No payment from them is in your files yet, so this goes by the due day" : "One has waited longer than your customers usually take"}; by ${day(to, ont)} the oldest had waited ${many(oldest, "day")}.${s.unmarked ? ` ${s.unmarked}` : ""}`,
        usual: own ? s.usual : null, way, due, act: "Call them before anything else ships", before: next ? `Next order due about ${day(next, ont)}` : null, worth: late.reduce((t, o) => t + leftOf(o), 0), stake: dated(late) ? "past due" : "unpaid past their usual",
        seen: s.things.map((t) => stateOf(t.no ?? t.key, t)), keys: late.map((o) => o._key), touches: late.slice(0, 5).map((o) => touch("order", o.order ? `Invoice ${o.order}` : "Invoice", o._key)) };
    }).filter(Boolean) },
  quiet: { icon: "customer", list: () => ({ name: "Hasn't ordered lately", asked: "Who has gone quiet and is still worth a call?", recipe: "gone_quiet", inputs: { days: 7 }, every: "day" }),
    find: ({ ont, asOf }) => setOf(recipe("gone_quiet", { days: 7 }).tool, ont).map((r) => {
      const c = ont.get("customer", r.key), [who, last, , past, year] = r.values;
      return { on: { thing: "customer", key: r.key, title: who }, title: `${who} has gone quiet`, pic: [habitBar(c.usual_gap_days, c.longest_gap_days, c._lately), [`By ${day(asOf, ont)}`, many(c.days_since_order, "day"), c.days_since_order]], says: `Last order ${day(last, ont)}. ${c.usual_gap_days != null ? `They order about every ${many(c.usual_gap_days, "day")}, so by ${day(asOf, ont)}, when your files end, they were ${many(past, "day")} past it.` : `They order at no steady pace: ${longestSaid(c._lately)} was ${many(c.longest_gap_days, "day")}, and by ${day(asOf, ont)}, when your files end, it had been ${many(c.days_since_order, "day")}.`}${alsoOwes(ont, r.key)}`,
        act: "Call and ask what changed", before: null, worth: year, stake: "bought in the last year", yearly: true, seen: [last], touches: ont.linked(c, "places").slice(-3).reverse().map((o) => touch("order", `Order ${o.order}`, o._key)) };
    }) },
  dropped: { icon: "item", list: () => ({ name: "Dropped an item", asked: "Who still orders from us but stopped buying something they used to?", reading: "dropped", every: 1 }),
    find: ({ ont, inputs, asOf, shown }) => {
      // read once for all of them: a big business has a hundred thousand lines
      const lines = joinedRows(inputs).rows, id = (l) => l.code ?? l.what, of = Map.groupBy(lines, (l) => l.who), at = new Map(lines.map((l) => [l.line, l])), said = itemSaid(lines);
      return (shown()?.rows ?? []).map((r) => {
        // which item it is comes from the very lines the row cites: two of a maker's products can share their first words
        const m = habitIn(r.says), held = m.usual ?? m.longest, c = held && ont.get("customer", fold(r.who)), one = (r.lines ?? []).map((n) => at.get(n)).find((l) => l && fold(l.who) === fold(r.who));
        if (!c || !one) return null;
        const all = of.get(one.who).filter((l) => id(l) === id(one) && l.when <= asOf), mine = all.filter(isBought), last = mine.reduce((d, l) => (l.when > d ? l.when : d), ""), since = daysTo(last, asOf);
        if (!(since > held)) return null;
        // what they really bought of it in the year up to that last time, less what came back: never a short burst stretched to a year
        const worth = all.reduce((t, l) => t + (daysTo(l.when, last) < 365 ? l.cents : 0), 0) / 100, item = said(one.what);
        return { on: { thing: "customer", key: c._key, title: r.who }, title: `${r.who} stopped buying ${item} from you`, pic: [habitBar(m.usual, m.longest), [`By ${day(asOf, ont)}`, many(since, "day"), since]],
          says: `None on your invoices since ${day(last, ont)}, and ${m.usual != null ? `they used to buy it about every ${many(m.usual, "day")}` : `the longest they had gone without it before was ${many(m.longest, "day")}`}. They still order other things from you.${alsoOwes(ont, c._key)}`,
          act: "Ask who they buy it from now", before: null, worth, stake: "of it in their last year of buying it", yearly: true, lines: r.lines, keys: [fold(one.code ?? one.what)], seen: [`${id(one)} ${last}`], touches: [touch("item", one.what, fold(one.code ?? one.what))] };
      }).filter(Boolean);
    } },
  cost_up: { icon: "price", list: () => ({ name: "Cost went up more than price", asked: "Which costs went up that our prices never caught up with?", recipe: "cost_up_price_not", inputs: {}, every: 1 }),
    find: ({ ont, inputs }) => [...Map.groupBy(setOf(recipe("cost_up_price_not", {}).tool, ont).filter((r) => r.values[1]), (r) => r.values[1])].map(([s, rows]) => {
      const worth = rows.reduce((t, r) => t + r.values[6], 0), [item, , then, now, price, up] = rows[0].values, moved = rows.some((r) => r.values[5] >= 0.005), said = itemSaid(joinedRows(inputs).rows);
      const buyers = new Set(rows.flatMap((r) => ont.linked(ont.get("item", r.key), "line_item").filter((l) => l.account).map((l) => fold(l.account)))), n = nameSaid(s);
      return { on: { thing: "supplier", key: ont.same("supplier", s), title: n }, names: rows.map((r) => r.title), title: moved ? `${n} went up more than your prices did` : `${n} went up, and your prices didn't`, pic: [["You paid", each(then), then], ["You pay now", each(now), now], ["You sell it at", each(price), price]],
        says: `${many(rows.length, "item")}. ${said(item).replace(/^./, (c) => c.toUpperCase())} cost you ${each(then)} and now cost ${each(now)}. You sell at ${each(price)}${up >= 0.005 ? `, up ${each(up)}` : ""}.`,
        act: rows.length === 1 ? "Set a new price on it" : `Set new prices on these ${rows.length}`, before: buyers.size ? `${many(buyers.size, "customer")} buy ${rows.length === 1 ? "it" : "them"}` : null, worth, stake: "a year, if prices stay put", yearly: true,
        keys: rows.map((r) => r.key), rows, seen: rows.map((r) => `${r.key} ${r.values[3]} ${r.values[4]}`), touches: rows.slice(0, 5).map((r) => touch("item", r.values[0], r.key)) };
    }) },
  not_arrived: { icon: "purchase_order", list: () => ({ name: "Ordered and never came", asked: "Which orders to suppliers never showed up?", recipe: "never_arrived", inputs: { days: 7 }, every: "day" }),
    find: ({ ont, flow, asOf }) => {
      const stuck = stuckOf(flow, "arrived"), po = stuck.length ? Map.groupBy(ont.things("purchase_order"), (l) => `${ont.same("supplier", l.supplier)}|${l.po ?? l._key}`) : null;
      return stuck.flatMap((s) => s.things.map((t) => {
        const all = po.get(`${s.who}|${t.no}`) ?? [ont.get("purchase_order", t.key)].filter(Boolean), open = all.filter((l) => l.open), part = open.length < all.length, n = nameSaid(s.name);
        if (!open.length) return null;
        const no = t.no ? `${t.no} from ${n}` : `An order from ${n}`, ordered = open[0].ordered, usual = s.usual, waited = Math.max(0, daysTo(ordered, asOf)), some = open.filter((l) => l.to_come < l.qty);
        const worth = open.reduce((x, l) => x + (l.to_come ?? l.qty ?? 0) * (ont.get("item", fold(l.code ?? l.item))?.last_cost_usd ?? 0), 0);
        const again = open.filter((l) => billedFor(ont, s.who, l)).length;
        return { on: { thing: "supplier", key: s.who, title: n }, names: [t.no ?? open[0].item], title: part ? `${open.length} of ${all.length} items on ${no} never came` : some.length === open.length ? `The rest of ${t.no ?? "an order"} from ${n} never came` : `${no} never came`, pic: s.self && usual ? [["Usually takes", many(usual, "day"), usual], ["This one", many(waited, "day"), waited]] : null,
          says: `Ordered ${day(ordered, ont)}, and still not in ${many(waited, "day")} later, on ${day(asOf, ont)}. ${some.length ? `${some.slice(0, 2).map((l) => `${l.to_come.toLocaleString("en-US")} of ${l.qty.toLocaleString("en-US")} ${l.item ?? l.code}`).join(" and ")} ${some.length > 2 ? "and more " : ""}${some.length === 1 && some[0].to_come === 1 ? "is" : "are"} not billed yet. ` : ""}${s.self && usual ? `They usually take ${many(usual, "day")}.` : usual ? `Your orders usually take ${many(usual, "day")}.` : ""}${again ? ` You've been billed for ${again === open.length ? (again === 1 ? "that item" : "all of it") : `${again} of those ${open.length} items`} on it since.` : ""}`.trim().replace("billed for that item on it since", "billed for that item since").replace("billed for all of it on it since", "billed for all of it since"),
          act: again ? "Ask if it's still coming, or cancel it" : "Ask when it's coming", before: null, worth: worth || null, stake: worth ? "still on order" : "", lines: open.flatMap((l) => l._cite?.lines ?? []), part: String(t.no ?? t.key), keys: open.map((l) => l._key), seen: open.map((l) => [l.code ?? l.item, l.ordered, l.qty, l.to_come].join("|")), touches: open.slice(0, 5).map((l) => touch("item", l.item, fold(l.code ?? l.item))) };
      })).filter(Boolean);
    } },
  billed_twice: wrong("supplier_bill", (r) => r.what === "twice" && r.of === "supplier", () => ({ name: "Billed twice", asked: "Did a supplier bill us twice for the same thing?", recipe: "billed_twice", inputs: {}, every: "day" })),
  invoiced_twice: wrong("order", (r) => r.what === "twice" && r.of === "customer", null),
  far_off: wrong("order", (r) => r.what !== "twice" && r.of === "customer", (g) => (g?.what === "price" ? { name: "Charged far from their usual price", asked: "Did a wrong price go out on an invoice?", recipe: "price_slips", inputs: {}, every: "day" } : null)),
  cost_off: wrong("supplier_bill", (r) => r.what !== "twice" && r.of === "supplier", null),
  job_late: waits("made", (s) => `${s.count === 1 ? "A job" : `${s.count} jobs`} for ${s.name} ${s.count === 1 ? "is" : "are"} late`, "Give them a new day, or mark it done", "of work past its day"),
  not_invoiced: waits("invoiced", (s) => `${s.count === 1 ? "A finished job" : `${s.count} finished jobs`} for ${s.name} ${s.count === 1 ? "isn't" : "aren't"} invoiced`, "Send the invoice", "done and not invoiced"),
  no_answer: waits("decided", (s) => `${s.name} hasn't answered ${s.count === 1 ? "a quote" : `${s.count} quotes`}`, "Call and ask if they want it", "quoted"),
  no_order: waits("ordered", (s) => `${s.name} said yes and hasn't ordered`, "Ask for the order", "won, with no order yet"),
};

/** money out today is set beside a quarter of what a year would lose, and money late by no more than is usual for that customer counts a quarter too: a judgement, and docs/build/GAPS.md says so */
const weight = (g) => (g.yearly || g.way ? (g.worth ?? 0) / 4 : g.worth ?? 0);
/** What a gap is known by on today's map: its kind, whose it is under the names joined now, and which one of theirs. */
const idOf = (ont, kind, of, who, part) => `${kind}.${hash([kind, of, ont.same(of, who), part ?? ""])}`;

/**
 * What the owner handled and still rests, on the calendar's own day; the server's day can be one ahead of theirs. One
 * with a day of its own (until, lib/today_press.js) rests until that day comes, and the rest for REST days.
 */
export const restingOf = (setup, today) => (Array.isArray(setup?.handled) ? setup.handled : []).filter((h) => h && typeof h.kind === "string" && typeof h.who === "string" && Array.isArray(h.seen) && daysTo(h.at, today) >= -1 && (h.until ? today < h.until : daysTo(h.at, today) < REST));
/** The id a handled entry's gap has on today's map. */
export const idOfHandled = (ont, h) => idOf(ont, h.kind, h.of, h.who, h.part);
/** Every gap on the files, resting or not, with what only the server needs: { list, find(id) }. */
export const everyGap = ({ inputs, ont }) => { const { list } = read({ inputs, ont, kept: inputs.own ?? [], right: inputs.setup?.right, all: true }); return { list, find: (id) => list.find((g) => g.id === id) ?? null }; };
/** The open gaps of these kinds alone, every one, read on the map as one person sees it: nothing hidden from them decides which there are, or their order. */
export const gapsFor = ({ inputs, ont, today, kinds }) => read({ inputs, ont, today, right: inputs.setup?.right, only: kinds }).list;
/** The setup with one gap put away. more: what was said, until when, and how it is taken back (lib/today_press.js). */
export function putAway(setup, ont, g, day, more = {}) {
  const now = { kind: g.kind, of: g.on.thing, who: g.on.key, part: g.part ?? g.answer?.key ?? null, seen: g.seen.slice(0, SEEN).map(hash), weight: Math.round(weight(g)), at: day, ...more };
  return { ...setup, handled: [...restingOf(setup, day).filter((h) => idOfHandled(ont, h) !== g.id), now].slice(-HANDLED_MOST) };
}

/** What a row rests on that nobody has said for sure (lib/line_names.js). How often somebody orders rests on every name that may be no order; an item they stopped buying on that item's own name;
 *  and money owed, one line that looks wrong or a late job on none, whatever else that customer buys. A row of a list says no kind, and has the notes of their own page. */
const ON_ORDERS = new Set([undefined, "quiet", "talk"]);
export const doubted = (ont, g) => { const on = g.on.thing !== "customer" ? [] : g.kind === "dropped" ? (g.keys?.[0] ? restsOnThem(ont, g.on.key, g.keys[0]) : []) : ON_ORDERS.has(g.kind) ? restsOnThem(ont, g.on.key) : []; return on.length ? { doubts: on } : {}; };

const ASKS = "gap|";
export const isGapKey = (key) => key.startsWith(ASKS);
export const HANDLED = (id) => ASKS + id;
export function handleGap(inputs, asked, today = null) {
  const id = String(asked).slice(ASKS.length), setup = inputs?.setup ?? {}, ont = ontologyOf(inputs), day = today ?? ont.asOf, resting = restingOf(setup, day);
  if (id === "again") return !resting.length ? { say: "There is nothing to show again." } : { setup: { ...setup, handled: [] }, log: { what: "gaps_again", detail: { gaps: resting.length } }, said: resting.length === 1 ? "It is back on Today." : `${resting.length} are back on Today.` };
  const g = read({ inputs, ont, kept: inputs.own ?? [], right: setup.right, today: day }).list.find((x) => x.id === id);
  if (!g || g.answer) return { say: "That one isn't on Today any more." };
  const now = { kind: g.kind, of: g.on.thing, who: g.on.key, part: g.part ?? g.answer?.key ?? null, seen: g.seen.slice(0, SEEN).map(hash), weight: Math.round(weight(g)), at: day };
  // what they decided goes in the log with what was at stake, so what a call or a new price came to can be read later
  return { setup: { ...setup, handled: [...resting.filter((h) => idOf(ont, h.kind, h.of, h.who, h.part) !== id), now].slice(-HANDLED_MOST) }, log: { what: "gap_handled", detail: { kind: g.kind, on: g.on.title, act: g.act, worth: Math.round(g.worth ?? 0) } }, said: `Put away. It comes back in ${REST / 7} weeks if nothing has changed, or sooner if something new happens.` };
}

function read({ inputs = null, ont = null, asOf = null, kept = [], right = [], today = null, all: whole = false, only = null, me = null } = {}) {
  if (!inputs?.rows?.length) return { list: [], more: 0, unpaid: null };
  ont ??= ontologyOf(inputs); asOf ??= ont.asOf;
  const had = Array.isArray(kept) ? kept : [], left = only ? [] : oddLeft(ont, {}, right), rows = only ? [] : oddRows(ont, {}, { href: businessHref, right }), odd = left.map((r, i) => ({ r, row: rows[i] })), flow = flowOf(ont), out = [];
  const customers = ont.things("customer").length, lists = new Map();
  // each list is worked out once, however many gaps lean on it
  const tried = (raw) => {
    const k = raw && (raw.recipe ?? raw.reading);
    if (raw && !lists.has(k)) { const { own } = readOwn(raw, { rows: inputs.rows }); lists.set(k, own ? { own, shown: ownResult(own, inputs, asOf, { max: 1000 }), same: had.find((o) => { try { return sameList(o, own) || fold(o.name) === fold(own.name); } catch { return false; } }) ?? null } : null); }
    return raw ? lists.get(k) : null;
  };
  const kept_ = whole ? [] : restingOf(inputs.setup, today ?? asOf), rest = only ? kept_ : kept_.filter((h) => !byTeam(h, me)), by = new Map(rest.map((h) => [idOf(ont, h.kind, h.of, h.who, h.part), { ...h, seen: new Set(h.seen) }]));
  // a customer just called is not brought back for a smaller reason to make the same call; money they owe is, unless that call's own words named it and it is no later than usual for them
  const called = new Map(rest.filter((h) => CALL.has(h.kind)).map((h) => [ont.same("customer", h.who), h]));
  const away = (g) => { const h = by.get(g.id), c = CALL.has(g.kind) && g.kind !== "unpaid" ? called.get(g.on.key) : null; return Boolean(h && g.seen.every((x) => h.seen.has(hash(x)))) || Boolean(c && c.kind !== g.kind && weight(g) <= (c.weight ?? 0)); };
  for (const [kind, k] of Object.entries(KINDS)) {
    if (only && !only.includes(kind)) continue;
    const found = k.find({ ont, inputs, asOf, odd, flow, shown: () => tried(k.list())?.shown }).filter((g) => g.worth == null || g.worth > 0)
      .map((g) => ({ kind, icon: k.icon, answer: null, pic: null, ...g, id: idOf(ont, kind, g.on.thing, g.on.key, g.part ?? g.answer?.key), ...doubted(ont, { ...g, kind }) }));
    // a kind that names more than half the customers is how this business runs, not a gap in it. Money owed is never that
    if (CALL.has(kind) && kind !== "unpaid" && found.length > Math.max(1, CROWD * customers)) continue;
    out.push(...found.filter((g) => !away(g)));
  }
  // an item whose price was set from one of their own lists is done here too: a rise with nothing left in it is not raised
  const priced = new Set(rest.filter((h) => h.kind === "cost_up" && h.of === "item").map((h) => ont.same("item", h.who)));
  if (priced.size) for (let i = out.length; i--;) if (out[i].kind === "cost_up" && out[i].keys.every((k) => priced.has(k))) out.splice(i, 1);
  out.sort((a, b) => weight(b) - weight(a) || (a.id < b.id ? -1 : 1));
  // behind on paying, gone quiet and buying less are one call to one customer: what they owe speaks first, else the heaviest
  // one who is late the way they always are, and has gone quiet or dropped an item, is called about that: its words say what they owe too
  // and once that row is handled the money it named is not brought back as a new one while it rests, unless it gets later than is usual for them
  const more = new Set([...out.filter((g) => CALL.has(g.kind) && g.kind !== "unpaid").map((g) => g.on.key), ...(only ? [] : [...called].filter(([, h]) => h.kind !== "unpaid").map(([key]) => key))]);
  for (let i = whole ? 0 : out.length; i--;) if (out[i].kind === "unpaid" && out[i].way && more.has(out[i].on.key)) out.splice(i, 1);
  const seen = new Set(), owes = new Set(out.filter((g) => g.kind === "unpaid").map((g) => g.on.key)), one = out.filter((g) => !CALL.has(g.kind) || (!(g.kind !== "unpaid" && owes.has(g.on.key)) && !seen.has(g.on.key) && seen.add(g.on.key))), n = new Map();
  if (only) return { list: one.map((g) => ({ ...g, on: { ...g.on, href: businessHref({ thing: g.on.thing, key: g.on.key }) } })), rest: [], more: 0, unpaid: null };
  // asked for by its id, a gap is found whoever else speaks for its customer first
  const every = whole ? out : one;
  // one late the way they always are takes a place of its kind only after those who are later than that, and no place from anything else
  const few = new Set([...one.filter((g) => !g.way), ...one.filter((g) => g.way)].filter((g) => { n.set(g.kind, (n.get(g.kind) ?? 0) + 1); return n.get(g.kind) <= EACH; })), always = (g) => g.kind === "unpaid" && !g.due;
  const heavy = one.filter((g) => few.has(g)), money = heavy.filter(always).length;
  // who is behind on what is usual for them always has a row, however much else there is; one only past a due day is weighed with the rest
  let places = MOST - money;
  // then the heaviest of each other kind, so many of one thing never hide the only one of another, then the rest by weight
  const kind = new Set(heavy.filter(always).map((g) => g.kind)), top = heavy.filter((g) => !g.way && !always(g) && !kind.has(g.kind) && kind.add(g.kind)), tops = new Set(top);
  const got = new Set([...heavy.filter(always), ...top, ...heavy.filter((g) => !g.way && !always(g) && !tops.has(g)), ...heavy.filter((g) => g.way)].filter((g) => always(g) || places-- > 0)), first = whole ? every : heavy.filter((g) => got.has(g)), drawn = ({ names, lines, ...g }) => {
    const t = tried(KINDS[g.kind].list?.(g)), ok = t && proven(t.shown, names ?? [g.on.title], lines);
    return { ...g, cited: lines, on: { ...g.on, href: g.on.href ?? businessHref({ thing: g.on.thing, key: g.on.key }) },
      built: ok && t.same ? t.same.name : null };
  };
  const list = first.map(drawn), on = new Set(first), others = whole ? [] : one.filter((g) => !on.has(g)).slice(0, REST_MOST).map(drawn);
  const behind = whole ? [] : one.filter((g) => g.kind === "unpaid" && !on.has(g));
  return { list, rest: others, more: one.length - list.length - behind.length, unpaid: behind.length ? { more: behind.length, worth: behind.reduce((t, g) => t + g.worth, 0) } : null };
}

/** What the screens get: none of what only the server needs to know a gap again. */
export function gapsOf(args) {
  const { list, rest = [], more, unpaid } = read(args), work = args?.work, ont = args?.ont ?? (args?.inputs?.rows?.length ? ontologyOf(args.inputs) : null), now = args?.today ?? args?.asOf ?? ont?.asOf, answers = ont ? restingOf(args.inputs.setup, now).filter((h) => byTeam(h, args.me)) : [], said = (x) => { const team = answers.length ? teamOn(x, { answers, id: (h) => idOfHandled(ont, h), same: (h) => ont.same("customer", h.who), today: now }) : null; return team ? { team } : {}; }, given = (xs) => xs.map((x) => { const { seen, part, what, of, keys, rows, odd, cited, usual: _u, ...g } = x; return { ...g, ...said(x), ...(work ? { work: work(x) } : {}) }; }), out = given(list);
  return Object.defineProperties(out, { rest: { get: () => given(rest) }, more: { value: more }, unpaid: { value: unpaid } });
}
