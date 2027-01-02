/**
 * Your own (docs/build/OWN.md, task 18): what an owner asks Hubris to keep an eye on, in their own words, built on
 * top of what every business gets. Hagen, 2026-12-12: "We allow them to create whatever they need atop of our
 * template, so it can be perfect for their business." The owner says it to their own Claude or ChatGPT with
 * Hubricon connected; their assistant turns the words into one of these, reads it back, and saves it through the
 * connector (lib/mcp/lists.js: try_list, keep_list, drop_list). It shows on the owner's Today on the days they chose
 * (lib/owner_page.js ownCard).
 *
 * Maths for money, words for words (SPEC section 3): the assistant only picks the pieces; every figure is worked out
 * here, the same way every time, from the owner's own invoices, stock count and supplier bills. Nothing here sends,
 * seals, charges or changes an account. Pure: no clock, no storage, no network.
 *
 *   MEASURES                    what can be watched: each one's subject (an account or an item), its unit, and how
 *                               the watch is said
 *   readOwn(raw, { rows, map }) a watch as an assistant sent it, checked and with its item and accounts matched to the
 *                               invoices: { own } or { say } (what to fix, in plain words)
 *   ownSaid(o, map)             the watch in one plain sentence: "Every Monday: accounts that buy Fryer oil and have had
 *                               none of it in over 14 days."
 *   ownResult(o, inputs, asOf)  what it shows today: { rows: [{ who, value, says, lines }], total, needs }; { max }
 *                               for more rows than Today shows
 *   dueOn(o, iso)               whether it shows on that day
 *   ownView(list, inputs, asOf) Today's card: the watches due that day, each with its result; the others named
 *   MAX_OWN, MAX_SHOWN          at most 60 lists a business; at most 10 rows each
 *   groupOf(o)                  the group the owner put a list in (lib/shelf.js), as readOwn keeps it, or null
 *
 * Since 2026-12-12 (docs/build/FDE.md, "The connector's building blocks") a list is one of three: one of the nine
 * MEASURES with a line (op and value), any query on the owner's data model (lib/model.js) with an optional line on one
 * of its number columns, or one of the shared readings (LIST_READINGS) with an optional line. The caps and checks
 * hold for all three; a kept query takes at most 6 conditions and 2 KB (the red team's caps for a kept list, FDE.md).
 *
 * Since 2026-12-21 a list may also be a tool on the owner's map (lib/tool.js): one of the recipe book's by its id, with
 * its few inputs ({ recipe, inputs }), or a tool composed for this owner ({ tool: a spec checkTool accepts }, at most
 * 4 KB). Its rows are the tool's table, so what Today shows and what the tool's own screen shows are one set.
 *
 *   toolOf(o, files)            the tool a list is, checked, or null when the list is not one; with the business's files,
 *                               fitted to how far they go back (lib/tool_recipes.js fit)
 *   sameList(a, b)              whether two lists show the same thing, whatever each is called
 *
 * Since 2026-12-22 a list of either kind may carry what its owner moved on it in Hubris (lib/knobs.js): `order`, { by, dir }
 * on a column it shows, and `only`, up to MAX_ONLY more conditions on a number, a word or a yes or no it reads. Both are laid on the
 * tool here and checked with it, so Today, its board, a rule and what a person may see all read the one tool.
 */
import { isStamp, timeSaid } from "./day_time.js";
import { productSales, stockOf } from "./stock.js";
import { findAll } from "./agent.js";
import { defense } from "./defense.js";
import { nameSaid } from "./notes.js";
import { SHARED, mapShape, ontologyOf } from "./ontology.js";
import { EACH, TooMuch, aboutSaid, codesOf, checkTool, condSaid, listOf, measureSaid, propSaid, runTool } from "./tool.js";
import { groupName } from "./tool_page.js";
import { RECIPES, recipe } from "./tool_recipes.js";
import { joinedList, joinedRows } from "./resolve.js";
import { TABLES, checkQuery, columnUnit, measureName, aggSaid, numberColumn, dayNo, partsOf, querySaid, remember, runQuery, MAX_ROWS } from "./model.js";
import { priceSaid } from "./unit_cost.js";
import { backIn, offSaid, papersOf } from "./orders.js";
import { longestSaid, rhythmsOf } from "./rhythm.js";
import { typedIn } from "./typed_in.js";
import { calledBy, marked, workedSaid, workings } from "./worked_out.js";

