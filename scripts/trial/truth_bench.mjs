/**
 * Is every figure and date on the first screens true of the owner's own files? (docs/build/GAPS.md, "How true it is").
 *
 * The four trades of scripts/fixtures and the invented companies of scripts/trial/world.mjs on new seeds go through the
 * importers. Then every sentence a new customer meets is read as a person reads it: the first-day screen (lib/unseen.js
 * with its pictures, lib/onboarding.js what was read), Today's gaps (lib/map_gaps.js) and each row of every list an
 * owner can keep (lib/own.js, lib/tool_recipes.js). Each figure and day in it is worked out again below from the plain
 * lines of the files, by code that shares nothing with the code that wrote the sentence but the importers and the names
 * joined (lib/resolve.js). A sentence with a figure in it that nothing here can work out counts as wrong, so a new
 * sentence cannot reach a screen without its own check.
 *
 *   node scripts/trial/truth_bench.mjs [--seeds 911,912] [--all]     about 20 seconds; --all prints every wrong one
 *
 * Everything here is invented.
 */
import { fileURLToPath } from "node:url";
import { COMPANIES as TRADES, companyOf } from "../argo.mjs";
import { World } from "./world.mjs";
import { COMPANIES } from "./companies.mjs";
import { importInvoices } from "../../lib/importer.js";
import { importBills } from "../../lib/bill_import.js";
import { joinedRows } from "../../lib/resolve.js";
import { unseenOf } from "../../lib/unseen.js";
import { pathOf, readSaid } from "../../lib/onboarding.js";
import { ontologyOf } from "../../lib/ontology.js";
import { gapsOf } from "../../lib/map_gaps.js";
import { LIST_READINGS, MEASURES, ownResult, readOwn } from "../../lib/own.js";
import { RECIPES } from "../../lib/tool_recipes.js";