export const MAX_OWN = 60;
/** Past this many days with no order an account is gone, not late (MEASURES days_past_usual). */
export const GONE_AFTER_DAYS = 365;
export const MAX_SHOWN = 10;
const MONTH = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const shortDay = (iso) => `${MONTH[+iso.slice(5, 7) - 1]} ${+iso.slice(8, 10)}`;
/** The same with its year where that is not the year the files end in: June of last year is not this June. */
const dayIn = (iso, asOf) => `${shortDay(iso)}${iso.slice(0, 4) === asOf.slice(0, 4) ? "" : `, ${iso.slice(0, 4)}`}`;
const usd = (cents) => `$${Math.round(cents / 100).toLocaleString("en-US")}`;
const each = (cents) => priceSaid(Math.round(cents) / 100), one$ = (cents) => priceSaid(cents / 100);   // one$: what one costs, to its part of a cent
const median = (xs) => { const s = [...xs].sort((a, b) => a - b); return s.length ? (s.length % 2 ? s[(s.length - 1) / 2] : (s[s.length / 2 - 1] + s[s.length / 2]) / 2) : null; };
const plural = (n, one, many = `${one}s`) => `${n.toLocaleString("en-US")} ${n === 1 ? one : many}`;
export const WEEKDAYS = [null, "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
const isoWeekday = (iso) => ((new Date(`${iso}T12:00:00Z`).getUTCDay() + 6) % 7) + 1;

// ── the owner's orders, by account (lib/orders.js says what an order is) ──
const ordersBy = (rows, asOf) => papersOf(rows, asOf).orders;
/** What an account was credited or charged with nothing bought, by day: in the money it spent, and never an order. */
const creditsOf = (rows, asOf, who) => papersOf(rows, asOf).apart.get(who) ?? [];
/** An order's total, as a row says it: with what came back on it, where some did. */
const cameTo = (o) => { const off = offSaid(o.returned); return `${o.cents < 0 ? "-" : ""}${usd(Math.abs(o.cents))}${off ? ` ${off}` : ""}`; };
/** What an account spent in the last year: which of the quiet ones an owner calls first. One long gone comes to nothing. */
const yearOf = (os, asOf) => os.reduce((s, o) => (dayNo(asOf) - dayNo(o.when) < GONE_AFTER_DAYS ? s + o.cents : s), 0);
const spentSaid = (papers, asOf) => {
  const cents = yearOf(papers, asOf), back = backIn(papers.filter((o) => dayNo(asOf) - dayNo(o.when) < GONE_AFTER_DAYS)), off = offSaid(back.returned, back.credited);
  return cents > 0 ? ` ${usd(cents)} with you in the last year${off ? `, ${off}` : ""}.` : "";
};
/** What came off a row's dollars, to say after them: ", after $52 returned". */
const offOf = ({ returned = 0, credited = 0 }) => { const off = offSaid(Math.round((returned ?? 0) * 100), Math.round((credited ?? 0) * 100)); return off ? `, ${off}` : ""; };
const lastLines = (orders, n = 3) => orders.slice(-n).flatMap((o) => o.lines);

/**
 * What can be watched. Each: of (an account or an item), unit, needs (an item named, or a stock count), said(op, n,
 * o) the watch in words, and rows(inputs, asOf, o) each subject's value with one sentence and the lines it rests on.
 * op is "over" (the value above n) or "under" (below n).
 */
export const MEASURES = {
  days_since_order: {
    of: "account", unit: "days",
    said: (op, n) => (op === "over" ? `accounts with no order in over ${plural(n, "day")}` : n > 1 ? `accounts that ordered in the last ${plural(n, "day")}` : "accounts that ordered on the last day of your invoices"),
    rows: ({ rows }, asOf) => [...ordersBy(rows, asOf)].map(([who, os]) => {
      const last = os.at(-1), v = dayNo(asOf) - dayNo(last.when);
      const papers = [...os, ...creditsOf(rows, asOf, who)], worth = yearOf(papers, asOf);
      return { who, value: v, worth, says: `Last order ${v === 0 ? "today" : `${plural(v, "day")} ago`}, on ${dayIn(last.when, asOf)}, ${cameTo(last)}.${v > 0 ? spentSaid(papers, asOf) : ""}`, lines: last.lines };
    }),
  },
  // an account with no order in over a year is gone, not late on its usual: "Gone quiet" names it (LIST_READINGS lapsed).
  // The proving ground found a list built from "who hasn't ordered lately" led by accounts 466 days late (2026-12-19)
  days_past_usual: {
    of: "account", unit: "days", signed: true,
    said: (op, n) => (op === "over" ? `accounts more than ${plural(n, "day")} past their own usual gap between orders, and ordering in the last year` : `accounts within ${plural(n, "day")} of their usual gap between orders`),
    rows: ({ rows }, asOf) => { const orders = ordersBy(rows, asOf); return [...rhythmsOf(orders, asOf)].filter(([, r]) => r.mid != null && r.since <= GONE_AFTER_DAYS).map(([who, { usual, longest, lately, since, past: v }]) => {
      const os = orders.get(who);
      const papers = [...os, ...creditsOf(rows, asOf, who)], worth = yearOf(papers, asOf);
      return { who, value: v, worth, says: `${usual != null ? `Usually orders every ${plural(usual, "day")}.` : `Orders at no steady pace: ${longestSaid(lately)} was ${plural(longest, "day")}.`} Last order ${plural(since, "day")} ago${v > 0 ? `, ${plural(v, "day")} past that` : ""}.${v > 0 ? spentSaid(papers, asOf) : ""}`, lines: lastLines(os) };
    }); },
  },
  spend_change_pct: {
    of: "account", unit: "%",
    said: (op, n) => (n < 0 && op === "under" ? `accounts spending ${-n}% or more below their usual 4 weeks` : op === "over" ? `accounts spending more than ${n}% above their usual 4 weeks` : `accounts spending below ${n}% of their usual change`),
    rows: ({ rows }, asOf) => [...ordersBy(rows, asOf)].map(([who, os]) => {
      const end = dayNo(asOf);
      const lately = (o) => end - dayNo(o.when) < 28, usually = (o) => end - dayNo(o.when) >= 28 && end - dayNo(o.when) < 112, back = creditsOf(rows, asOf, who), sum = (...xs) => xs.flat().reduce((s, o) => s + o.cents, 0);
      const recent = os.filter(lately), before = os.filter(usually), came = backIn([...recent, ...back.filter(lately)]), off = offSaid(came.returned, came.credited);
      const base = sum(before, back.filter(usually)) / 3, now = sum(recent, back.filter(lately));
      if (before.length < 2 || base <= 0) return null;
      const v = Math.round(((now - base) / base) * 100);
      return { who, value: v, worth: Math.abs(base - now), says: `${now < 0 ? "-" : ""}${usd(Math.abs(now))} in the last 4 weeks${off ? `, ${off}` : ""}, against about ${usd(base)} in a usual 4 weeks before (${v > 0 ? "+" : ""}${v}%).`, lines: [...recent, ...before.slice(-2)].flatMap((o) => o.lines) };
    }).filter(Boolean),
  },
  days_to_pay: {
    of: "account", unit: "days", needs: "paid",
    said: (op, n) => (op === "over" ? `accounts that take over ${plural(n, "day")} to pay` : `accounts that pay inside ${plural(n, "day")}`),
    rows: ({ rows }, asOf) => [...ordersBy(rows, asOf)].map(([who, os]) => {
      const paid = os.filter((o) => o.paid && o.paid >= o.when && o.paid <= asOf).slice(-6);
      if (paid.length < 3) return null;
      const v = Math.round(median(paid.map((o) => dayNo(o.paid) - dayNo(o.when))));
      const terms = median(paid.filter((o) => o.due).map((o) => dayNo(o.due) - dayNo(o.when)));
      return { who, value: v, says: `Pays in about ${plural(v, "day")}${terms != null ? ` on ${Math.round(terms)}-day terms` : ""}, over its last ${paid.length} paid invoices.`, lines: paid.flatMap((o) => o.lines) };
    }).filter(Boolean),
  },
  last_order_usd: {
    of: "account", unit: "$",
    said: (op, n) => (op === "over" ? `accounts whose last order was over $${n.toLocaleString("en-US")}` : `accounts whose last order was under $${n.toLocaleString("en-US")}`),
    rows: ({ rows }, asOf) => [...ordersBy(rows, asOf)].map(([who, os]) => {
      const last = os.at(-1);
      return { who, value: Math.round(last.cents / 100), says: `Last order ${cameTo(last)}, on ${dayIn(last.when, asOf)}.`, lines: last.lines };
    }),
  },
  days_since_item: {
    of: "account", unit: "days", needs: "item",
    // "Fryer oil, 35 lb jug," closes its own comma, so the sentence reads on past it
    said: (op, n, o) => { const it = `${o.item.what}${o.item.what.includes(",") ? "," : ""}`; return op === "over" ? `accounts that buy ${it} with none of it in over ${plural(n, "day")}` : n > 1 ? `accounts that bought ${it} in the last ${plural(n, "day")}` : `accounts that bought ${it} on the last day of your invoices`; },
    rows: ({ rows }, asOf, o) => {
      const by = new Map(), codes = codesOf(o.item.code);
      for (const r of papersOf(rows, asOf).bought) {
        if (!codes.includes(r.code ?? r.what)) continue;
        const x = by.get(r.who) ?? { orders: new Set(), last: r.when, lines: [] };
        x.orders.add(r.invoice ?? r.when);
        if (r.when >= x.last) { x.last = r.when; x.lines.push(r.line); }
        by.set(r.who, x);
      }
      return [...by].filter(([, x]) => x.orders.size >= (o.op === "under" ? 1 : 3)).map(([who, x]) => {
        const v = dayNo(asOf) - dayNo(x.last);
        return { who, value: v, says: `Last bought it ${v === 0 ? "today" : `${plural(v, "day")} ago`}, on ${dayIn(x.last, asOf)}. ${plural(x.orders.size, "order")} of it in your invoices.`, lines: x.lines.slice(-3) };
      });
    },
  },
  // Who should be buying an item and never has (docs/build/PROVING.md, round three: "which ones aren't buying them from
  // me?"). A fact and an arithmetic: the account has no line of the item on any invoice, and this share of what it buys
  // again and again is what the item's own buyers buy and other accounts mostly do not. No trade or kind of account is
  // assumed or stored: the item's buyers say what their kind of business buys.
  item_fit_pct: {
    of: "account", unit: "%", needs: "item",
    said: (op, n, o) => { const it = `${o.item.what}${o.item.what.includes(",") ? "," : ""}`; return `accounts that have never bought ${it} and whose own buying is ${op === "over" ? "over" : "under"} ${n}% what its buyers buy`; },
    rows: ({ rows }, asOf, o) => {
      const codes = codesOf(o.item.code), end = dayNo(asOf), bought = new Map(), active = new Set(), nameOf = new Map(), last = new Map();
      for (const r of papersOf(rows, asOf).bought) {
        const c = r.code ?? r.what, k = codes.includes(c) ? o.item.code : c, m = bought.get(r.who) ?? new Map();
        m.set(k, (m.get(k) ?? new Set()).add(r.when));
        bought.set(r.who, m);
        nameOf.set(k, r.what ?? k);
        if (end - dayNo(r.when) < 365) active.add(r.who);
        last.set(`${r.who}|${k}`, r.line);
      }
      const again = (who, k) => (bought.get(who).get(k)?.size ?? 0) >= 2;
      const buyers = [...bought.keys()].filter((who) => again(who, o.item.code)), others = [...bought.keys()].filter((who) => !bought.get(who).has(o.item.code));
      if (buyers.length < 3 || !others.length) return [];
      // how many of a set buy each item again and again, counted in one pass over what they buy
      const counted = (set) => { const n = new Map(); for (const who of set) for (const [k, days] of bought.get(who)) if (days.size >= 2) n.set(k, (n.get(k) ?? 0) + 1); return n; };
      const ofBuyers = counted(buyers), ofOthers = counted(others);
      const share = (set, k) => ((set === buyers ? ofBuyers : ofOthers).get(k) ?? 0) / set.length;
      // what its buyers buy and others mostly do not: bought again and again by two or more of them, at twice the share of everyone else
      const theirs = new Set([...nameOf.keys()].filter((k) => k !== o.item.code && share(buyers, k) * buyers.length >= 2 && share(buyers, k) >= 2 * share(others, k)));
      if (!theirs.size) return [];
      const short = (k) => nameOf.get(k).replace(/,.*$/, "");
      return others.filter((who) => active.has(who)).map((who) => {
        const mine = [...bought.get(who).keys()].filter((k) => again(who, k));
        if (mine.length < 2) return null;
        const has = mine.filter((k) => theirs.has(k)), v = Math.round((has.length / mine.length) * 100);
        return { who, value: v, says: `No ${short(o.item.code).toLowerCase()} on any invoice. ${has.length} of the ${plural(mine.length, "item")} it buys again and again ${has.length === 1 ? "is one" : "are ones"} its buyers buy and other accounts mostly do not${has.length ? ` (${has.slice(0, 3).map(short).join("; ")}${has.length > 3 ? ", and more" : ""})` : ""}.`,
          lines: has.slice(0, 3).map((k) => last.get(`${who}|${k}`)).filter((l) => typeof l === "number") };
      }).filter(Boolean);
    },
  },
  item_pace_change_pct: {
    of: "item", unit: "%",
    said: (op, n) => (n < 0 && op === "under" ? `items selling ${-n}% or more slower than before` : op === "over" ? `items selling more than ${n}% faster than before` : `items whose pace changed by under ${n}%`),
    rows: ({ rows }, asOf) => productSales(rows, { asOf }).filter((p) => p.beforePerWeek > 0).map((p) => {
      const v = Math.round(((p.recentPerWeek - p.beforePerWeek) / p.beforePerWeek) * 100);
      const each = (n) => (p.unit === "units" ? `${Math.round(n).toLocaleString("en-US")} a week` : `${usd(n * 100)} a week`);
      return { who: p.what, value: v, says: `${each(p.recentPerWeek)} lately, against ${each(p.beforePerWeek)} before (${v > 0 ? "+" : ""}${v}%).`, lines: p.lines.slice(-3) };
    }),
  },
  days_of_stock: {
    of: "item", unit: "days", needs: "count",
    said: (op, n) => (op === "under" ? `items that run out within ${plural(n, "day")} at their pace` : `items with over ${plural(n, "day")} on hand at their pace`),
    rows: (inputs, asOf) => stockOf(inputs, { asOf }).products
      .filter((p) => p.coverDays != null).map((p) => {
        const v = Math.round(p.coverDays);
        return { who: p.what, value: v, says: `About ${plural(Math.round(p.onHand), "unit")} on hand: ${plural(v, "day")} at its pace${p.supplier ? `, from ${p.supplier}` : ""}.`, lines: p.lines.slice(-3) };
      }),
  },
};

/**
 * The shared readings a list can be (the connector's `readings` reads the same finds, in full): each one's rows from the
 * owner's own files, with its number columns a line can be drawn on. No dollar estimate is put on a row (2026-12-21).
 */
const findRows = (kind) => (inputs, asOf) => findAll(inputs, asOf).finds.filter((f) => f.kind === kind).map((f) => ({
  who: f.who, value: null, says: f.detail, file: f.evidence?.file, lines: (f.evidence?.lines ?? []).filter((l) => typeof l === "number") }));
// What a list needs that the files sent do not carry, said in place of an empty list (the proving ground, 2026-12-19:
// on an accounting system's sales report, with no due or paid dates, the late lists showed nothing and said nothing;
// a maker's bills are for materials, so "Prices behind cost" showed nothing in 78 of 78 weeks and said nothing)
const PAID_FIELDS = new Set(["paid", "open", "left_usd", "days_to_pay", "open_usd", "days_past_due", "past_due_usd"]), DUE_FIELDS = new Set(["due", "days_past_due", "past_due_usd"]);
const has = (inputs, f) => (inputs.rows ?? []).some((r) => r[f]);
const datesNeed = (inputs, fields) => (fields.some((f) => DUE_FIELDS.has(f)) && !has(inputs, "due") ? "an invoice export with due dates"
  : fields.some((f) => PAID_FIELDS.has(f)) && !has(inputs, "paid") ? "an invoice export with paid dates" : null);
/** The file a query's table is read from, where the owner has not sent it. */
const fileNeed = (table, inputs) => (table === "stock" && !inputs.sheet?.length ? "a stock count" : table === "bills" && !inputs.bills?.length ? "your supplier bills"
  : table === "purchase_orders" && !inputs.pos?.length ? "your purchase orders" : null);
const billsForWhatYouSell = (inputs) => {
  if (!inputs.bills?.length) return "your supplier bills";
  const sold = new Set((inputs.rows ?? []).map((r) => r.code ?? r.what));
  return inputs.bills.some((b) => b.code && sold.has(b.code)) ? null
    : "supplier bills for the items you sell";
};
/** The fields a query reads, wherever it names them. */
export const queryFields = (q, line) => [q.table === "payments" ? "paid" : null, ...(q.where ?? []).map((w) => w.field), ...(q.fields ?? []),
  ...(q.group_by ?? []).map((g) => String(g).split(":")[0]), ...(q.sort ?? []).map((x) => x.by), ...(q.measures ?? []).map((m) => m.field), line?.field].filter(Boolean);

export const LIST_READINGS = {
  slipping: { said: "accounts late on their own usual gap between orders, or ordering less than before", fields: [], rows: findRows("slipping") },
  dropped: { said: "accounts that still order and have stopped buying an item they bought again and again", fields: [], rows: findRows("item_stopped") },
  lapsed: { said: "accounts quiet far longer than they have ever been", fields: [], rows: findRows("lapsed") },
  stale_prices: { said: "accounts whose prices have not moved while your cost of the same item rose", fields: [], needs: billsForWhatYouSell, rows: findRows("stale_price") },
  slow_payers: { said: "accounts paying slower than their own usual", fields: [], needs: (i) => ((i.rows ?? []).some((r) => r.paid) ? null : "an invoice export with paid dates"), rows: findRows("slow_payer") },
  // every item a supplier raised, not only each supplier's largest (findAll keeps one find a supplier): the rule is
  // lib/defense.js's own, a unit cost up 3% or more in the last 90 days and held (lib/rules.js SUPPLIER_CREEP)
  supplier_rises: {
    said: "items a supplier raised 3% or more in the last 90 days, and kept there", fields: ["rise_pct", "more_a_year_usd"], needs: (i) => (i.bills?.length ? null : "your supplier bills"),
    rows: (inputs, asOf) => defense({ rows: inputs.rows ?? [], bills: inputs.bills, setup: inputs.setup ?? null, asOf, today: inputs.today, file: inputs.files?.invoices ?? "your invoices", billsFile: inputs.files?.bills ?? "your supplier bills" }).finds
      .filter((f) => f.kind === "price_creep").map((f) => {
        const pct = Math.round((f.nowCents / f.wasCents - 1) * 1000) / 10, more = Math.round(f.stakeCents / 100);   // the whole rise over a year at today's pace
        return { who: `${nameSaid(f.who)} · ${f.product}`, value: more, says: `${f.detail} ${one$(f.wasCents)} to ${one$(f.nowCents)} each.${more > 0 ? ` About ${usd(more * 100)} more a year at what you buy now, an estimate.` : ""}`,
          file: f.evidence?.file, lines: (f.evidence?.lines ?? []).filter((l) => typeof l === "number"), rise_pct: pct, more_a_year_usd: more };
      }).sort((a, b) => b.value - a.value || a.who.localeCompare(b.who)),
  },
  running_low: {
    said: "items running low before a new order would arrive", fields: ["days_left"], needs: (i) => (i.sheet?.length ? null : "a stock count"),
    rows: (inputs, asOf) => stockOf(inputs, { asOf }).low.map((l) => ({
      who: l.who, value: l.unknown ? null : Math.round(l.coverDays), says: l.unknown ? l.detail : `${l.detail} An estimate, at its recent pace.`, file: l.evidence.file, lines: l.evidence.lines.filter((x) => typeof x === "number"), days_left: l.unknown ? null : Math.round(l.coverDays) })),
  },
};

// ── a list that is a tool on the owner's map: a recipe with its inputs, or a spec composed for this owner ──
/** The most a composed tool may take in the owner's lists, which are stored as one row of at most 64 KB. */
export const MAX_TOOL_BYTES = 4096;
export function toolOf(kept, given = null) {
  // read by the names the owner's joins give now (lib/resolve.js), as ownResult reads every other list
  const files = given && joinedRows(given), o = files ? joinedList(kept, given, files) : kept;
  const map = mapShape(given?.setup);
  if (o?.recipe) return moved(recipe(o.recipe, o.inputs ?? {}, { files }), asShown(o), map).tool ?? null;
  return o?.tool ? marked(moved(checkTool(o.tool, map), o, map).tool, kept) ?? null : null;
}
/** The most conditions an owner lays on a list beside its own. */
export const MAX_ONLY = 3;
/**
 * A kept list as its columns are now. Past due goes by what is past due once their credits are off (lib/past_due.js), not by what the invoice
 * came to: an order or a "for more than" its owner set on an old column goes by the new one.
 */
const NOW_BY = { late_invoices: { total_usd: "past_due_usd", left_usd: "past_due_usd" } };
export function asShown(o) {
  const to = NOW_BY[o?.recipe], old = (p) => typeof p === "string" && Object.hasOwn(to, p);
  if (!to || !(old(o.order?.by) || (Array.isArray(o.only) && o.only.some((w) => old(w?.property))))) return o;
  return { ...o, ...(old(o.order?.by) ? { order: { ...o.order, by: to[o.order.by] } } : {}), ...(Array.isArray(o.only) ? { only: o.only.map((w) => (old(w?.property) ? { ...w, property: to[w.property] } : w)) } : {}) };
}
/** A checked tool ({ tool } or { say }) with the order and the conditions its owner moved on it: { tool, order, only } or { say }. */
function moved(c, { order = null, only = null }, map = SHARED) {
  if (c.say || (!order && !only)) return c;
  if (only && (!Array.isArray(only) || only.length > MAX_ONLY)) return { say: `A list takes at most ${MAX_ONLY} more conditions.` };
  if (only?.some((w) => w?.value && typeof w.value === "object")) return { say: "A condition's value is a number, a word, or yes or no." };
  const at = c.tool.blocks.find((b) => b.block === "table");
  if (order && (!at || !at.show.includes(order.by))) return { say: "order.by is one of the columns the list shows." };
  const tool = { ...c.tool, where: [...c.tool.where, ...(only ?? [])], blocks: c.tool.blocks.map((b) => (order && b === at ? { ...b, sort: [{ by: order.by, dir: order.dir === "asc" ? "asc" : "desc" }] } : b)) };
  const r = checkTool(tool, map);
  if (r.say) return r;
  return { tool: r.tool, ...(order ? { order: r.tool.blocks.find((b) => b.id === at.id).sort[0] } : {}), ...(only?.length ? { only: r.tool.where.slice(-only.length) } : {}) };
}
/** The business's map, made once for one reading of its files: a page works out many lists from the same ones. */
export const mapOf = (inputs, asOf) => remember(inputs, `map|${asOf}`, partsOf(inputs), () => ontologyOf(inputs, asOf));
const NAMED = { account: "customer", supplier: "supplier", item: "item" };
const NAMES = ["account", "supplier", "item", "order", "quote", "job", "po"];
/**
 * A grid's groups as a list's rows: each name down the side, with its last two periods and its total where the grid runs
 * across, or each of its measures where it does not. What is past the limit is counted, never a row of its own.
 */
function pivotRows(p, files, things) {
  // by day, week or month, the newest first: how this month stands is what the owner opened it for
  const known = p.groups.filter((g) => g.at != null && !g.rest), groups = known.length ? known : p.groups.filter((g) => !g.rest), named = p.by[0].bucket && p.by.length === 1 ? groups.reverse() : groups, unit = p.measures[0].unit;
  // a month in a sentence carries its whole year: "Nov 26" there reads as a day
  const said = (c) => (p.column.bucket === "month" ? groupName(c, p.column).replace(/ (\d\d)(?=,|$)/, " 20$1") : groupName(c, p.column));
  const across = (g) => {
    const cells = p.across.map((c, i) => ({ c, v: g.values[i] })), last = p.column.bucket ? cells.filter((x) => x.c.at != null && !x.c.rest).slice(-2).reverse() : cells.filter((x) => x.v != null && !x.c.rest).slice(0, 2);
    return [...last.map(({ c, v }) => `${said(c)}: ${unitSaid(v, unit)}`), `In all: ${unitSaid(g.total, unit)}`];
  };
  return { total: named.length + p.groups.reduce((n, g) => n + (g.rest ?? 0), 0), rows: named.map((g) => ({ who: p.by[0].bucket === "month" ? groupName(g, p.by[0]).replace(/ (\d\d)(?=,|$)/, " 20$1") : groupName(g, p.by[0]), ...(NAMED[p.by[0].property] ? { at: { kind: NAMED[p.by[0].property], name: g.at } } : {}), value: g.total ?? g.values[0] ?? null, lines: g.cite.lines, ...(files && g.cite.file ? { file: g.cite.file } : {}),
    says: `${(p.column ? across(g) : p.measures.map((m, i) => `${(m.op === "count" ? things : measureSaid(m)).replace(/^the /, "").replace(/^./, (c) => c.toUpperCase())}: ${unitSaid(g.values[i], m.unit)}${i === 0 ? offOf(g) : ""}`)).join("; ")}.` })) };
}
/** A tool's rows as a list's rows: who (the names it shows), one sentence of the rest, and the file's lines. */
function toolRows(o, tool, inputs, asOf, { max, ont = null, plain = false, files = false }) {
  // a board's or a calendar's cards go by their own names, as they do on it; one of a job's is the job, not its customer
  const { tool: listed, block: table } = listOf(tool), cards = listed !== tool;
  tool = listed;
  const twice = o.recipe === "billed_twice", few = max;
  if (twice) max = Math.max(max, MAX_ROWS);
  const r = runTool({ ...tool, blocks: tool.blocks.filter((b) => b.block === "calculation" || b === table).map((b) => (b === table ? { ...b, limit: max } : b)) }, ont ?? mapOf(inputs, asOf), { cites: true });
  if (!table) return { rows: [], total: r.count };
  if (table.block === "pivot") {
    // a grid by something their files never say has no name to list: the table under it has the things themselves
    const grid = r.blocks.find((b) => b.id === table.id), under = r.count > 0 && !grid.groups.some((g) => g.at != null) ? tool.blocks.filter((b) => b.block !== "pivot") : [];
    if (under.some((b) => b.block === "table")) return toolRows(o, { ...tool, blocks: under }, inputs, asOf, { max: few, ont, plain, files });
    return pivotRows(grid, files, r.thing.plural.toLowerCase());
  }
  const t = r.blocks.find((b) => b.id === table.id), row = o.recipe && !plain ? RECIPES[o.recipe].row : null;
  const typed = typedIn(tool, ont ?? mapOf(inputs, asOf)), sorted = table.sort[0]?.by, own = (ont ?? mapOf(inputs, asOf)).kinds[tool.of].own, named = own || cards;
  return onceEach({ total: t.total, rows: t.rows.map((x) => {
    const v = Object.fromEntries(t.columns.map((c, i) => [c.property, x.values[i]])), names = named ? [] : t.columns.filter((c) => NAMES.includes(c.property) && v[c.property]);
    // a thing of its own kind goes by its own name, whatever is kept on it; an order is known by its customer first; everything else in the order the tool shows it
    const who = names.sort((a, b) => (b.property === "account") - (a.property === "account")).map((c) => (c.property === "supplier" ? nameSaid(v.supplier) : v[c.property])).join(" · ") || x.title;
    // its own name is said once, and a day as people write it
    const rest = t.columns.filter((c) => !names.includes(c) && !(named && v[c.property] === x.title)).slice(0, 4);
    // the lines of a file are no proof of a figure that is a number typed in (lib/typed_in.js)
    const proof = !t.columns.some((c) => typed.has(c.property)) || rest.some((c) => c.type === "number" && !typed.has(c.property));
    // a total that would look odd beside its orders says what came back
    const odd = (c) => (/^(?:spend|sales|total)_usd$/.test(c.property) && (c.property === "total_usd" || "orders" in v || "first_order" in v || v[c.property] <= 0) ? offOf(x) : "");
    const said = (c) => { const y = v[c.property]; return c.type === "date" && /^\d{4}-\d{2}-\d{2}(?: |$)/.test(y ?? "") ? `${shortDay(y.slice(0, 10))}, ${y.slice(0, 4)}${isStamp(y) ? `, ${timeSaid(y)}` : ""}` : unitSaid(y, c.unit) + odd(c); };
    // on, asked for with files: the thing the row itself is, whoever it names first (lib/build_trace.js follows it)
    // at: whose page the row's name opens (lib/own_pages.js): the first thing it names, or the thing itself by its key
    const first = NAMED[names[0]?.property];
    return { who, at: first && first !== tool.of ? { kind: first, name: v[names[0].property] } : { kind: tool.of, key: x.key }, value: sorted != null ? v[sorted] ?? null : null, lines: proof ? x.cite?.lines ?? [] : [], ...(files ? { on: { kind: tool.of, key: x.key }, ...(proof && x.cite?.file ? { file: x.cite.file } : {}) } : {}),
      says: o.recipe === "running_low" && v.on_hand < 0 ? `None left by your count: ${unitSaid(-v.on_hand, "units")} more went out than it had.` : row ? row({ ...v, returned_usd: x.returned, credited_usd: x.credited }, asOf) : rest.length ? `${rest.map((c) => `${calledBy(r.worked, c.property, propSaid(c.property).replace(/ %$/, ""))}: ${said(c)}`).join("; ").replace(/^\uFDD0?./, (x) => x.toUpperCase())}.` : "" };
  }), ...(own ? { things: r.thing.plural.toLowerCase() } : {}) }, twice, few);
}
/** A bill in the books twice is one thing to look into: it is said once, with both its lines behind it. */
function onceEach(r, twice, most) {
  if (!twice) return r;
  const by = new Map();
  for (const x of r.rows) { const k = `${x.who}|${x.says}`, first = by.get(k); if (first) first.lines = [...first.lines, ...x.lines]; else by.set(k, { ...x }); }
  return { ...r, total: r.total - (r.rows.length - by.size), rows: [...by.values()].slice(0, most) };
}
/** What the owner reads on a list that looks through too much of their files (lib/owner_page.js needSaid). */
export const TOO_MUCH = "This one looks through too much of your files to work out each morning. Take it out, then ask for it again about one customer or one item.";
const DAY_NAMED = { "every day": "day", Monday: 1, Tuesday: 2, Wednesday: 3, Thursday: 4, Friday: 5, Saturday: 6, Sunday: 7 };

const WHAT = ["measure", "op", "value", "accounts", "query", "line", "reading", "recipe", "inputs", "tool", "order", "only"];
const inOrder = (x) => (Array.isArray(x) ? x.map(inOrder) : x && typeof x === "object" ? Object.fromEntries(Object.keys(x).sort().map((k) => [k, inOrder(x[k])])) : x);
const whatOf = (o) => JSON.stringify(inOrder({ ...Object.fromEntries(WHAT.map((k) => [k, o?.[k]])), item: o?.item?.code }));
export const sameList = (a, b) => whatOf(a) === whatOf(b);
/**
 * Whether a stored list is one this code can work out: a tool, a measure, a query on a known table, or a reading. map:
 * the shape of the business's map (lib/ontology.js mapShape), since a tool may be of a kind of thing of its own.
 */
export const isList = (o, map = SHARED) => Boolean(o && ((o.recipe ? toolOf(o) : o.tool && checkTool(o.tool, map).tool) || MEASURES[o.measure] || (o.query && TABLES[o.query.table]) || LIST_READINGS[o.reading]));

const unitSaid = (v, unit) => {
  if (v == null) return "none";
  if (typeof v === "boolean") return v ? "yes" : "no";
  if (typeof v !== "number") return String(v);
  const n = Math.abs(v) >= 100 ? Math.round(v).toLocaleString("en-US") : String(Math.round(v * 100) / 100);
  // money under a hundred dollars carries its cents, or none: "$38.10", never "$38.1"
  return unit === "$" ? `${v < 0 ? "-" : ""}$${Math.abs(v) >= 100 || Number.isInteger(v) ? n.replace("-", "") : Math.abs(v).toFixed(2)}` : unit === "%" ? `${n}%` : unit === "days" ? plural(Math.round(v), "day") : unit === "units" ? `${n} units` : n;
};
const KEY_COLS = ["account", "item", "supplier", "order", "po"];

/** A query's rows as a list's rows: who (its group, or the account, item or supplier it names), value, one sentence. */
function queryRows(q, line, inputs, asOf, most = MAX_ROWS) {
  // dollars shown beside orders say what came back, read with the row and shown only there
  const dollars = q.fields?.filter((f) => /^(?:spend|sales|total)_usd$/.test(f)) ?? [], also = dollars.length > 0 && "returned_usd" in TABLES[q.table].fields && !q.fields.includes("returned_usd");
  const beside = q.table === "orders" || [...(q.fields ?? []), ...q.where.map((w) => w.field)].some((f) => f === "orders" || f === "first_order");
  const r = runQuery({ ...q, ...(also ? { fields: [...q.fields, "returned_usd", "credited_usd"] } : {}), limit: most }, inputs, asOf);
  const odd = (row, c) => { const off = also && dollars.includes(c) && (beside || row[c] <= 0) ? offOf({ returned: row.returned_usd, credited: row.credited_usd }) : ""; return off; };
  const keys = q.group_by.length ? q.group_by : KEY_COLS.filter((k) => r.columns.includes(k)).slice(0, 1);
  // what the question was about comes first: a list of who is over 30 days late says how late each one is
  const about = new Set(q.where.filter((w) => [">", ">=", "<", "<="].includes(w.op)).map((w) => w.field));
  const rest = r.columns.filter((c) => !keys.includes(c) && !(also && /^(?:returned|credited)_usd$/.test(c))).sort((a, b) => about.has(b) - about.has(a));
  const lead = line?.field ?? (q.measures[0] ? measureName(q.measures[0]) : null);
  // each figure under the name its column has in a file, and a date as a person says it
  const called = new Map(queryColumns(q).map((c) => [c.property, c.label.replace(/ \(an estimate\)$/, "")]));
  const said = (v, c) => (typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v) ? `${shortDay(v)}, ${v.slice(0, 4)}` : unitSaid(v, columnUnit(q, c)));
  return r.rows.map((row) => ({
    who: keys.map((k) => unitSaid(row[k], columnUnit(q, k))).join(" · ") || "All of it",
    value: lead ? row[lead] : null,
    says: `${rest.slice(0, 4).map((c) => `${called.get(c) ?? c.replace(/[_:]/g, " ")}: ${said(row[c], c)}${odd(row, c)}`).join("; ")}.`,
    file: row.cites.file ?? row.cites.files?.[0]?.file, lines: row.cites.lines ?? row.cites.files?.[0]?.lines ?? [], more: row.cites.more ?? row.cites.files?.[0]?.more ?? 0,
    _row: row,
  }));
}

const capital = (s) => s.charAt(0).toUpperCase() + s.slice(1);
/** A figure's column in a file: its name, its unit from that name, and that it is an estimate where it is one. */
const figureColumn = (f, estimate = false) => ({ property: f, label: `${capital(propSaid(f))}${estimate ? " (an estimate)" : ""}`, type: "number", unit: /_usd$/.test(f) ? "$" : /_pct$/.test(f) ? "%" : /^days_|_days$/.test(f) ? "days" : null });
/** A query's columns in a file, in the order its answer has them. */
function queryColumns(q) {
  const { fields, estimates = [] } = TABLES[q.table], group = q.group_by ?? [], measures = q.measures ?? [];
  const column = (property, label, type, field) => ({ property, label: `${capital(label)}${estimates.includes(field) ? " (an estimate)" : ""}`, type, unit: columnUnit(q, property) });
  if (!group.length && !measures.length) return (q.fields ?? Object.keys(fields)).map((f) => column(f, propSaid(f), fields[f].type, f));
  return [...group.map((g) => { const [f, by] = String(g).split(":"); return column(g, `${propSaid(f)}${by ? ` (by ${by})` : ""}`, by === "month" ? "month" : fields[f].type, f); }),
    ...measures.map((m) => column(measureName(m), measureSaid({ op: m.op, property: m.field }).replace(/^the /, ""), m.op === "count" ? "number" : fields[m.field].type, m.field))];
}
const tidy = (s, max) => (typeof s === "string" ? s.replace(/\s+/g, " ").trim().slice(0, max) : "");
const fold = (s) => String(s ?? "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9]+/g, " ").trim();

/** Each item on the invoices once, its code and its first name folded: every list ready for the owner is checked against them. */
const itemsNamed = (rows) => remember(rows, "own items", [rows.length], () => {
  const items = new Map();
  for (const r of rows) { const code = r.code ?? r.what; if (code && !items.has(code)) items.set(code, { code, what: r.what ?? code }); }
  return [...items.values()].map((i) => ({ ...i, asCode: fold(i.code), asWhat: fold(i.what) }));
});
/** Several items said once: "alkyd enamel, white, 5 gal pail and 55 gal drum". */
export function togetherSaid(names) {
  const parts = names.map((n) => String(n).split(/,\s*/)); let k = 0;
  while (parts.every((p) => p.length > k + 1 && fold(p[k]) === fold(parts[0][k]))) k++;
  // two names that only end alike ("Epoxy primer", "Zinc-rich primer") are said by what they share, and how many there are
  const heads = parts.map((p) => p[0].trim().split(/\s+/)); let e = 0;
  while (!k && heads.length > 1 && heads.every((h) => h.length > e && fold(h.at(-1 - e)) === fold(heads[0].at(-1 - e)))) e++;
  if (e) return `${heads[0].slice(-e).join(" ").replace(/^./, (c) => c.toUpperCase())} (${names.length} items)`;
  const ends = parts.map((p) => p.slice(k).join(", ")), list = ends.length > 1 ? `${ends.slice(0, -1).join(", ")} and ${ends.at(-1)}` : ends[0];
  return [...parts[0].slice(0, k), list].join(", ");
}
/** The item a word names, from the invoices: one item, or the items it could be, or none. */
export function itemNamed(word, rows) {
  const want = fold(word);
  if (!want) return { say: "Name the item as the invoices write it, or its code." };
  const all = itemsNamed(rows), words = want.split(" ");
  const exact = all.filter((i) => i.asCode === want || i.asWhat === want);
  // one name that several items go by ("alkyd enamel", a pail and a drum of it): all of them, each by its code
  const many = exact.length ? [] : codesOf(word);
  if (many.length > 1) {
    const each = many.map((c) => all.find((i) => i.code === c)).filter(Boolean);
    if (each.length === many.length) return { item: { code: many.join(EACH), what: togetherSaid(each.map((i) => i.what)) } };
  }
  const hits = exact.length ? exact : all.filter((i) => words.every((w) => ` ${i.asWhat} `.includes(` ${w}`) || i.asCode === w));
  if (hits.length === 1) return { item: { code: hits[0].code, what: hits[0].what } };
  if (!hits.length) return { say: `No item on the invoices matches "${tidy(word, 60)}". Name it as the invoices write it, or its code.` };
  return { say: `"${tidy(word, 60)}" could be ${hits.slice(0, 6).map((i) => `${i.what} (${i.code})`).join(", ")}${hits.length > 6 ? `, and ${hits.length - 6} more` : ""}. Ask the owner which one.` };
}

/** The accounts named, each matched to one account on the invoices. */
export function accountsNamed(list, rows) {
  const names = [...new Set(rows.map((r) => r.who).filter(Boolean))];
  const out = [];
  for (const w of list) {
    const want = fold(w);
    const exact = names.filter((n) => fold(n) === want);
    const hits = exact.length ? exact : names.filter((n) => fold(n).includes(want));
    if (hits.length !== 1) return { say: hits.length ? `"${tidy(w, 60)}" could be ${hits.slice(0, 5).join(", ")}. Ask the owner which one.` : `No account on the invoices matches "${tidy(w, 60)}".` };
    out.push(hits[0]);
  }
  return { accounts: [...new Set(out)] };
}

/**
 * A watch as an assistant sent it: { name, asked, measure, op, value, item?, accounts?, every }. Checked, with its item
 * and accounts matched to the invoices; { say } names the one thing to fix.
 */
/** When a list shows: "day", or a weekday 1 (Monday) to 7; { say } when it is neither. */
function everyOf(raw) {
  // one the owner opens when they want it, and never on Today: 0
  if (raw.every === 0 || raw.every === "never") return { every: 0 };
  const named = WEEKDAYS.findIndex((d) => d && typeof raw.every === "string" && d.toLowerCase() === raw.every.trim().toLowerCase());
  const every = raw.every == null || raw.every === "day" ? "day" : named > 0 ? named : Number(raw.every);
  if (every !== "day" && !(Number.isInteger(every) && every >= 1 && every <= 7)) return { say: "every is \"day\" (each morning) or one weekday, e.g. \"monday\"." };
  return { every };
}

/** A line on one number column: { field, op: "over" | "under", value }, checked against the columns it may take. */
function lineOf(raw, columns) {
  if (raw == null) return { line: null };
  if (typeof raw !== "object" || !columns.includes(raw.field)) return { say: `line.field is one of ${columns.join(", ") || "(none: this list has no number column)"}.` };
  if (raw.op !== "over" && raw.op !== "under") return { say: "line.op is \"over\" or \"under\"." };
  const value = Number(raw.value);
  if (!Number.isFinite(value) || Math.abs(value) > 1e9) return { say: "line.value is the number the line is drawn at." };
  return { line: { field: raw.field, op: raw.op, value } };
}

/** The most a kept list's query may be: the red team's caps for a kept list (docs/build/FDE.md). */
export const LIST_QUERY = { maxWhere: 6, maxBytes: 2048 };

export const groupOf = (o) => tidy(o?.group, 40) || null;

export function readOwn(raw = {}, how = {}) {
  const r = readOne(raw, how), group = groupOf(raw);
  return r.own && group ? { own: { ...r.own, group } } : r;
}
function readOne(given, { rows = [], map = SHARED }) {
  const raw = asShown(given);
  const name = tidy(raw.name, 60), asked = tidy(raw.asked, 300);
  if (!name) return { say: "Give it a short name the owner will know it by, e.g. \"Fryer oil watch\"." };
  if (!asked) return { say: "Give the owner's own words for what they asked, as they said them." };
  const kinds = ["recipe", "tool", "measure", "query", "reading"].filter((k) => raw[k] != null);
  if (kinds.length > 1) return { say: `A list is one of these: a recipe with its inputs, a tool, a measure with its line (op and value), a query, or a reading. This one gives ${kinds.join(" and ")}: keep one.` };
  if (raw.recipe != null || raw.tool != null) {
    const inputs = raw.recipe != null ? { ...(raw.inputs && typeof raw.inputs === "object" && !Array.isArray(raw.inputs) ? raw.inputs : {}) } : null;
    // an item is kept by its code, as the invoices write it, so the list reads the same after a file spells it another way
    let item = null;
    if (inputs?.item != null) {
      const it = itemNamed(inputs.item, rows);
      if (it.say) return { say: it.say };
      item = it.item.what; inputs.item = it.item.code;
    }
    if (raw.tool != null && JSON.stringify(raw.tool).length > MAX_TOOL_BYTES) return { say: `A kept tool is at most ${MAX_TOOL_BYTES / 1024} KB. Use fewer blocks.` };
    const base = raw.recipe != null ? recipe(String(raw.recipe), inputs) : checkTool(raw.tool, map);
    const c = moved(base, { order: raw.order ?? null, only: raw.only?.length === 0 ? null : raw.only ?? null }, map);
    if (c.say) return { say: c.say };
    if (!listOf(c.tool).block) return { say: "A kept tool needs a table, a pivot, a board or a calendar: its rows are what Today shows." };
    const days = c.tool.blocks.find((b) => b.block === "check")?.days;
    const e = everyOf({ every: raw.every ?? DAY_NAMED[days] ?? "day" });
    if (e.say) return { say: e.say };
    return { own: { name, asked, ...(raw.recipe != null ? { recipe: String(raw.recipe), inputs, ...(item ? { item_named: item } : {}) } : { tool: base.tool }), ...(c.order ? { order: c.order } : {}), ...(c.only ? { only: c.only } : {}), every: e.every } };
  }
  if (raw.query != null) {
    const q = checkQuery(raw.query, { maxWhere: LIST_QUERY.maxWhere, kept: true });
    if (q.say) return { say: q.say };
    if (JSON.stringify(q.query).length > LIST_QUERY.maxBytes) return { say: `A kept list's query is at most ${LIST_QUERY.maxBytes / 1024} KB. Keep fewer conditions or shorter words.` };
    const def = TABLES[q.query.table];
    const columns = (q.query.group_by.length || q.query.measures.length ? [...q.query.group_by, ...q.query.measures.map(measureName)] : q.query.fields ?? Object.keys(def.fields))
      .filter((c) => numberColumn(q.query, c));
    const l = lineOf(raw.line, columns);
    if (l.say) return { say: l.say };
    const e = everyOf(raw);
    if (e.say) return { say: e.say };
    return { own: { name, asked, query: q.query, ...(l.line ? { line: l.line } : {}), every: e.every } };
  }
  if (raw.reading != null) {
    const rd = LIST_READINGS[raw.reading];
    if (!rd) return { say: `reading is one of ${Object.keys(LIST_READINGS).join(", ")}.` };
    const l = lineOf(raw.line, rd.fields);
    if (l.say) return { say: l.say };
    const e = everyOf(raw);
    if (e.say) return { say: e.say };
    return { own: { name, asked, reading: raw.reading, ...(l.line ? { line: l.line } : {}), every: e.every } };
  }
  const m = MEASURES[raw.measure];
  if (!m) return { say: `measure is one of ${Object.keys(MEASURES).join(", ")}. Or give a recipe, a tool, a query or a reading.` };
  if (raw.op !== "over" && raw.op !== "under") return { say: "op is \"over\" or \"under\"." };
  const value = Number(raw.value);
  if (!Number.isFinite(value) || Math.abs(value) > 1e7) return { say: "value is the number the watch compares against." };
  if (m.unit === "days" && (value < (m.signed ? -730 : 0) || value > 730 || !Number.isInteger(value))) return { say: `A number of days is a whole number from ${m.signed ? -730 : 0} to 730.` };
  const e = everyOf(raw);
  if (e.say) return { say: e.say };
  const every = e.every;
  const own = { name, asked, measure: raw.measure, op: raw.op, value, every };
  if (m.needs === "item") {
    if (!raw.item) return { say: `${raw.measure} watches one item: give item, as the invoices name it.` };
    const it = itemNamed(raw.item, rows);
    if (it.say) return { say: it.say };
    own.item = it.item;
  }
  const list = Array.isArray(raw.accounts) ? raw.accounts.map((a) => tidy(a, 120)).filter(Boolean).slice(0, 20) : [];
  if (list.length) {
    if (m.of !== "account") return { say: `${raw.measure} watches items, so it takes no accounts.` };
    const a = accountsNamed(list, rows);
    if (a.say) return { say: a.say };
    own.accounts = a.accounts;
  }
  return { own };
}

export const whenSaid = (every) => (every === 0 ? "Only when you open it" : every == null || every === "day" ? "Every morning" : `Every ${WEEKDAYS[every]}`);
/** The watch in one plain sentence. */
const lineSaid = (l, unit) => (l ? `, ${l.field.replace(/[_:]/g, " ")} ${l.op} ${unitSaid(l.value, unit)}` : "");
/** A query's line: said right after the one figure it is drawn on, else with that figure named again. */
function queryLine(q, l) {
  if (!l) return "";
  const m = q.measures.find((x) => measureName(x) === l.field), over = `${l.op} ${unitSaid(l.value, columnUnit(q, l.field))}`;
  return m && q.measures.length === 1 && !q.sort.length ? ` ${over}` : `, ${m ? aggSaid(m, propSaid) : propSaid(l.field)} ${over}`;
}
/** Which comes first, as a recipe's own words say it, and what an owner moved on the list, said after them. */
const FIRST = /,? (?:and )?(?:the (?:most|ones|longest|customers|biggest)|what costs)[^,.]* first/g;
const orderSaid = ({ by, dir }) => (["account", "supplier", "item", "kind", "status"].includes(by) ? `${by === "account" ? "customer" : by}, ${dir === "asc" ? "A to Z" : "Z to A"}`
  : `${propSaid(by).replace(/ %$/, "").trim()}, the ${/^(?:date|from|to|due|ordered|first_order|last_order|paid|counted)$/.test(by) ? (dir === "asc" ? "oldest" : "newest") : dir === "asc" ? "least" : "most"} first`);
export function ownSaid(o, map = SHARED) {
  const { order, only: held } = o, base = order ? (s) => s.replace(FIRST, "") : (s) => s;
  const more = `${held?.length ? `. Only where ${held.map((w) => condSaid(w)).join(" and ")}` : ""}${order ? `${held?.length ? ". In order" : ", in order"} of ${orderSaid(order)}` : ""}`;
  if (o.recipe) return `${whenSaid(o.every)}: ${base(RECIPES[o.recipe].said(o.inputs ?? {}, o.item_named ?? o.inputs?.item))}${more}.`;
  if (o.tool) return `${whenSaid(o.every)}: ${base(aboutSaid(marked(listOf(o.tool).tool, o), map))}${more}.`;
  if (o.query) return `${whenSaid(o.every)}: ${querySaid(o.query, propSaid)}${queryLine(o.query, o.line)}.`;
  if (o.reading) return `${whenSaid(o.every)}: ${LIST_READINGS[o.reading].said}${lineSaid(o.line, o.line?.field === "days_left" ? "days" : "$")}.`;
  const m = MEASURES[o.measure];
  const what = m.said(o.op, o.value, o);
  const only = o.accounts?.length ? ` Only ${o.accounts.length <= 3 ? o.accounts.join(", ").replace(/, ([^,]*)$/, " and $1") : `these ${o.accounts.length} accounts`}.` : "";
  return `${whenSaid(o.every)}: ${what}.${only}`;
}

export const dueOn = (o, iso) => o.every == null || o.every === "day" || isoWeekday(iso) === o.every;

/**
 * What a watch shows today, from the owner's own files: the rows past its line, the most money first where a row says
 * what it is worth, else the furthest first. `max` is how many
 * rows come back (Today shows MAX_SHOWN), `files` names the file each row's lines are in (the connector cites it);
 * `total` counts them all either way. For a person who may not see everything
 * (lib/access_lists.js): ont is their map, tool the list's tool as they see it, plain when a recipe's own sentence
 * would say a column that was taken out, asked the query as it was kept, since what it needs is read from what was asked.
 * whole: for a file (lib/get_out.js), every row there is, each with its figures apart (cells) under the columns given.
 * worked: how the figures its rows show are worked out, where the owner's own AI made them up (lib/worked_out.js).
 */
export function ownResult(kept, given, asOf, { max = MAX_SHOWN, files = false, ont = null, tool: cut = null, plain = false, asked = null, whole = false } = {}) {
  // Today, Build and what is ready each show the same list: it is worked out once for one reading of the files. A list
  // as one person may see it (their map, their tool) is never kept, so it can't be shown to another
  const all = ont || cut || plain || asked || whole ? resultMade(kept, given, asOf, { max, files, ont, cut, plain, asked, whole })
    : remember(given, `list|${asOf}|${mostOf(kept, max)}|${whatOf(kept)}`, partsOf(given), () => resultMade(kept, given, asOf, { max: mostOf(kept, max), files: true }));
  // a copy: whoever is handed the rows may mark them. The file and the thing a row is come only when they are asked for
  const worked = all.needs ? "" : workedOf(kept, given, asOf, { ont, tool: cut });
  return { ...all, ...(worked ? { worked } : {}), rows: all.rows.slice(0, max).map(({ on, file, ...r }) => ({ ...r, ...(files && on ? { on: { ...on } } : {}), ...(files && file ? { file } : {}), ...(r.at && typeof r.at === "object" ? { at: { ...r.at } } : {}), ...(Array.isArray(r.lines) ? { lines: [...r.lines] } : {}) })) };
}
/** Said once for a list, of the figures its rows show; the rest of a tool says its own (lib/tool.js runTool). */
export function workedOf(kept, given, asOf, { ont = null, tool: cut = null } = {}) {
  const tool = kept?.tool ? cut ?? toolOf(kept, given) : null;
  if (!tool || !asOf) return "";
  return workedSaid(workings(rowsAlone(tool), ont ?? mapOf(given, asOf)));
}
/** A tool with nothing but the rows a list of it shows, and what they are worked out from: a grid's, and the table's that can stand in for it. */
export function rowsAlone(tool) {
  const l = listOf(tool);
  return { ...l.tool, filters: [], blocks: l.tool.blocks.filter((b) => b.block === "calculation" || b === l.block || (l.block?.block === "pivot" && b.block === "table")) };
}
/** How many rows a tool is asked for: as many as any screen shows, so one answer serves them all. A grid groups by its limit, and a list that is no tool gives every row it has. */
const mostOf = (o, max) => (o?.recipe || o?.tool ? (pivots(o) ? max : Math.max(max, MAX_ROWS)) : "all");
const pivots = (o) => (o.recipe ? toolOf(o) : o.tool)?.blocks?.find?.((b) => ["table", "pivot"].includes(b?.block))?.block !== "table";
/** A count and what goes out are in, and no order says how long a supplier takes: nothing can be called low yet, which is not the same as nothing being low. */
const noLeads = (o, ont, inputs) => (o.recipe === "running_low" && !inputs.pos?.length && ont.things("stock").some((x) => x.a_week > 0) && ont.things("stock").every((x) => x.days_left == null) ? "your purchase orders, with the day each arrived" : null);
function resultMade(kept, given, asOf, { max, files = false, ont = null, cut = null, plain = false, asked = null, whole = false }) {
  // a name the owner said is the same business counts as one here, as it does on the map (setup.aliases)
  const inputs = joinedRows(given), o = joinedList(kept, given, inputs);
  if (o?.recipe || o?.tool) {
    const tool = cut ?? toolOf(o, inputs);
    if (!tool || !inputs || !asOf) return { rows: [], total: 0, needs: null };
    const needs = o.recipe ? RECIPES[o.recipe].needs?.(inputs, o.inputs) ?? noLeads(o, ont ?? mapOf(given, asOf), inputs) : null;
    if (needs) return { rows: [], total: 0, needs };
    // a list that looks through too much is said to, and never holds up the rest of the owner's page
    try { return { ...toolRows(o, tool, given, asOf, { max, ont, plain, files }), needs: null }; } catch (err) { if (err instanceof TooMuch) return { rows: [], total: 0, needs: TOO_MUCH, much: err.message }; throw err; }
  }
  if ((o?.query || o?.reading) && asOf && inputs) {
    const rd = o.reading ? LIST_READINGS[o.reading] : null;
    if (o.reading && !rd) return { rows: [], total: 0, needs: null };
    const needs = rd ? rd.needs?.(inputs) ?? null : fileNeed(o.query.table, inputs) ?? datesNeed(inputs, queryFields(asked ?? o.query, o.line));
    if (needs) return { rows: [], total: 0, needs };
    let rows = rd ? rd.rows(inputs, asOf) : queryRows(o.query, o.line, inputs, asOf, whole ? Infinity : MAX_ROWS);
    // a query stops at MAX_ROWS before its line is drawn, so past that who is on the list is not the whole of it
    const cut = Boolean(o.query) && !whole && rows.length >= MAX_ROWS;
    const at = (r) => (o.line ? (rd ? r[o.line.field] : r._row[o.line.field]) : r.value);
    if (o.line) rows = rows.filter((r) => at(r) != null && (o.line.op === "over" ? at(r) > o.line.value : at(r) < o.line.value))
      .sort((a, b) => (o.line.op === "over" ? at(b) - at(a) : at(a) - at(b)) || String(a.who).localeCompare(String(b.who)));
    const columns = !whole ? null : rd ? rd.fields.map((f) => figureColumn(f, f !== "rise_pct")) : queryColumns(o.query);
    rows = rows.map((r) => ({ who: r.who, value: at(r), says: r.says, lines: r.lines, ...(files && r.file ? { file: r.file } : {}), ...(whole && r.more ? { more: r.more } : {}), ...(columns ? { cells: columns.map((c) => (rd ? r : r._row)[c.property] ?? null) } : {}) }));
    return { rows, total: rows.length, needs: null, ...(cut ? { cut } : {}), ...(columns ? { columns } : {}) };
  }
  const m = MEASURES[o?.measure];
  if (!m || !asOf) return { rows: [], total: 0, needs: null };
  if (m.needs === "count" && !inputs.sheet?.length) return { rows: [], total: 0, needs: "a stock count" };
  if (m.needs === "paid" && !has(inputs, "paid")) return { rows: [], total: 0, needs: "an invoice export with paid dates" };
  let rows = m.rows(inputs, asOf, o);
  if (o.accounts?.length) rows = rows.filter((r) => o.accounts.includes(r.who));
  rows = rows.filter((r) => (o.op === "over" ? r.value > o.value : r.value < o.value))
    // where a row says what it is worth, the most money comes first: who to call, not who has been gone the longest
    .sort((a, b) => (b.worth ?? 0) - (a.worth ?? 0) || (o.op === "over" ? b.value - a.value : a.value - b.value) || a.who.localeCompare(b.who));
  if (whole) return { rows: rows.map((r) => ({ ...r, cells: [r.value] })), total: rows.length, needs: null, columns: [{ ...figureColumn(o.measure), unit: m.unit }] };
  return { rows, total: rows.length, needs: null };
}

export const HELD = "This one couldn't be worked out on today's files, so it shows nothing rather than something wrong. We see it on our side too.";
export const RECALLED = "Its latest change couldn't be worked out on today's files, so this is the version from before it. We see it on our side too.";

/**
 * Why this release can no longer work a kept list out as it was kept, or null. Only the release is asked: the list's
 * own item stands in for the invoices and its accounts are left out, so an item or an account that has left the
 * owner's files (their news, not ours) never reads as a fault of the release.
 */
export function misfit(o, map = SHARED) {
  if (!isList(o, map)) return `this release does not know its kind (${o?.measure ? `measure ${o.measure}` : o?.reading ? `reading ${o.reading}` : o?.query ? `table ${o.query.table}` : "none given"})`;
  const { accounts: _a, item: _i, ...rest } = o, code = o.recipe ? o.inputs?.item : null, item = code ? { code, what: o.item_named } : o.item;
  const it = item && typeof item === "object" ? { code: item.code ?? item.what, what: item.what ?? item.code } : item ? { code: item, what: item } : null;
  const r = readOwn(it ? { ...rest, ...(code ? { inputs: { ...o.inputs, item: fold(it.code) ? it.code : it.what } } : { item: fold(it.code) ? it.code : it.what }) } : rest, { rows: it ? [it] : [], map });
  return r.say ? `its check refuses it: ${r.say}` : null;
}

/** One version of a kept list, worked out: { shown: { said, rows, total, needs } }, or { why } it cannot be. */
export function workOut(o, inputs, asOf, how = {}) {
  try {
    const map = mapShape(inputs?.setup), why = misfit(o, map);
    return why ? { why } : { shown: { said: ownSaid(o, map), ...ownResult(o, inputs, asOf, how) } };
  } catch (e) { return { why: `working it out fails: ${e.message}` }; }
}

/** A kept list's earlier versions, oldest first. */
export const versionsOf = (o) => (Array.isArray(o?.versions) ? o.versions.filter((v) => v && typeof v === "object" && !Array.isArray(v)) : []);

/** The version of a kept list that works out today, the newest first, or null where none does (keptResult's choice). */
export const workingOf = (o, inputs, asOf) => [o, ...versionsOf(o).reverse()].find((v) => workOut(v, inputs, asOf, { max: 1 }).shown) ?? null;

/**
 * What the owner sees of a kept list today. Its latest version; where that cannot be worked out, the newest earlier one
 * that can (o.versions, lib/argo.js keepVersion), said so; where none can, held: no rows, never a wrong or an empty
 * answer passed off as true. A recalled one shows on its earlier version's days (every). how.max is how many rows come
 * back, as ownResult takes it. Argo's log tells Hagen which and why (lib/argo.js listHealth, docs/build/ARGO.md).
 */
export function keptResult(o, inputs, asOf, how = {}) {
  const now = workOut(o, inputs, asOf, how);
  if (now.shown) return now.shown;
  for (const v of versionsOf(o).reverse()) {
    const was = workOut(v, inputs, asOf, how);
    if (was.shown) return { ...was.shown, recalled: RECALLED, every: v.every };
  }
  return { said: null, rows: [], total: 0, needs: null, held: HELD };
}
/** Every list as it is stored that has a name, one this release cannot work out included. */
export const namedLists = (list) => (Array.isArray(list) ? list.filter((o) => o && typeof o === "object" && typeof o.name === "string") : []);

function withNews(o, r, news) {
  const w = news && !r.needs ? news(o, r) : null;
  if (!w) return { ...r, rows: r.rows.slice(0, MAX_SHOWN) };
  const fresh = r.rows.filter((x) => w.isNew(x.who)).map((x) => ({ ...x, fresh: true }));
  return { ...r, rows: [...fresh, ...r.rows.filter((x) => !w.isNew(x.who))].slice(0, MAX_SHOWN), ...(fresh.length ? { came: fresh.length } : {}), ...(w.left.length ? { left: w.left } : {}) };
}

/**
 * Today's card: the watches due on the day the files reach, each with what it shows; the rest named with their day. One
 * that is held shows every day until it works, so a Monday list that stopped working does not wait for Monday to say so.
 * news(o, r), when given (lib/own_watch.js newsOf), says who came onto a list lately and who left: the new ones are
 * marked and come first. max is how many rows it is handed.
 */
export function ownView(list, inputs, asOf, { today = asOf, news = null, max = MAX_SHOWN } = {}) {
  const own = namedLists(list);
  if (!own.length || !inputs) return null;
  const due = [], later = [];
  for (const o of own) {
    const { every = o.every, ...r } = keptResult(o, inputs, asOf, { max: news ? max : MAX_SHOWN });
    if (r.held || dueOn({ every }, today)) due.push({ name: o.name, asked: o.asked, ...withNews(o, r, news) });
    else later.push({ name: o.name, when: whenSaid(every) });
  }
  return { due, later, from: `From your own invoices, to ${dayIn(asOf, today ?? asOf)}.` };
}