// ── the files, worked out again from their lines ──
const DAY = 86400000, no = (d) => Math.round(Date.parse(`${d}T00:00:00Z`) / DAY);
const MONTHS = "Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec".split(" ");
const low = (s) => String(s ?? "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/\s+/g, " ").trim();
const mid = (xs) => { const s = [...xs].sort((a, b) => a - b), h = s.length >> 1; return s.length ? (s.length % 2 ? s[h] : (s[h - 1] + s[h]) / 2) : null; };
const add = (xs) => xs.reduce((a, b) => a + b, 0), last = (xs) => xs[xs.length - 1];
/** What one costs or sells for, in dollars. Every line below carries it to the part of a cent, where its file gives one. */
const one = (r) => (r?.unitCents == null ? null : r.unitCents / 100);
const exact = (r) => (r.unitExact == null ? r : { ...r, unitCents: r.unitExact * 100 });
/** A cost kept only to the cent, whose own amount says it had more: how far it has moved since, nobody can say. */
const vague = (b) => b.unitExact == null && b.qty > 0 && Math.abs(b.cents / b.qty - b.unitCents) <= 0.5 && Math.abs(b.cents - b.qty * b.unitCents) > 1;
const firm = (bs) => { if (bs.some(vague)) throw new Wrong("a rise read from a cost that was rounded to the cent"); };
const byDay = (a, b) => (a.when < b.when ? -1 : a.when > b.when ? 1 : 0);
const gapsIn = (days) => days.slice(1).map((d, i) => no(d) - no(days[i]));

class Files {
  constructor(name, inputs) {
    const j = joinedRows(inputs);
    // what is dated after tomorrow has not happened: it is no part of what a sentence says has
    const next = inputs.today ? new Date(Date.parse(inputs.today) + DAY).toISOString().slice(0, 10) : "9999", been = (xs) => (xs ?? []).filter((r) => r.when <= next).map(exact).sort(byDay);
    Object.assign(this, { name, inputs, rows: been(j.rows), bills: been(j.bills) });
    // all there is, for a sentence about one line or about every month there is: one dated ahead is still a sale
    this.allRows = [...j.rows].map(exact); this.allBills = [...(j.bills ?? [])].map(exact);
    this.end = last(this.rows).when; this.now = this.end; this.sheet = inputs.sheet ?? []; this.pos = inputs.pos ?? [];
    this.byWho = Map.groupBy(this.rows, (r) => low(r.who)); this.byId = Map.groupBy(this.rows, (r) => low(r.code ?? r.what)); this.billsById = Map.groupBy(this.bills, (b) => low(b.code ?? b.what));
    this.kept = new Map();
  }
  ago(day) { return no(this.end) - no(day); }
  mine(who) { return this.byWho.get(low(who)) ?? []; }
  /**
   * A customer's orders, oldest first: { when, cents, due, paid, n }. Worked out here from the raw lines, not by the
   * product's own reader: an invoice is an order when a line of it charged for something, on the first day one did. It
   * comes to all its lines, what came back on it included. An invoice of returns or credits alone is no order.
   */
  orders(who) { return this.papers(who).filter((o) => o.when); }
  /** Every invoice and credit of theirs: a credit nobody has used yet comes off what they owe. */
  papers(who) {
    const k = low(who);
    if (!this.kept.has(k)) {
      const by = new Map();
      for (const r of this.mine(who)) { const key = r.invoice ?? r.when, o = by.get(key) ?? { no: r.invoice, when: null, cents: 0, due: r.due, paid: r.paid, open: r.open, n: 0 }; if (r.cents > 0) o.when ??= r.when; o.cents += r.cents; o.n += 1; o.due ??= r.due; o.paid ??= r.paid; by.set(key, o); }
      this.kept.set(k, [...by.values()].sort((a, b) => String(a.when ?? "").localeCompare(String(b.when ?? ""))));
    }
    return this.kept.get(k);
  }
  bought(who) { return this.orders(who).filter((o) => o.cents > 0); }
  /** What was sold to one customer in the last n days, in dollars. The last day is one of them. */
  spent(who, n, item = null) { return add(this.mine(who).filter((r) => this.ago(r.when) < n && (!item || low(r.code ?? r.what) === item)).map((r) => r.cents)) / 100; }
  /** Which items a sentence can mean by a name, of some lines: its whole name, or the words before the first comma. */
  items(said, lines) {
    const s = low(said), all = new Set(), short = new Set();
    for (const r of lines) { const w = low(r.what), id = low(r.code ?? r.what); if (w === s) all.add(id); if (w.split(",")[0].trim() === s) short.add(id); }
    return [...(all.size ? all : short)];
  }
  /** The only one it can mean, or a complaint: a name two of their items share says nothing true of either. */
  item(said, lines) { const ids = this.items(said, lines); if (ids.length !== 1) throw new Wrong(`"${said}" is ${ids.length ? `${ids.length} different items` : "no item"} in these lines`); return ids[0]; }
  supplierBills(name, id = null) { const n = low(name); return (id ? this.billsById.get(id) ?? [] : this.bills).filter((b) => low(b.supplier) === n && !b.credit && b.unitCents > 0); }
  costOn(id, day) { const bs = (this.billsById.get(id) ?? []).filter((b) => !b.credit && b.unitCents > 0); return (last(bs.filter((b) => b.when <= day)) ?? bs[0])?.unitCents ?? null; }
}
class Wrong extends Error {}

/** A day as a sentence says it: "Nov 2" is the latest one that has been, unless the year is given. */
function dayIn(said, f) {
  const m = /^([A-Z][a-z]{2})[a-z]* (\d{1,2})(?:, (\d{4}))?$/.exec(said.trim());
  if (!m) throw new Wrong(`"${said}" is no day`);
  const iso = (y) => `${y}-${String(MONTHS.indexOf(m[1]) + 1).padStart(2, "0")}-${m[2].padStart(2, "0")}`, y = +f.end.slice(0, 4);
  return m[3] ? iso(m[3]) : iso(y) <= f.end ? iso(y) : iso(y - 1);
}
const N = (s) => Number(String(s).replace(/[$,%+]/g, "").replace(/^(?:no|nothing|none)$/i, "0"));
/** what was said, any of the honest ways to work it out, how far off it may be */
const same = (what, said, truths, slack = 0.51) => { const ts = [truths].flat(); if (!ts.some((t) => t != null && Math.abs(said - t) <= slack)) throw new Wrong(`${what}: says ${said}, the files say ${ts.map((t) => (t == null ? "nothing" : Math.round(t * 100) / 100)).join(" or ")}`); };
const usd = (what, said, truths) => same(what, N(said), truths, 1);
/** A price is right to the last figure it is said with: "$19.19" to half a cent, "$0.0345" to half of that last 5. */
const each = (what, said, truths) => same(what, N(said), truths, halfOf(said));
const halfOf = (said) => 0.51 * 10 ** -Math.max(2, String(said).split(".")[1]?.length ?? 0);
const paysIn = (f, who) => mid(f.orders(who).filter((o) => o.paid && o.paid <= f.end).slice(-6).map((o) => no(o.paid) - no(o.when)));
/** What a customer owes whose due day had gone by on the files' last day, on what they show paid, the oldest first; with no due day in them, past what they usually take. */
function pastDue(f, who) {
  const late = f.orders(who).filter((o, _i, all) => !o.paid && o.cents > 0 && (all.some((x) => x.due) ? o.due && o.due < f.now : f.ago(o.when) > Math.round(paysIn(f, who))));
  // the credits they have not used come off it, the oldest due first, so nobody is told they are behind on more than they owe
  let spare = -add(f.papers(who).filter((o) => !o.paid && o.cents < 0).map((o) => o.cents));
  return [...late].sort((a, b) => String(a.due ?? a.when).localeCompare(String(b.due ?? b.when))).map((o) => { const off = Math.min(spare, o.cents); spare -= off; return { ...o, cents: o.cents - off }; }).filter((o) => o.cents > 0);
}
const day = (what, said, truth, f) => { const d = dayIn(said, f); if (d !== truth) throw new Wrong(`${what}: says ${d}, the files say ${truth ?? "none"}`); };
const holds = (what, yes) => { if (!yes) throw new Wrong(what); };
const pctOf = (now, then) => (now / then - 1) * 100;

// ── each sentence, and how to work it out again. c holds what the row is about: { who, item, supplier, code } ──
/** The middle of the last 8 gaps, as every screen says it (lib/rhythm.js). */
const usualGap = (f, who, most = 9) => mid(gapsIn([...new Set(f.bought(who).map((o) => o.when))].slice(-most)));
/** The gaps between the days they ordered on, or bought one item on. */
const gapsFor = (f, who, id = null) => gapsIn([...new Set((id ? boughtOn(f, who, id, true) : f.bought(who).map((o) => o.when)))]);
/** "About every N days" is a habit only where most of their gaps are near it: 6 in 10 of the last 12 no less than half of it and no more than twice. */
const paced = (gaps, n) => { const xs = gaps.slice(-12); holds(`about every ${n} days is no habit of gaps of ${xs.join(", ")} days`, xs.filter((g) => g >= n / 2 - 1 && g <= n * 2 + 1).length >= 0.6 * xs.length); };
const longestOf = (gaps, said, lately = false) => same("the longest before", +said, Math.max(...(lately ? gaps.slice(-8) : gaps)), 0);
const lastOrder = (f, who) => last(f.bought(who)) ?? last(f.orders(who));
const paidLast = (f, who, n) => f.orders(who).filter((o) => o.paid && o.paid >= o.when).slice(-n);
const sinceUp = (f, supplier, id, then, from) => add(f.supplierBills(supplier, id).filter((b) => b.when >= from).map((b) => (b.unitCents - then * 100) * (b.qty ?? 0))) / 100;
/** The customer's lines of one item since its price last moved, and what your cost did over them. */
function still(f, who, id) {
  const ls = f.mine(who).filter((r) => low(r.code ?? r.what) === id && r.unitCents != null && r.qty), now = last(ls).unitCents, i = ls.findLastIndex((r) => r.unitCents !== now), run = ls.slice(i + 1);
  return { price: now / 100, since: run[0].when, days: f.ago(run[0].when), then: f.costOn(id, run[0].when), now: f.costOn(id, f.end), run };
}
const shortOf = (f, who, id) => { const s = still(f, who, id); return add(s.run.filter((r) => f.ago(r.when) < 90).map((r) => (r.unitCents * f.costOn(id, r.when) / s.then - r.unitCents) * r.qty)) / 100; };
/** What each customer last paid for an item in the 90 days to its last sale, and the price most of them paid. */
function sellsAt(f, id) {
  const ls = (f.byId.get(id) ?? []).filter((r) => r.unitCents > 0 && r.cents > 0), end = last(ls)?.when, by = new Map();
  for (const r of ls) if (no(end) - no(r.when) <= 90) by.set(low(r.who), one(r));
  const n = new Map(); for (const p of by.values()) n.set(p, (n.get(p) ?? 0) + 1);
  const most = Math.max(...n.values()); return [...n].filter(([, c]) => c === most).map(([p]) => p);
}
const theirItem = (f, c, said) => (c.code = f.item(said, f.mine(c.who)));

const SAID = [
  // the first screen
  [/^(.+) still orders, but not (.+)$/, (f, c, who, item) => { c.who = who; const id = theirItem(f, c, item), l = last(f.mine(who).filter((r) => low(r.code ?? r.what) === id && r.cents > 0)).when; holds("they have ordered since", f.bought(who).filter((o) => o.when > l).length >= 2); }],
  [/^(.+) should have ordered by now$/, (f, c, who) => { c.who = who; holds("past their usual gap", f.ago(lastOrder(f, who).when) > usualGap(f, who)); }],
  [/^(.+) is ordering less than it did$/, (f, c, who) => { c.who = who; const os = f.bought(who); holds("the last three are smaller", mid(os.slice(-3).map((o) => o.cents)) < mid(os.slice(-12, -3).map((o) => o.cents))); }],
  [/^Your cost of (.+) went up\. (.+)'s price didn't$/, (f, c, item, who) => { c.who = who; const s = still(f, who, theirItem(f, c, item)); holds(`the cost rose (${s.then} to ${s.now})`, s.now > s.then); holds("the price has stood a year", s.days >= 364); }],
  [/^(.+) raised (.+)$/, (f, c, who, item) => { c.supplier = who; c.code = f.item(item.replace(/ \d+% on [A-Z][a-z]{2} \d+\.$/, ""), f.supplierBills(who)); const bs = f.supplierBills(who, c.code); holds("its last bill is dearer than one before", bs.some((b) => b.unitCents < last(bs).unitCents)); holds("they buy it from them now", low(last((f.billsById.get(c.code) ?? []).filter((b) => !b.credit && b.unitCents > 0)).supplier) === low(who)); const m = / (\d+)% on ([A-Z][a-z]{2} \d+)\.$/.exec(item);
    if (m) { const on = dayIn(m[2], f), i = bs.findIndex((b) => b.when === on), was = bs[i - 1]; holds("a bill came that day, after another", i > 0); firm(bs.slice(i - 1)); same("the rise", N(m[1]), pctOf(bs[i].unitCents, was.unitCents)); } }],
  [/^They bought (\$[\d,]+) of it in the last year\.$/, (f, c, v) => usd("bought of it", v, f.spent(c.who, 365, c.code))],
  [/^Worth about (\$[\d,]+) an order\.$/, (f, c, v) => usd("their usual order", v, mid(f.bought(c.who).slice(-12).map((o) => o.cents)) / 100)],
  [/^(?:If it had|Had their price kept up), they'd have paid you (\$[\d,]+) more in the last 90 days(?:, and (\$[\d,]+) with (\d+) more items? like it)?\.$/, (f, c, v, all, more) => {
    usd("short on it", v, shortOf(f, c.who, c.code));
    if (all) { const ids = [...new Set(f.mine(c.who).filter((r) => r.code && r.qty && r.unitCents != null).map((r) => low(r.code)))].filter((id) => { const s = still(f, c.who, id); return id !== c.code && s.days >= 364 && s.now >= s.then * 1.03; }); holds(`${more} more stood still`, ids.length >= +more); }
  }],
  [/^You've paid (\$[\d,]+) more for it since (.+)\.$/, (f, c, v, on) => { const d = dayIn(on, f), bs = f.supplierBills(c.supplier, c.code), i = bs.findIndex((b) => b.when === d); holds("a bill came that day", i >= 0); c.then ??= bs.slice(0, i).findLast((b) => b.unitCents < last(bs).unitCents)?.unitCents / 100; holds("it was dearer than before", bs[i].unitCents > c.then * 100); usd("paid above the old price", v, sinceUp(f, c.supplier, c.code, c.then, d)); }],
  // lists: customers
  [/^(.+) still orders from you, but hasn't bought (.+) since (.+)\.$/, (f, c, who, item, on) => { c.who = who; const id = theirItem(f, c, item), l = last(f.mine(who).filter((r) => low(r.code ?? r.what) === id && r.cents > 0)).when; day("last bought", on, l, f); holds("they have ordered since", f.bought(who).filter((o) => o.when > l).length >= 2); }],
  [/^It bought it about every (\d+) days, (\$[\d,]+) of it in the last year\.$/, (f, c, n, v) => { same("the usual gap", +n, itemGap(f, c)); paced(gapsFor(f, c.who, c.code), +n); usd("bought of it", v, f.spent(c.who, 365, c.code)); }],
  [/^The longest it had gone without it before was (\d+) days?\. It bought (\$[\d,]+) of it in the last year\.$/, (f, c, n, v) => { longestOf(yearGaps(f, c), n); usd("bought of it", v, f.spent(c.who, 365, c.code)); }],
  [/^(.+) orders at no steady pace, about (\$[\d,]+) each time, and the longest (it had gone before|between its last 9 orders) was (\d+) days\.$/, (f, c, who, v, of, n) => { c.who = who; longestOf(gapsFor(f, who), n, /last 9/.test(of)); usd("their usual order", v, mid(f.bought(who).slice(-12).map((o) => o.cents)) / 100); }],
  [/^(.+) ordered at no steady pace, and the longest it had gone before was (\d+) days\.$/, (f, c, who, n) => { c.who = who; longestOf(gapsFor(f, who), n); }],
  [/^Orders at no steady pace: the longest (they had gone before|between their last 9 orders) was (\d+) days?\.$/, (f, c, of, n) => { c.gap = +n; longestOf(gapsFor(f, c.who), n, /last 9/.test(of)); }],
  [/^(.+) orders every (\d+) days, about (\$[\d,]+) each time\.$/, (f, c, who, n, v) => { c.who = who; same("the usual gap", +n, usualGap(f, who)); paced(gapsFor(f, who), +n); usd("their usual order", v, mid(f.bought(who).slice(-12).map((o) => o.cents)) / 100); }],
  [/^Its last order came (\d+) days? ago\.$/, (f, c, n) => same("days since", +n, f.ago(lastOrder(f, c.who).when), 0)],
  [/^(?:(.+)'s|Its) last three orders averaged (\$[\d,]+), against (\$[\d,]+) before\.$/, (f, c, who, a, b) => { c.who = who ?? c.who; const os = f.bought(c.who); usd("the last three", a, add(os.slice(-3).map((o) => o.cents)) / 300); usd("the nine before", b, add(os.slice(-12, -3).map((o) => o.cents)) / 900); }],
  [/^(.+) ordered every ([\d.]+) days\.$/, (f, c, who, n) => { c.who = who; same("the usual gap", +n, usualGap(f, who)); paced(gapsFor(f, who), +n); }],
  [/^Nothing since (.+), (\d+) days\.$/, (f, c, on, n) => { day("the last order", on, lastOrder(f, c.who).when, f); same("days since", +n, f.ago(lastOrder(f, c.who).when), 0); }],
  [/^(.+) has paid (\$[\d,.]+) for (.+) since ([A-Z][a-z]{2} \d+(?:, \d{4})?), and your cost of it rose (\d+)% since then\.$/, (f, c, who, p, item, on, r) => { c.who = who; const s = still(f, who, theirItem(f, c, item)); each("the price", p, s.price); day("since", on, s.since, f); same("the cost's rise", +r, pctOf(s.now, s.then)); }],
  [/^(.+) pays in (?:about )?(\d+) days on (\d+)-day terms\.$/, (f, c, who, n, t) => { c.who = who; const ps = f.bought(who).filter((o) => o.paid).slice(-6); same("days to pay", +n, mid(ps.map((o) => no(o.paid) - no(o.when)))); same("terms", +t, mid(ps.map((o) => no(o.due) - no(o.when)))); c.over = mid(ps.map((o) => no(o.paid) - no(o.when))) - mid(ps.map((o) => no(o.due) - no(o.when))); }],
  [/^That ties up about (\$[\d,]+)\.$/, (f, c, v) => usd("a day's sales for the days over", v, (f.spent(c.who, 365) / 365) * c.over)],
  [/^Last order (today|\d+ days? ago), on (.+?), (\$[\d,]+)\.$/, (f, c, n, on, v) => { const o = last(f.orders(c.who)); same("days since", n === "today" ? 0 : parseInt(n, 10), f.ago(o.when), 0); day("the last order", on, o.when, f); usd("the last order", v, f.orders(c.who).filter((x) => x.when === o.when).map((x) => x.cents / 100)); }],
  [/^Last order (\$[\d,]+), on (.+)\.$/, (f, c, v, on) => { const o = last(f.orders(c.who)); day("the last order", on, o.when, f); usd("the last order", v, f.orders(c.who).filter((x) => x.when === o.when).map((x) => x.cents / 100)); }],
  [/^(\$[\d,]+) with you in the last year\.$/, (f, c, v) => usd("sold in the last year", v, [f.spent(c.who, 365), f.spent(c.who, 366)])],
  [/^Usually orders every (\d+) days?\.$/, (f, c, n) => { c.gap = +n; same("the usual gap", +n, [usualGap(f, c.who, 9), mid(gapsIn(f.orders(c.who).slice(-9).map((o) => o.when)))]); }],
  [/^Last order (\d+) days? ago(?:, (\d+) days? past that)?\.$/, (f, c, n, past) => { const s = f.ago(last(f.orders(c.who)).when); same("days since", +n, s, 0); if (past) same("days past it", +past, s - c.gap, 0); }],
  [/^(\$[\d,]+) in the last 4 weeks, against about (\$[\d,]+) in a usual 4 weeks before \(([+-]?\d+)%\)\.$/, (f, c, a, b, p) => { const now = f.spent(c.who, 28), base = (f.spent(c.who, 112) - now) / 3; usd("the last 4 weeks", a, now); usd("a usual 4 weeks", b, base); same("the change", N(p), pctOf(now, base)); }],
  [/^Pays in about (\d+) days(?: on (\d+)-day terms)?, over its last (\d) paid invoices\.$/, (f, c, n, t, k) => { const ps = paidLast(f, c.who, +k); same("days to pay", +n, mid(ps.map((o) => no(o.paid) - no(o.when)))); if (t) same("terms", +t, mid(ps.map((o) => no(o.due) - no(o.when)))); }],
  [/^Pays in about (\d+) days?\.$/, (f, c, n) => same("days to pay", +n, mid(paidLast(f, c.who, 6).map((o) => no(o.paid) - no(o.when))))],
  [/^(\$[\d,]+) open now\.$/, (f, c, v) => usd("open", v, add(f.papers(c.who).filter((o) => !o.paid).map((o) => o.cents)) / 100)],
  [/^Last bought it (today|\d+ days? ago), on (.+)\.$/, (f, c, n, on) => { const d = boughtOn(f, c.who, c.code); same("days since", n === "today" ? 0 : parseInt(n, 10), f.ago(last(d)), 0); day("last bought", on, last(d), f); }],
  [/^(\d+) orders? of it in your invoices\.$/, (f, c, n) => same("times bought", +n, ordersOfIt(f, c.who, c.code), 0)],
  [/^Last bought it (\d+) days? ago, after (\d+) orders? of it\.$/, (f, c, n, k) => { same("days since", +n, f.ago(last(boughtOn(f, c.who, c.code))), 0); same("times bought", +k, ordersOfIt(f, c.who, c.code), 0); }],
  [/^Last order (.+), longer ago than they go between orders, which come at no steady pace\.$/, (f, c, on) => { const l = last(f.orders(c.who)).when; day("the last order", on, l, f); holds("longer than the last 8 gaps", f.ago(l) > Math.max(...gapsFor(f, c.who).slice(-8))); }],
  [/^Last order (.+), (\d+) days? past their usual\.$/, (f, c, on, n) => { const l = last(f.orders(c.who)).when; day("the last order", on, l, f); same("days past it", +n, [f.ago(l) - Math.round(usualGap(f, c.who, 9)), f.ago(l) - Math.round(mid(gapsIn(f.orders(c.who).slice(-9).map((o) => o.when))))], 1); }],
  [/^First order (.+); (\d+) orders? since the start, (\$[\d,]+) in all\.$/, (f, c, on, n, v) => { const os = f.orders(c.who); day("the first order", on, os[0].when, f); same("orders", +n, [os.length, f.bought(c.who).length], 0); usd("in all", v, add(f.mine(c.who).map((r) => r.cents)) / 100); }],
  [/^Never bought it\. (\$[\d,]+) with you so far, last order (.+)\.$/, (f, c, v, on) => { holds("no line of it", !boughtOn(f, c.who, c.code).length); usd("in all", v, [f.orders(c.who), f.allRows.filter((r) => low(r.who) === low(c.who))].map((x) => add(x.map((o) => o.cents)) / 100)); day("the last order", on, last(f.orders(c.who)).when, f); }],
  [/^(\$[\d,]+), (?:against (\$[\d,]+) before \(([+-]?[\d.]+)%\)|with nothing in the days before)\.$/, (f, c, a, b, p) => { const now = [f.spent(c.who, 90), f.spent(c.who, 91)], was = [f.spent(c.who, 180) - now[0], f.spent(c.who, 181) - now[1]]; usd("the last 90 days", a, now); usd("the 90 before", b ?? "0", was); if (p) same("the change", N(p), now.map((x, i) => pctOf(x, was[i])), Math.abs(N(p)) >= 10 ? 0.51 : 0.06); }],
  [/^(\$[\d,]+) lately, against a usual (\$[\d,]+) \(-?([\d.]+)%\)\.$/, (f, c, a, b, p) => { const now = f.spent(c.who, 84), base = (f.spent(c.who, 364) - now) / (280 / 84); usd("the last 12 weeks", a, now); usd("a usual 12 weeks", b, base); same("the change", N(p), Math.abs(pctOf(now, base)), 1); }],
  [/^((?:[A-Z][a-z]{2} \d{4}(?:, so far)?: (?:-?\$[\d,.]+|none); )+)In all: (\$[\d,.]+)\.$/, (f, c, ms, v) => { const all = f.allRows.filter((r) => low(r.who) === low(c.who)); for (const [, m, y, x] of ms.matchAll(/([A-Z][a-z]{2}) (\d{4})(?:, so far)?: (\S+);/g)) { const k = `${y}-${String(MONTHS.indexOf(m) + 1).padStart(2, "0")}`; usd(`${m} ${y}`, x, add(all.filter((r) => r.when.startsWith(k)).map((r) => r.cents)) / 100); } usd("in all", v, add(all.map((r) => r.cents)) / 100); }],
  [/^No (.+) on any invoice\. (\d+) of the (\d+) items? it buys again and again .+$/, (f, c, _item, _has, n) => { holds("no line of it", !boughtOn(f, c.who, c.code).length); same("items bought again and again", +n, [...Map.groupBy(f.mine(c.who), (r) => low(r.code ?? r.what)).values()].filter((ls) => new Set(ls.map((r) => r.when)).size >= 2).length, 0); }],
  // lists: invoices, prices, costs, stock
  [/^(\$[\d,]+), due (.+): (\d+) days? late on (.+)\.$/, (f, c, v, due, n, on) => { const o = pastDue(f, c.who).filter((x) => low(x.no) === low(c.no)); holds("one such invoice past due", o.length === 1); usd("it", v, o[0].cents / 100); day("due", due, o[0].due, f); holds("not paid", !o[0].paid); const to = no(o[0].due) + +n, m = dayIn(on, { end: new Date((no(f.end) + 60) * DAY).toISOString().slice(0, 10) }); same("the day it is counted to", to, no(m), 0); same("the last day in the files", to, no(f.end), 0); }],
  [/^Owes (\$[\d,]+) past due on (\d+) invoices?, the oldest (\d+) days? late\.$/, (f, c, v, n, k) => { const os = pastDue(f, c.who); usd("past due", v, add(os.map((o) => o.cents)) / 100); same("invoices", +n, os.length, 0); }],
  [/^Pays (\$[\d,.]+); others usually pay (\$[\d,.]+)\.$/, (f, c, p, u) => { const ls = f.mine(c.who).filter((r) => low(r.code ?? r.what) === c.code && r.unitCents > 0); each("the price", p, one(last(ls))); c.gap = N(u) - N(p); const to = last(ls).when;
    // what the others paid that day (each one's last price by then, still buying it since), or what they pay now
    const others = [...Map.groupBy((f.byId.get(c.code) ?? []).filter((r) => low(r.who) !== low(c.who) && r.unitCents > 0), (r) => low(r.who)).values()];
    const then = others.filter((x) => x[0].when <= to && last(x).when >= to).map((x) => x.findLast((r) => r.when <= to).unitCents / 100), nowPay = others.filter((x) => f.ago(last(x).when) <= 90).map((x) => one(last(x)));
    holds(`what others pay: the middle of ${then.length} that day is ${mid(then)}, of ${nowPay.length} now is ${mid(nowPay)}`, [mid(then), mid(nowPay)].some((m) => m != null && Math.abs(m - N(u)) <= Math.max(0.02, N(u) * 0.02))); }],
  [/^About (\$[\d,]+) over what they bought in the last year\.$/, (f, c, v) => same("the gap on the year's units", N(v), [365, 366].map((n) => c.gap * add(f.mine(c.who).filter((r) => low(r.code ?? r.what) === c.code && f.ago(r.when) < n).map((r) => r.qty ?? 0))), 1 + N(v) * 0.01)],
  [/^(\$[\d,.]+) then, (\$[\d,.]+) now \(up ([\d.]+)%\)\.$/, (f, c, a, b, p) => { const bs = f.supplierBills(c.supplier, c.code); c.then = N(a); firm(bs.filter((x) => f.ago(x.when) <= 150)); each("now", b, one(last(bs))); each("then", a, bs.slice(0, -1).map((x) => one(x))); same("the rise", N(p), bs.slice(0, -1).map(one).filter((x) => Math.abs(x - N(a)) <= halfOf(a)).map((x) => pctOf(one(last(bs)), x)), N(p) >= 10 ? 0.51 : 0.06); }],
  [/^(\$[\d,.]+) to (\$[\d,.]+) each\.$/, (f, c, a, b) => { const bs = f.supplierBills(c.supplier, c.code); c.up = N(b) - N(a); holds("both are on bills, one after the other", bs.some((x, i) => i && each2(bs[i - 1].unitCents, a) && each2(x.unitCents, b))); }],
  [/^About (\$[\d,]+) more a year at what you buy now, an estimate\.$/, (f, c, v) => same("the rise on a year at the last 90 days' pace", N(v), c.up * 4 * add(f.supplierBills(c.supplier, c.code).filter((b) => f.ago(b.when) < 90).map((b) => b.qty ?? 0)), 1 + N(v) * 0.01)],
  [/^Costs (\$[\d,.]+), was (\$[\d,.]+)\.$/, (f, c, a, b) => costThen(f, c, a, b)],
  [/^You sell it at (\$[\d,.]+)\.$/, (f, c, p) => each("the price most pay", p, sellsAt(f, c.code))],
  [/^About (\$[\d,]+) a year if the price stays there\.$/, (f, c, v) => holds("no more than the whole rise on the year's units", N(v) <= 1 + (c.now - c.then) * add((f.byId.get(c.code) ?? []).filter((r) => f.ago(r.when) <= 365).map((r) => r.qty ?? 0)))],
  [/^Charged (\$[\d,.]+) from (.+)\. They usually pay (\$[\d,.]+)\.$/, (f, c, p, on, u) => { const ls = f.mine(c.who).filter((r) => low(r.code ?? r.what) === c.code && r.unitCents > 0), d = dayIn(on, f); each("the price that day", p, ls.filter((r) => r.when === d).map((r) => one(r))); const was = ls.filter((r) => r.when < d).map((r) => one(r)); holds("between what they paid before", N(u) >= Math.min(...was) - 0.01 && N(u) <= Math.max(...was) + 0.01); }],
  [/^Bill (.+) of (.+), (\$[\d,]+): in your books (twice|\d+ times)\.$/, (f, c, b, on, v, n) => { const d = dayIn(on, f), ls = f.bills.filter((x) => low(x.bill) === low(b) && x.when === d && Math.abs(x.cents / 100 - N(v)) <= 1); holds(`${n} in the bills (${ls.length})`, ls.length >= (n === "twice" ? 2 : parseInt(n, 10))); }],
  [/^([\d,.]+) a week lately, against ([\d,.]+) a week before \(([+-]?\d+)%\)\.$/, (f, c, a, b, p) => { const u = (from, to) => add((f.byId.get(c.code) ?? []).filter((r) => f.ago(r.when) >= from && f.ago(r.when) < to).map((r) => r.qty ?? r.cents / 100)); const now = u(0, 28) / 4, was = u(28, 112) / 12; same("lately", N(a), now); same("before", N(b), was); same("the change", N(p), pctOf(now, was)); }],
  [/^About ([\d,]+) units? on hand: (\d+) days? at its pace(?:, from .+)?\.$/, (f, c, n, d) => { const h = onHand(f, c.code); same("on hand", N(n), h); same("days left", +d, Math.max(0, h) / (pace(f, c.code) / 7)); }],
  [/^([\d,]+) units? on hand, about ([\d,.]+) units? a week: (\d+) days? left\.$/, (f, c, n, w, d) => { const h = onHand(f, c.code), p = pace(f, c.code); same("on hand", N(n), h); same("a week", N(w), p, 0.06); same("days left", +d, Math.max(0, h) / (p / 7), 1); }],
  [/^(.+) (?:runs out around (.+) at this pace|is down to about (\d+) days)\. (?:An order today arrives around (.+)|Order now and it arrives around (.+), before it runs out)\.$/, (f, c, _i, out, left, a1, a2) => { const d = Math.max(0, onHand(f, c.code)) / (pace(f, c.code) / 7); if (out) same("the day it runs out", no(ahead(out, f)) - no(f.end), Math.floor(d), 0); else same("days left", +left, d); holds("a day still to come", no(ahead(a1 ?? a2, f)) > no(f.end)); }],
  [/^An estimate, at its recent pace\.$/, () => {}],
  [/^([\d,]+) units? ordered (.+)\. They usually take (\d+) days?, so it is (\d+) days? over\.$/, (f, c, q, on, u, n) => { const d = dayIn(on, f), ps = f.pos.filter((p) => low(p.po) === low(c.no) && p.ordered === d); holds("ordered that day", ps.some((p) => Math.abs((p.qty ?? 0) - N(q)) < 0.51 && !p.received)); same("days over", +n, f.ago(d) - +u, 1); same("they usually take", +u, leadOf(f, ps[0].supplier), 1); }],
  // Today
  [/^(.+) stopped buying (.+) from you$/, (f, c, who, item) => { c.who = who; const id = theirItem(f, c, item), l = last(f.mine(who).filter((r) => low(r.code ?? r.what) === id && r.cents > 0)).when; holds("past twice its usual", f.ago(l) > itemGap(f, c)); }],
  [/^None on your invoices since (.+), and the longest they had gone without it before was (\d+) days?\.$/, (f, c, on, n) => { day("last bought", on, last(boughtOn(f, c.who, c.code, true)), f); longestOf(yearGaps(f, c), n); }],
  [/^Last order (.+)\. They order at no steady pace: the longest (they had gone before|between their last 9 orders) was (\d+) days?, and by (.+), when your files end, it had been (\d+) days?\.$/, (f, c, on, of, n, to, now) => { day("the day it is counted to", to, f.end, f); const l = last(f.orders(c.who)).when; day("the last order", on, l, f); longestOf(gapsFor(f, c.who), n, /last 9/.test(of)); same("days since", +now, f.ago(l), 0); }],
  [/^None on your invoices since (.+), and they used to buy it about every (\d+) days?\.$/, (f, c, on, n) => { day("last bought", on, last(boughtOn(f, c.who, c.code, true)), f); same("the usual gap", +n, itemGap(f, c)); }],
  [/^They still order other things from you\.$/, (f, c) => holds("they have ordered since", lastOrder(f, c.who).when > last(boughtOn(f, c.who, c.code, true)))],
  [/^(\$[\d,]+) of it in their last year of buying it$/, (f, c, v) => { const ls = f.mine(c.who).filter((r) => low(r.code ?? r.what) === c.code), end = f.ago(last(ls.filter((r) => r.cents > 0)).when); usd("bought of it in the year up to the last time", v, add(ls.filter((r) => f.ago(r.when) - end < 365).map((r) => r.cents)) / 100); }],
  [/^(.+) has gone quiet$/, (f, c, who) => { c.who = who; holds("past their usual gap", f.ago(last(f.orders(who)).when) > usualGap(f, who, 9)); }],
  [/^Last order (.+)\. They order about every (\d+) days?, so by (.+), when your files end, they were (\d+) days? past it\.$/, (f, c, on, n, to, past) => { day("the day it is counted to", to, f.end, f); const l = last(f.orders(c.who)).when; day("the last order", on, l, f); same("the usual gap", +n, [usualGap(f, c.who, 9), mid(gapsIn(f.orders(c.who).slice(-9).map((o) => o.when)))]); same("days past it", +past, f.ago(l) - +n, 0); }],
  [/^(\$[\d,]+) bought in the last year$/, (f, c, v) => usd("sold in the last year", v, [f.spent(c.who, 365), f.spent(c.who, 366)])],
  [/^(.+) went up(?:, and your prices didn't| more than your prices did)$/, (f, c, who) => { c.supplier = who; holds("a supplier on the bills", f.supplierBills(who).length); }],
  [/^(\d+) items?\. (.+) cost you (\$[\d,.]+) and now costs? (\$[\d,.]+)\. You sell at (\$[\d,.]+)(?:, up (\$[\d,.]+))?\.$/, (f, c, n, item, a, b, p) => { c.code = f.item(item, f.rows); same("items", +n, c.names?.length ?? +n, 0); costThen(f, c, b, a); each("the price most pay", p, sellsAt(f, c.code)); c.names?.forEach((x) => f.item(x, f.rows)); }],
  [/^(\$[\d,]+) a year, if prices stay put$/, (f, c, v) => { const most = add((c.names ?? []).map((x) => { const id = f.item(x, f.rows), bs = (f.billsById.get(id) ?? []).filter((b) => !b.credit && b.unitCents > 0); return ((last(bs).unitCents - Math.min(...bs.filter((b) => f.ago(b.when) <= 150).map((b) => b.unitCents))) / 100) * add(f.byId.get(id).filter((r) => f.ago(r.when) <= 365).map((r) => r.qty ?? 0)); })); holds(`no more than the whole rise on the year's units (${Math.round(most)})`, N(v) <= most + 1); }],
  [/^(\d+) customers? buy (?:it|them)$/, (f, c, n) => same("customers", +n, new Set((c.names ?? []).flatMap((x) => (f.byId.get(f.item(x, f.rows)) ?? []).map((r) => low(r.who)))).size, 0)],
  [/^Next order due about (.+)$/, (f, c, on) => { const os = f.orders(c.who); same("the next order", no(ahead(on, f)) - no(last(os).when), usualGap(f, c.who, 9), 1); }],
  [/^(.+) (?:is behind on paying you|hasn't paid you|is past due)$/, (f, c, who) => { c.who = who; holds("they owe something", f.orders(who).some((o) => !o.paid && o.cents > 0)); }],
  [/^(\d+) invoices?(?: past due, the oldest by|,) (\d+) days?(?: past due)?\.(?: They usually take (\d+) days? to pay(, and none of these has waited longer than they have taken before)?\.)? (?:Not paid as of your files, which end (.+)|By (.+), when your files end, the oldest had waited (\d+) days? and wasn't paid)\.$/, (f, c, n, over, u, way, to, by, w) => { const on = to ?? by; if (w) same("the oldest has waited", +w, f.ago(pastDue(f, c.who).reduce((m, o) => (o.when < m ? o.when : m), "9999")), 0); const os = pastDue(f, c.who); same("past due", +n, os.length, 0); same("the oldest is past due by", +over, Math.max(...os.map((o) => no(f.now) - no(o.due))), 0); day("the day the files end", on, f.end, f); if (u) same("they usually take", +u, paysIn(f, c.who), 1);
    if (way) holds("they have taken as long before", Math.max(...f.orders(c.who).filter((o) => o.paid).map((o) => no(o.paid) - no(o.when))) + 7 >= f.ago(os[0].when)); }],
  [/^(\d+) invoices?(?: (past when they usually pay)|(?: past due, the oldest by|,) (\d+) days?(?: past due)?)\. (?:They usually take (\d+) days? to pay|One has waited longer than (?:they have ever taken|your customers usually take)|(No payment from them is in your files yet), so this goes by the due day); by (.+) the oldest had waited (\d+) days?\.$/, (f, c, n, kind, over, u, none, on, w) => { const os = pastDue(f, c.who); if (over) same("the oldest is past due by", +over, Math.max(...os.map((o) => no(f.now) - no(o.due))), 0); same("past due", +n, os.length, 0); day("the day it is counted to", on, f.end, f); same("the oldest has waited", +w, f.ago(os[0].when), 0); if (u) same("they usually take", +u, paysIn(f, c.who), 1); if (!kind) holds("each has a due day", os.every((o) => o.due)); if (none) holds("none of theirs is paid", f.orders(c.who).every((o) => !o.paid || o.paid > f.end)); }],
  [/^They also owe you (\$[\d,]+) past due\.$/, (f, c, v) => usd("past due", v, add(pastDue(f, c.who).map((o) => o.cents)) / 100)],
  [/^(\$[\d,]+) (?:past due|unpaid past their usual)$/, (f, c, v) => usd("past due", v, add(pastDue(f, c.who).map((o) => o.cents)) / 100)],
  [/^(.+) may have been invoiced twice$/, (f, c, who) => { c.who = who; }],
  [/^The invoice (.+) of (.+) matches (.+) of (.+) line for line: (\d+) lines?, (\$[\d,.]+)\.$/, (f, c, a, da, b, db, n, v) => { const [x, y] = [[a, da], [b, db]].map(([k, d]) => { const o = f.orders(c.who).find((i) => low(i.no) === low(k)); holds(`invoice ${k}`, o); day(`invoice ${k}`, d, o.when, f); return o; }); same("lines", +n, x.n, 0); holds("alike", x.cents === y.cents && x.n === y.n); usd("it", v, x.cents / 100); }],
  [/^(\$[\d,]+) charged twice if it's one order$/, (f, c, v) => holds("an invoice of that much", f.orders(c.who).some((o) => Math.abs(o.cents / 100 - N(v)) <= 1))],
  [/^(\d+) of (\d+) items on (.+) from (.+) never came$|^(.+) from (.+) never came$/, (f, c, part, all, no1, s1, no2, s2) => { c.no = no1 ?? no2; c.supplier = s1 ?? s2; const ps = f.pos.filter((p) => low(p.po) === low(c.no)); holds("on the purchase orders, not in", ps.some((p) => !p.received)); if (part) { same("not in", +part, ps.filter((p) => !p.received).length, 0); same("ordered", +all, ps.length, 0); } }],
  [/^Ordered (.+), and still not in (\d+) days? later, on (.+?)\.(?: (They|Your orders) usually takes? (\d+) days?\.)?(?: You've been billed for (.+) since\.)?$/, (f, c, on, n, to, whose, u, billed) => { const ps = f.pos.filter((p) => low(p.po) === low(c.no)); day("ordered", on, ps[0].ordered, f); day("the day it is counted to", to, f.end, f); same("days later", +n, f.ago(ps[0].ordered), 0); if (whose === "They") same("they usually take", +u, leadOf(f, ps[0].supplier), 2);
    // a bill is for this order only where bills for the item since come to more than the supplier's other orders for it
    if (billed) holds("a bill for that many, over what their other orders were billed for", ps.some((p) => !p.received && (f.billsById.get(low(p.code ?? p.what)) ?? []).filter((b) => low(b.supplier) === low(p.supplier) && !b.credit && b.when >= p.ordered).reduce((t, b) => t + b.qty, 0) - f.pos.filter((o) => o !== p && o.received && low(o.supplier) === low(p.supplier) && low(o.code ?? o.what) === low(p.code ?? p.what) && no(o.ordered) >= no(p.ordered) - 60).reduce((t, o) => t + o.qty, 0) > 0)); }],
  // a list Hubris offers
  [/^(\d+) of your accounts buy (.+) again and again(, more than buy any other item)?\.$/, (f, c, n, item, most) => { c.code ??= f.item(item, f.rows); same("accounts that bought it on three days or more", +n, regulars(f, c.code).length, 0); if (most) holds("no other item has as many", [...f.byId.keys()].every((id) => id === c.code || regulars(f, id).length < +n)); }],
  [/^They usually buy it about every (\d+) days; this shows who has gone over (?:twice that|(\d+) days)\.$/, (f, c, n, days) => { same("the usual gap", +n, mid(regulars(f, c.code).map((ds) => mid(gapsIn(ds.slice(-10)))))); same("the list's own days", days ? +days : +n * 2, c.days, 0); }],
  // a line that looks wrong
  [/^(.+), ([A-Z][a-z]{2} \d+), (bill|invoice) (.+)\.$/, (f, c, item, on, kind, no) => { const all = kind === "bill" ? f.allBills : f.allRows; c.line = all.filter((r) => low(r.bill ?? r.invoice) === low(no) && low(r.what) === low(item)); holds("a line of that paper", c.line.length); holds("of that day", c.line.some((r) => inWords(r.when).startsWith(`${on},`)));
    c.past = all.filter((r) => low(r.code ?? r.what) === low(c.line[0].code ?? c.line[0].what) && r.when < c.line[0].when && r.unitCents > 0 && r.cents > 0 && low(r.supplier ?? r.who) === low(c.line[0].supplier ?? c.line[0].who)).sort(byDay); }],
  [/^([\d,.]+) at (\$[\d,.]+) each\.$/, (f, c, q, p) => { c.odd = c.line.find((r) => Math.abs(r.qty - N(q)) < 0.01); holds("that many on it", c.odd); each("the price on it", p, one(c.odd)); }],
  [/^(.+) (?:charged|paid) (\$[\d,.]+)(?: to (\$[\d,.]+))? the last (\d+) times\.$/, (f, c, who, a, b, n) => { holds("theirs", low(who) === low(c.odd.supplier ?? c.odd.who)); const papers = [...new Set(c.past.map(paperOf))].slice(-n), ps = c.past.filter((r) => papers.includes(paperOf(r))).map(one); same("so many times", +n, papers.length, 0); each("the least", a, Math.min(...ps)); each("the most", b ?? a, Math.max(...ps)); }],
  [/^It reads like a slipped decimal\.$/, (f, c) => holds("ten or a hundred times off", [0.1, 10, 0.01, 100].some((x) => Math.abs(Math.log(one(c.odd) / one(last(c.past)) / x)) < 0.25))],
  [/^At (\$[\d,.]+) the line would come to (\$[\d,.]+) (less|more)\.$/, (f, c, p, v, way) => { each("a price they paid", p, c.past.map(one).concat(mid(c.past.map(one)))); const off = (one(c.odd) - N(p)) * c.odd.qty; holds(way, way === "less" ? off > 0 : off < 0); usd("the difference", v, Math.abs(off)); c.off = Math.abs(off); }],
  [/^(\$[\d,]+) off on one (?:bill|invoice)$/, (f, c, v) => usd("the difference", v, c.off)],
  [/^A (?:price|cost) looks wrong (?:for|from) (.+)$/, () => {}],
  [/^(\$[\d,]+) still on order$/, (f, c, v) => usd("what is not in, at its last cost", v, add(f.pos.filter((p) => low(p.po) === low(c.no) && !p.received).map((p) => (p.qty ?? 0) * (last((f.billsById.get(low(p.code ?? p.what)) ?? []).filter((b) => !b.credit && b.unitCents > 0))?.unitCents ?? 0))) / 100)],
];
const each2 = (cents, said) => Math.abs(cents / 100 - N(said)) < halfOf(said);
function boughtOn(f, who, id, year = false) { return [...new Set(f.mine(who).filter((r) => low(r.code ?? r.what) === id && r.cents > 0 && (!year || f.ago(r.when) < 365)).map((r) => r.when))]; }
/** An order is an invoice, however many of its lines name the item; a file with no invoice numbers has one a day. */
function paperOf(r) { return low(r.bill ?? r.invoice ?? r.when); }
function ordersOfIt(f, who, id) { return new Set(f.mine(who).filter((r) => low(r.code ?? r.what) === id && r.cents > 0).map(paperOf)).size; }
/** The gaps between the days they bought one item in the last year. */
const yearGaps = (f, c) => gapsIn(boughtOn(f, c.who, c.code, true));
function itemGap(f, c) { return mid(gapsIn(boughtOn(f, c.who, c.code, true))); }
function costThen(f, c, now, then) { const bs = (f.billsById.get(c.code) ?? []).filter((b) => !b.credit && b.unitCents > 0); firm(bs.filter((b) => f.ago(b.when) <= 150)); each("what it costs now", now, one(last(bs))); each("what it cost, a price on a bill", then, bs.filter((b) => f.ago(b.when) > 89).map((b) => one(b))); c.now = N(now); c.then = N(then); }
function onHand(f, id) { const s = f.sheet.filter((x) => low(x.code) === id && x.counted <= f.end).sort((a, b) => (a.counted < b.counted ? -1 : 1)).at(-1), after = (r) => r.when > s.counted; return s.onHand + add((f.billsById.get(id) ?? []).filter((b) => after(b) && !b.credit).map((b) => b.qty ?? 0)) - add((f.byId.get(id) ?? []).filter(after).map((r) => r.qty ?? 0)); }
/** Units a week over the last 16 weeks, or over the days the files cover where that is less. */
function pace(f, id) { const days = Math.min(112, f.ago(f.rows[0].when) + 1); return (add((f.byId.get(id) ?? []).filter((r) => f.ago(r.when) < days).map((r) => r.qty ?? 0)) * 7) / days; }
function leadOf(f, supplier) { const by = new Map(); for (const p of f.pos) if (p.received && low(p.supplier) === low(supplier)) by.set(p.po, no(p.received) - no(p.ordered)); return [mid([...by.values()]), mid([...by.values()].slice(-8)), mid([...by.values()].slice(-5)), mid([...by.values()].slice(-12))]; }
/** The days each customer bought an item, for the customers who bought it on three days or more. */
function regulars(f, id) { return [...Map.groupBy(f.byId.get(id) ?? [], (r) => low(r.who)).values()].map((ls) => [...new Set(ls.map((r) => r.when))].sort()).filter((ds) => ds.length >= 3); }
/** A day still to come: "Friday, December 4", "Dec 4". */
function ahead(said, f) { const m = /([A-Z][a-z]{2})[a-z]* (\d{1,2})$/.exec(said); if (!m) throw new Wrong(`"${said}" is no day`); const iso = (y) => `${y}-${String(MONTHS.indexOf(m[1]) + 1).padStart(2, "0")}-${m[2].padStart(2, "0")}`, y = +f.end.slice(0, 4), d = iso(y) >= f.end ? iso(y) : iso(y + 1), wd = /^(\w+day),/.exec(said)?.[1]; if (wd && wd !== new Intl.DateTimeFormat("en-US", { weekday: "long", timeZone: "UTC" }).format(new Date(`${d}T00:00:00Z`))) throw new Wrong(`${said} is no ${wd}`); return d; }

// ── reading a screen ──
const known = (s) => SAID.some(([re]) => re.test(s));
/** A text as the sentences that are checked: the fewest of its sentences that one check covers, first to last. */
function sentences(text) {
  const parts = String(text).split(/(?<=[.?])\s+(?=[A-Z$\d])/), out = [];
  for (let i = 0; i < parts.length;) { let j = i + 1; while (j < parts.length && !known(parts.slice(i, j).join(" "))) j += 1; if (!known(parts.slice(i, j).join(" "))) j = i + 1; out.push(parts.slice(i, j).join(" ")); i = j; }
  return out;
}
/**
 * What a sentence says came off its figure ("$2,111 in the last 4 weeks, after $19 returned, against ..."): the figure is
 * checked with every return off, and this clause by itself, against what that customer (or everyone) gave back.
 */
const OFF = /,? after (\$[\d,]+) (?:returned|credited)\b/g;
function offRight(f, c, said) {
  const mine = (c.who && f.byWho.has(low(c.who)) ? f.mine(c.who) : c.code ? f.byId.get(c.code) ?? [] : f.rows).filter((r) => r.cents < 0), sums = [28, 84, 90, 112, 364, 365, 366, Infinity].map((n) => -add(mine.filter((r) => f.ago(r.when) < n).map((r) => r.cents)) / 100);
  for (const ls of [...Map.groupBy(mine, (r) => low(r.invoice)).values(), ...Map.groupBy(mine, (r) => low(r.code ?? r.what)).values()]) sums.push(-add(ls.map((r) => r.cents)) / 100);
  usd("given back", said, sums);
}
/** Each thing wrong with one text; c is what it is about, filled in as it is read. */
export function wrongIn(text, f, c = {}) {
  const out = [];
  for (const m of String(text).matchAll(OFF)) try { offRight(f, c, m[1]); } catch (err) { out.push({ says: m[0], why: err.message }); }
  for (const s of sentences(String(text).replace(OFF, ""))) {
    const hit = SAID.filter(([re]) => re.test(s));
    if (!hit.length) { if (/\d/.test(s)) out.push({ says: s, why: "nothing here works this out" }); continue; }
    const tries = hit.map(([re, check]) => { try { check(f, c, ...re.exec(s).slice(1)); return null; } catch (err) { return err instanceof Wrong ? err.message : `could not be worked out: ${err.message}`; } });
    if (!tries.includes(null)) out.push({ says: s, why: tries[0] });
  }
  return out;
}

/** What a row of a list is about, from its own name and the lines it opens to. */
function about(row, f, list) {
  const parts = String(row.who).split(" · "), c = { who: row.who };
  const supplier = f.bills.find((b) => low(b.supplier) === low(parts[0]));
  if (list.item) c.code = low(list.item);
  if (parts.length === 2 && f.byWho.has(low(parts[0]))) { c.who = parts[0]; c.code = f.items(parts[1], f.mine(parts[0]))[0]; c.no = parts[1]; }
  else if (parts.length === 2 && f.byWho.has(low(parts[1]))) { c.who = parts[1]; c.no = parts[0]; c.code = f.items(parts[0], f.mine(parts[1]))[0]; }
  else if (parts.length === 2 && f.bills.some((b) => low(b.supplier) === low(parts[1]))) { c.supplier = parts[1]; c.code = f.items(parts[0], f.rows)[0]; }
  else if (parts.length === 2 && supplier) { c.supplier = supplier.supplier; c.no = parts[1]; c.code = f.items(parts[1], f.bills)[0]; }
  else if (!f.byWho.has(low(row.who))) { c.code = f.items(row.who, f.rows)[0] ?? f.items(row.who, f.bills)[0]; c.no = row.who; }
  return c;
}
const inWords = (iso) => `${MONTHS[+iso.slice(5, 7) - 1]} ${+iso.slice(8)}, ${iso.slice(0, 4)}`;

/** Every wrong figure on one business's screens: [{ at, about, says, why }], and how many texts were read. */
export function readScreens(f) {
  const wrong = [], count = { first: 0, today: 0, lists: 0 };
  const see = (at, name, text, c) => { if (!text) return; count[at.split(" ")[0]] += 1; for (const w of wrongIn(text, f, c)) wrong.push({ at, about: name, ...w }); };
  const must = (at, name, what, fn) => { count[at.split(" ")[0]] += 1; try { fn(); } catch (err) { wrong.push({ at, about: name, says: what, why: err.message }); } };
  const asOf = f.end, inputs = f.inputs;

  for (const u of unseenOf({ inputs, asOf })) {
    const c = {}, at = `first ${u.key}`;
    see(at, u.title, u.title, c); see(at, u.title, u.fact, c);
    const p = u.pic;
    if (p) must(at, u.title, `picture ${JSON.stringify(p)}`, () => {
      if (p.item) holds(`the picture's item is the title's ("${p.item}")`, u.title.includes(p.item));
      if (p.form === "wait") { const ds = c.code ? boughtOn(f, c.who, c.code, true) : f.bought(c.who).map((o) => o.when); if (p.longest) longestOf(c.code ? yearGaps(f, c) : gapsFor(f, c.who), p.longest); else { same("usually every", p.usual, c.code ? mid(gapsIn(ds)) : usualGap(f, c.who)); paced(gapsFor(f, c.who, c.code), p.usual); } same("this time", p.since, f.ago(last(ds)), 0); }
      if (p.form === "apart") { const s = still(f, c.who, c.code); same("your cost", p.cost, pctOf(s.now, s.then)); same("their price", p.price, 0, 0); }
      if (p.form === "rise") { const bs = f.supplierBills(c.supplier, c.code); each("now", p.now / 100, one(last(bs))); each("was", p.then / 100, c.then); }
    });
    const [r] = u.rows; see(at, u.title, r.says, about(r, f, {}));
  }
  const bare = { ...inputs, setup: {}, own: [] }, first = readSaid({ rows: bare.rows, inputs: bare, ont: ontologyOf(bare) });
  // the one line under the map: how many lines, over which days, and the customers it names as the biggest
  must("first read", "what was read", first, () => {
    const rs = inputs.rows, days = rs.map((r) => r.when).sort(), [, lines, from, to, customers] = /^([\d,]+) invoice lines? read, (\w+ \d+, \d{4}) to (\w+ \d+, \d{4}): ([\d,]+) customers?/.exec(first) ?? [];
    holds("the first screen says it", pathOf({ setup: {}, inputs: bare }).map.includes(first.split(".")[0]));
    same("lines", N(lines), rs.length, 0);
    if (from !== `${inWords(days[0])}` || to !== inWords(f.end)) throw new Wrong(`from ${from} to ${to}`);
    same("customers", N(customers), new Set(f.allRows.map((r) => low(r.who))).size, 0);
  });

  for (const g of gapsOf({ inputs, all: true })) {
    const c = { names: g.kind === "cost_up" ? g.touches.map((t) => t.title) : undefined, who: g.on.thing === "customer" ? g.on.title : undefined }, at = `today ${g.kind}`;
    see(at, g.title, g.title, c); see(at, g.title, g.says, c); see(at, g.title, g.before, c);
    if (g.worth) see(at, g.title, `$${Math.round(g.worth).toLocaleString("en-US")} ${g.stake}`, c);
    for (const [label, said] of g.pic ?? []) must(at, g.title, `picture: ${label} ${said}`, () => {
      // the picture may only say again what its own sentence said, which was worked out above
      const n = N(String(said).replace(/ .*$/, "")); if (label.startsWith("By ") && g.kind !== "unpaid") return same(label, n, f.ago(c.code ? last(boughtOn(f, c.who, c.code, true)) : last(f.orders(c.who)).when), 0);
      holds(`${said} is in its sentence`, g.says.includes(String(said)));
    });
  }

  const top = [...f.byId].filter(([, ls]) => ls[0].code).sort((a, b) => b[1].length - a[1].length)[0][1][0].code;
  const lists = [...Object.keys(LIST_READINGS).map((k) => ({ reading: k })), ...Object.keys(MEASURES).map((k) => ({ measure: k, op: "over", value: -100, ...(MEASURES[k].needs === "item" ? { item: top } : {}) })),
    ...Object.entries(RECIPES).flatMap(([k, r]) => [{ recipe: k, inputs: r.inputs.item ? { item: top, ...(r.inputs.days?.required ? { days: 30 } : {}) } : {} }, ...(k === "late_invoices" ? [{ recipe: k, inputs: { by: "customer" } }] : [])])];
  for (const l of lists) {
    const name = l.recipe ?? l.measure ?? l.reading, { own, say } = readOwn({ name, asked: name, every: "day", ...l }, { rows: inputs.rows });
    if (!own) { if (!(l.value < 0)) wrong.push({ at: `lists ${name}`, about: name, says: "", why: `not a list: ${say}` }); continue; }
    for (const r of ownResult(own, inputs, asOf, { max: 100 }).rows ?? []) see(`lists ${name}`, r.who, r.says, about(r, f, { item: l.item ?? l.inputs?.item }));
  }
  return { wrong, count };
}

/**
 * What a tester once caught the first screen saying wrong, planted in one of the trades' own files: a screw that went from
 * $0.0345 to $0.0352 (kept as 3 and 4 cents, "up 33%"), pins the owner now buys from a dearer supplier ("Rush raised"),
 * one supplier under two names the owner joined, a cost kept only to the cent, and an invoice and a bill typed for a day
 * a month off ("everybody is late").
 */
export function planted() {
  const { inputs } = companyOf("metals"), end = last([...inputs.rows].sort(byDay)).when, on = (n) => new Date(Date.parse(end) - n * DAY).toISOString().slice(0, 10);
  const whos = [...new Set(inputs.rows.map((r) => r.who))].slice(0, 5), items = { "ZS-8": ["Zinc screws, no. 8", 0.05, 20000], "RV-3": ["Pop rivets, 3/16", 0.0525, 8000], "CP-1": ["Cotter pins, 1 in", 9, 10], "SH-2": ["Shim packs, brass", 6, 12], "EY-4": ["Eye hooks, small", 0.07, 5000] };
  const sold = [300, 240, 200, 160, 130, 100, 70, 40, 12, 0].flatMap((n, k) => whos.flatMap((who, w) => Object.entries(items).map(([code, [what, price, qty]]) => [`"${who}"`, on(n + (n ? w % 3 : 0)), `TB-${k}-${w}`, code, `"${what}"`, qty, price, (qty * price).toFixed(2)])));
  const ahead = [`"${whos[0]}"`, on(-28), "TB-AHEAD", "CP-1", `"${items["CP-1"][0]}"`, 10, 9, "90.00"];
  const cost = { "ZS-8": [["Acme Bolt", 200, 0.0345], ["Acme Bolt", 110, 0.0345], ["Acme Bolt", 20, 0.0352]], "RV-3": [["Acme Bolt", 200, 0.0345], ["Acme Bolt", 110, 0.0345], ["Acme Bolt", 50, 0.038], ["Acme Bolt", 9, 0.038]],
    "CP-1": [["Cheap Supply", 200, 3], ["Cheap Supply", 110, 3], ["Cheap Supply", 30, 3], ["Rush Supply", 8, 5]], "SH-2": [["Acme Bolt", 200, 3], ["Acme Bolt", 110, 3], ["Acme Fastening", 15, 3.3], ["Acme Fastening", -28, 9]], "EY-4": [["Acme Bolt", 200, 0.0445], ["Acme Bolt", 110, 0.0445], ["Acme Bolt", 15, 0.0452]] };
  const bought = Object.entries(cost).flatMap(([code, bs]) => bs.map(([who, n, each], i) => [who, on(n), `TB-${code}-${i}`, code, `"${items[code][0]}"`, items[code][2] * 4, each, (items[code][2] * 4 * each).toFixed(2)]));
  const rows = importInvoices(["Customer,Date,Invoice,Item Code,Item,Qty,Unit Price,Amount", ...[...sold, ahead].map((x) => x.join(","))].join("\n")).rows, bills = importBills(["Vendor,Date,Bill No,Item Code,Description,Quantity,Unit Cost,Amount", ...bought.map((x) => x.join(","))].join("\n")).rows;
  const from = (xs, add) => { const n = Math.max(...xs.map((r) => r.line)); return [...xs, ...add.map((r) => ({ ...r, line: n + r.line }))].sort(byDay); };
  return new Files("planted", { ...inputs, today: end, rows: from(inputs.rows, rows), bills: from(inputs.bills, bills.map(({ unitExact, ...b }) => (b.code === "EY-4" || unitExact == null ? b : { ...b, unitExact }))),
    setup: { ...inputs.setup, aliases: { ...inputs.setup?.aliases, supplier: { ...inputs.setup?.aliases?.supplier, "acme fastening": "ACME BOLT" } } } });
}

export function* businesses(seeds = [911, 912], days = [30, 100]) {
  for (const t of TRADES) yield new Files(t, companyOf(t).inputs);
  yield planted();
  for (const [k, c] of Object.entries(COMPANIES)) for (const seed of seeds) {
    const w = new World(c, { seed });
    for (const d of days) { w.advanceTo(d - 1); const x = w.files(d, "full"); yield new Files(`${k} ${seed} day ${d}`, { rows: importInvoices(x.invoices).rows, bills: importBills(x.bills).rows, setup: {}, own: [] }); }
  }
}
export { Files };

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const i = process.argv.indexOf("--seeds"), seeds = i > 0 ? process.argv[i + 1].split(",").map(Number) : undefined, all = [], total = { first: 0, today: 0, lists: 0 };
  for (const f of businesses(seeds)) { const { wrong, count } = readScreens(f); for (const k of Object.keys(total)) total[k] += count[k]; all.push(...wrong.map((w) => ({ in: f.name, ...w }))); console.log(`${f.name}: ${count.first + count.today + count.lists} texts read, ${wrong.length} wrong`); }
  console.log(`\n${total.first} on the first screen, ${total.today} on Today, ${total.lists} in lists: ${all.length} wrong`);
  for (const [k, l] of Map.groupBy(all, (w) => w.at)) { console.log(`\n${k}: ${l.length}`); for (const w of l.slice(0, process.argv.includes("--all") ? undefined : 4)) console.log(`  ${w.in}, ${w.about}: "${w.says}"\n     ${w.why}`); }
  process.exitCode = all.length ? 1 : 0;
}
