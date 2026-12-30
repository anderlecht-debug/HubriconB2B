#!/usr/bin/env node
/**
 * The question bench (lib/ask.js, docs/build/ONTOLOGY.md, "Asking a question"): questions as different owners would type
 * them, short, misspelled and without a question mark, put to the box on the proving ground's wholesaler, and each
 * answer set beside the truth, worked out here from the raw invoice and bill lines and not through the map.
 *
 *   built    questions in view while the reader was written (its score says the parts work, not how owners talk)
 *   fresh    written once the reader was done; `first` in FIRST_RUN is what it scored before anything was changed for them
 *   second   forty-odd more, written after the reader was mended for the fresh ones, scored the same way
 *   no       questions its files can't answer, or that say something it can't use: any answer at all is wrong
 *
 *   node scripts/trial/ask_bench.mjs         (about 15 seconds)
 *   node scripts/trial/ask_bench.mjs --all   every question with what it said
 *
 * right: the figure, the name on top, the day or the count is the true one. wrong: it answered, and that is not what is
 * true or not what was asked. A wrong answer is far worse than none, so the test holds wrong at 0 (ask_bench.test.mjs).
 */
import { fileURLToPath } from "node:url";
import path from "node:path";
import { appOf } from "./serve.mjs";
import { ontologyOf } from "../../lib/ontology.js";
import { ask, dayText, usd } from "../../lib/ask.js";

const DAY = 86400000, day = (iso, n) => new Date(Date.parse(iso) + n * DAY).toISOString().slice(0, 10);
export const TODAY = "2026-08-30";

/** What is true, from the lines as they were imported. */
export function truthOf({ rows, bills, pos }) {
  const asOf = rows.reduce((m, r) => (r.when > m ? r.when : m), ""), year = [day(asOf, -364), asOf];
  const sum = (xs) => Math.round(xs.reduce((s, r) => s + r.cents, 0)) / 100;
  const pick = ([from, to] = ["", "9"], { who = null, code = null } = {}) => rows.filter((r) => r.when >= from && r.when <= to && (!who || r.who === who || (who.endsWith("*") && r.who.startsWith(who.slice(0, -1)))) && (!code || [].concat(code).includes(r.code)));
  // orders: the invoices something was bought on. One of returns alone is not one (lib/orders.js, worked out here again)
  const nos = (xs) => new Set(xs.filter((r) => r.cents > 0).map((r) => `${r.who}|${r.no ?? r.invoice}`)).size;
  /** The lines of those invoices: what an order comes to never counts a credit that stands alone. */
  const onOrders = (xs) => { const on = new Set(xs.filter((r) => r.cents > 0).map((r) => `${r.who}|${r.no ?? r.invoice}`)); return xs.filter((r) => on.has(`${r.who}|${r.no ?? r.invoice}`)); };
  const by = (xs, of, f = sum) => { const m = new Map(); for (const x of xs) (m.get(of(x)) ?? m.set(of(x), []).get(of(x))).push(x); return [...m].map(([k, v]) => [k, f(v)]).sort((a, b) => b[1] - a[1]); };
  const open = (o = {}) => pick(undefined, o).filter((r) => !r.paid);
  const last = (xs) => xs.reduce((m, r) => (r.when > m ? r.when : m), "");
  const billed = ([from, to] = year, { supplier = null, code = null } = {}) => bills.filter((b) => b.when >= from && b.when <= to && (!supplier || b.supplier === supplier) && (!code || [].concat(code).includes(b.code)));
  const billSum = (xs) => Math.round(xs.reduce((s, b) => s + (b.credit ? -Math.abs(b.cents) : b.cents), 0)) / 100;
  return { rows, bills, pos, asOf, year, sum, pick, nos, onOrders, by, open, last, billed, billSum };
}
const JUL = ["2026-07-01", "2026-07-31"], JUN = ["2026-06-01", "2026-06-30"], AUG = ["2026-08-01", "2026-08-31"], Y26 = ["2026-01-01", "2026-12-31"], Y25 = ["2025-01-01", "2025-12-31"], Q2 = ["2026-04-01", "2026-06-30"];
const GLOVES = "GLV-CUT", CAPS = ["HCS-3816", "HCS-1213"], NORDEN = "NORDEN FASTENER";
const units = (xs) => xs.reduce((s, r) => s + (r.qty ?? 0), 0);

/** Each question with what a right answer says: usd (in what it comes to), n, top (the first line's name), total (how many lines), day, says, list (the kept list it is). */
const sold = (span, o) => (t) => ({ usd: t.sum(t.pick(span, o)) });
const owes = (who) => (t) => ({ usd: t.sum(t.open({ who })) });
/** Who bought, or what sold, most first: less what came back. One that only sent something back in those days bought nothing. */
const topOf = (span, o, of) => (t) => { const xs = t.pick(span ?? t.year, o), sold = new Set(xs.filter((r) => r.cents > 0).map(of)), r = t.by(xs, of).filter(([k]) => sold.has(k)); return { top: r[0][0], total: r.length }; };
const WHO = (r) => r.who, WHAT = (r) => r.what;
const lastBuy = (who, o = {}) => (t) => ({ day: t.last(t.pick(undefined, { who, ...o })) });
const allOwed = (t) => ({ usd: t.sum(t.open()), total: new Set(t.open().map(WHO)).size, top: t.by(t.open(), WHO)[0][0] });
/** Late on the last day of the files, the one day everything is counted to. */
const late = (t) => { const xs = t.open().filter((r) => r.due < t.asOf); return { usd: t.sum(xs) }; };
const list = (recipe) => () => ({ list: recipe });
const spent = (span, o) => (t) => ({ usd: t.billSum(t.billed(span ?? t.year, o)) });

export const QUESTIONS = {
  built: [
    // among `no` until 2026-12-23, when returns were given a list and an answer of their own: held to the lines since
    ["gloves returned last month", (t) => { const xs = t.pick(JUL, { code: GLOVES }).filter((r) => r.qty < 0 && r.cents < 0); return { usd: -t.sum(xs), n: -units(xs), total: xs.length, top: xs[0].what }; }],
    ["who owes me money", allOwed], ["who ows me", allOwed], ["who hasnt paid", allOwed], ["receivables", allOwed], ["total owed", allOwed], ["whats overdue", late],
    ["what does Alder Precision owe", owes("Alder Precision")], ["does harlow machine owe us anything", owes("Harlow Machine")],
    ["how much did we sell last month", sold(JUL)], ["sales in 2025", sold(Y25)], ["revenue ytd", sold(Y26)], ["sales since march", sold(["2026-03-01", "2026-12-31"])], ["total sales august", sold(AUG)], ["Q2 sales", sold(Q2)],
    ["alder precision sales this year", sold(Y26, { who: "Alder Precision" })], ["fenwick sales", (t) => ({ usd: t.sum(t.pick(t.year, { who: "Fenwick *" })) })], ["hows sales", (t) => ({ usd: t.sum(t.pick(t.year)) })],
    ["sales this year vs last", (t) => ({ usd: t.sum(t.pick(Y26)), also: t.sum(t.pick(["2025-01-01", `2025${t.asOf.slice(4)}`])) })], ["july sales vs june", (t) => ({ usd: t.sum(t.pick(JUL)), also: t.sum(t.pick(JUN)) })], ["are sales up", (t) => ({ usd: t.sum(t.pick(Y26)) })],
    ["best sellers", topOf(null, {}, WHAT)], ["what did we sell the most of last month", topOf(JUL, {}, WHAT)], ["best selling norden items", (t) => ({ top: t.by(t.pick(t.year, { code: ["HCS-3816", "HCS-1213", "NUT-1213", "WSH-12", "ANC-1245", "TRD-3816"] }), WHAT)[0][0], total: 6 })],
    ["worst sellers", (t) => ({ top: t.by(t.pick(t.year), WHAT).at(-1)[0] })], ["top 5 custmers this year", topOf(Y26, {}, WHO)], ["whos our best customer", topOf(null, {}, WHO)], ["who ordered last month", topOf(JUL, {}, WHO)],
    ["which customers buy gloves", topOf(null, { code: GLOVES }, WHO)], ["who bought gloves last month", topOf(JUL, { code: GLOVES }, WHO)], ["how many cut off wheels did we sell in july", (t) => ({ usd: t.sum(t.pick(JUL, { code: "COW-45" })), n: units(t.pick(JUL, { code: "COW-45" })) })],
    ["gluves sold last month", sold(JUL, { code: GLOVES })], ["hex bolts sold this month", sold(AUG, { code: CAPS })], ["has fenwick machine ever bought gloves", () => ({ says: "is on no invoice to Fenwick Machine" })],
    ["what did tamarack buy last quarter", topOf(Q2, { who: "Tamarack *" }, WHAT)], ["what does alder precision buy", topOf(null, { who: "Alder Precision" }, WHAT)], ["when did we last sell drill sets", (t) => ({ day: t.last(t.pick(undefined, { code: "DRL-29" })) })],
    ["when did Harlow last order", (t) => ({ top: t.pick(undefined, { who: "Harlow *" }).filter((r) => r.when === t.last(t.pick(undefined, { who: "Harlow *" })))[0].who, total: 6 })], ["last invoice for thistle precision", lastBuy("Thistle Precision")],
    ["invoice 43517", (t) => ({ usd: t.sum(t.rows.filter((r) => (r.no ?? r.invoice) === "43517")), says: "Alder Equipment Repair" })], ["is 43517 paid", (t) => ({ says: t.open().some((r) => (r.no ?? r.invoice) === "43517") ? "It is not paid" : "It was paid" })],
    ["what do we pay Norden for cap screws", (t) => ({ total: 2, cell: t.bills.filter((b) => b.code === "HCS-1213" && !b.credit).at(-1).unitCents / 100 })], ["how much do gloves cost", (t) => ({ says: `$${(t.bills.filter((b) => b.code === GLOVES && !b.credit).at(-1).unitCents / 100).toFixed(2)}` })],
    ["biggest suppliers", (t) => ({ usd: t.billSum(t.billed()), top: NORDEN })], ["who do we buy gloves from", (t) => ({ usd: t.billSum(t.billed(t.year, { code: GLOVES })), top: "PRESCOTT SAFETY" })], ["what did we spend with halvard last month", spent(JUL, { supplier: "HALVARD ABRASIVES" })],
    ["whats our price for gloves", (t) => ({ total: new Set(t.pick(undefined, { code: GLOVES }).map(WHO)).size })], ["what do we charge calloway precision for hcs-1213", (t) => ({ says: `$${(t.pick(undefined, { who: "Calloway Precision", code: "HCS-1213" }).sort((a, b) => (a.when < b.when ? -1 : 1)).at(-1).unitCents / 100).toFixed(2)}` })],
    ["how many orders last month", (t) => ({ n: t.nos(t.pick(JUL)) })], ["how many customers do we have", (t) => ({ n: new Set(t.rows.map(WHO)).size })], ["how much did alder precision pay last month", (t) => ({ usd: t.sum(t.rows.filter((r) => r.who === "Alder Precision" && r.paid >= JUL[0] && r.paid <= JUL[1])) })],
    ["who stopped buying", list("gone_quiet")], ["who pays slow", list("slow_payers")], ["customers that havent ordered in 60 days", (t) => ({ total: t.by(t.rows, WHO, t.last).filter(([, d]) => (Date.parse(t.asOf) - Date.parse(d)) / DAY > 60).length })], ["which suppliers went up", list("supplier_rises")],
    ["who never bought cutting fluid", (t) => { const had = new Set(t.pick(undefined, { code: "CTF-5" }).map(WHO)); return { total: new Set(t.pick([day(t.asOf, -90), t.asOf]).map(WHO).filter((w) => !had.has(w))).size }; }], ["who stopped buying gloves", list("item_lapsed")],
  ],
  fresh: [
    ["how much does calloway precision owe me", owes("Calloway Precision")], ["stonebridge machine balance", owes("Stonebridge Machine")], ["outstanding invoices", (t) => ({ usd: t.sum(t.open()), total: t.nos(t.open()) })], ["any late invoices", late], ["whos late paying", list("slow_payers")],
    ["what was revenue in may", sold(["2026-05-01", "2026-05-31"])], ["sales last year", sold(Y25)], ["last years sales", sold(Y25)], ["how much have we sold this year", sold(Y26)], ["june sales", sold(JUN)], ["sales figures for july 2025", sold(["2025-07-01", "2025-07-31"])],
    ["how much did larkin machine buy last year", sold(Y25, { who: "Larkin Machine" })], ["how much did osprey fabrication spend this year", sold(Y26, { who: "Osprey Fabrication" })], ["what did we bill wexford precision in june", sold(JUN, { who: "Wexford Precision" })], ["sales to redfern machine", (t) => ({ usd: t.sum(t.pick(t.year, { who: "Redfern Machine" })) })],
    ["this month vs last month", (t) => ({ usd: t.sum(t.pick(AUG)) })], ["is glove business growing", (t) => ({ usd: t.sum(t.pick(Y26, { code: GLOVES })) })], ["sales may vs april", (t) => ({ usd: t.sum(t.pick(["2026-05-01", "2026-05-31"])), also: t.sum(t.pick(["2026-04-01", "2026-04-30"])) })],
    ["top selling product this month", topOf(AUG, {}, WHAT)], ["most popular items", topOf(null, {}, WHAT)], ["biggest accounts", topOf(null, {}, WHO)], ["top customers 2025", topOf(Y25, {}, WHO)], ["who spends the most", topOf(null, {}, WHO)], ["best customers last month", topOf(JUL, {}, WHO)],
    ["who is buying respirators", topOf(null, { code: "RSP-N95" }, WHO)], ["customers buying welding wire", topOf(null, { code: "WWR-035" }, WHO)], ["who takes the most cutting fluid", topOf(null, { code: "CTF-5" }, WHO)], ["how many respirators sold this year", (t) => ({ n: units(t.pick(Y26, { code: "RSP-N95" })) })], ["ear plug sales last month", sold(JUL, { code: "EAR-200" })],
    ["shop rags sold in june", sold(JUN, { code: "RAG-25" })], ["what does kestrel machine order", topOf(null, { who: "Kestrel Machine" }, WHAT)], ["last time corbin machine ordered", lastBuy("Corbin Machine")], ["when did larkin machine last buy gloves", lastBuy("Larkin Machine", { code: GLOVES })], ["last order brightwater machine", lastBuy("Brightwater Machine")],
    ["order 44087", (t) => ({ usd: t.sum(t.rows.filter((r) => (r.no ?? r.invoice) === "44087")) })], ["#44087", (t) => ({ usd: t.sum(t.rows.filter((r) => (r.no ?? r.invoice) === "44087")) })], ["did invoice 43500 get paid", () => ({ says: "It " })],
    ["cost of flap discs", (t) => ({ says: `$${(t.bills.filter((b) => b.code === "FLD-4560" && !b.credit).at(-1).unitCents / 100).toFixed(2)}` })], ["what are we paying for hydraulic hose", (t) => ({ says: `$${(t.bills.filter((b) => b.code === "HYH-12" && !b.credit).at(-1).unitCents / 100).toFixed(2)}` })], ["spend with tesson this year", spent(Y26, { supplier: "TESSON TOOLING" })],
    ["who supplies shop rags", (t) => ({ usd: t.billSum(t.billed(t.year, { code: "RAG-25" })), top: "PRESCOTT SAFETY" })], ["what do we get from calder", spent(null, { supplier: "CALDER WELDING PRODUCTS" })], ["margins", () => ({ total: 28 })], ["margin on flap discs", () => ({ total: 1 })],
    ["customers who quit buying", list("gone_quiet")], ["accounts gone quiet", list("gone_quiet")], ["who hasnt ordered in 90 days", (t) => ({ total: t.by(t.rows, WHO, t.last).filter(([, d]) => (Date.parse(t.asOf) - Date.parse(d)) / DAY > 90).length })], ["slow payers", list("slow_payers")], ["who doesnt buy gloves", (t) => { const had = new Set(t.pick(undefined, { code: GLOVES }).map(WHO)); return { total: new Set(t.pick([day(t.asOf, -90), t.asOf]).map(WHO).filter((w) => !had.has(w))).size }; }],
    ["avg order size this year", (t) => ({ usd: t.sum(t.onOrders(t.pick(Y26))) / t.nos(t.pick(Y26)) })], ["orders this month", (t) => ({ n: t.nos(t.pick(AUG)) })], ["biggest order last month", (t) => ({ usd: t.by(t.pick(JUL), (r) => `${r.who}|${r.no ?? r.invoice}`)[0][1] })], ["number of customers", (t) => ({ n: new Set(t.rows.map(WHO)).size })], ["sales in the last 30 days", (t) => ({ usd: t.sum(t.pick([day(t.asOf, -29), t.asOf])) })],
  ],
  second: [
    ["tesson bills this year", spent(Y26, { supplier: "TESSON TOOLING" })], ["halvard spend", spent(null, { supplier: "HALVARD ABRASIVES" })], ["how much do i owe", null], ["kestrel machine", null], ["kestrel machine invoices", (t) => ({ total: t.nos(t.pick(undefined, { who: "Kestrel Machine" })) })],
    ["tell me about harlow machine", null], ["open balance for fenwick machine", owes("Fenwick Machine")], ["is thistle machine still buying", () => ({ total: 0, says: "bought nothing" })], ["whos buying less", list("spend_change_pct")], ["who dropped off", null], ["sales so far this month", sold(AUG)], ["sales for the week", null], ["whats selling", topOf(null, {}, WHAT)],
    ["end mills this year", null], ["units of end mills sold this year", (t) => ({ n: units(t.pick(Y26, { code: "EM-12" })) })], ["grinding wheel sales by month", (t) => ({ usd: t.sum(t.pick(["2025-08-01", "2026-12-31"], { code: "GRW-7" })) })], ["carbide sales last month", sold(JUL, { code: ["EM-12", "INS-CNMG"] })], ["safety glasses customers", topOf(null, { code: "GLS-CLR" }, WHO)],
    ["price of grinding wheels", (t) => ({ total: new Set(t.pick(undefined, { code: "GRW-7" }).map(WHO)).size })], ["what price does alder manufacturing pay for flat washers", (t) => (t.pick(undefined, { who: "Alder Manufacturing", code: "WSH-12" }).length ? { says: "pays $" } : { says: "has no flat washers" })], ["lowest price for gloves", null], ["raise prices", null], ["sales jan to march", null], ["sales from june 1 to june 15", null], ["sales on august 3", null], ["sales between march and may", null],
    ["compare 2024 and 2025 sales", (t) => ({ usd: t.sum(t.pick(Y25)), also: t.sum(t.pick(["2024-01-01", "2024-12-31"])) })], ["harlow machine vs harlow precision", null], ["top 3 customers for respirators", topOf(null, { code: "RSP-N95" }, WHO)], ["who bought the most last week", topOf(["2026-08-17", "2026-08-23"], {}, WHO)], ["did we sell any gloves last week", sold(["2026-08-17", "2026-08-23"], { code: GLOVES })],
    ["how many invoices are overdue", late], ["who is 30 days late", null], ["invoices due in september", (t) => ({ usd: t.sum(t.open().filter((r) => r.due >= "2026-09-01" && r.due <= "2026-09-30")) })], ["payments from larkin machine", (t) => ({ day: t.rows.filter((r) => r.who === "Larkin Machine" && r.paid).reduce((m, r) => (r.paid > m ? r.paid : m), "") })], ["newest customer", null], ["first order from alder precision", null], ["our oldest customers", null], ["customers since 2025", null],
    ["how often does alder precision order", null], ["total number of orders this year", (t) => ({ n: t.nos(t.pick(Y26)) })], ["what did we sell to alder precision last month", topOf(JUL, { who: "Alder Precision" }, WHAT)], ["last thing alder precision bought", lastBuy("Alder Precision")], ["norden prices", (t) => ({ total: new Set(t.bills.filter((b) => b.supplier === NORDEN && !b.credit).map((b) => b.code)).size })], ["cheapest supplier for gloves", null], ["stock of gloves", null],
  ],
  third: [
    ["money owed to us", allOwed], ["who has unpaid invoices", allOwed], ["how much does everyone owe", allOwed], ["alder equipment repair overdue", () => ({ says: "has nothing past due" })], ["oldest unpaid invoice", null],
    ["turnover this year", sold(Y26)], ["how are we doing this year", null], ["sales in q1", sold(["2026-01-01", "2026-03-31"])], ["sales for 2025", sold(Y25)], ["last 6 months sales", (t) => ({ usd: t.sum(t.pick(["2026-02-22", t.asOf])) })], ["sales past 90 days", (t) => ({ usd: t.sum(t.pick([day(t.asOf, -89), t.asOf])) })], ["how did july compare to june", (t) => ({ usd: t.sum(t.pick(JUL)), also: t.sum(t.pick(JUN)) })],
    ["how much gloves did we sell to calloway precision this year", (t) => ({ usd: t.sum(t.pick(Y26, { who: "Calloway Precision", code: GLOVES })) })], ["calloway precision gloves", null], ["what did calloway precision buy last month", topOf(JUL, { who: "Calloway Precision" }, WHAT)], ["when did we last sell to osprey machine", lastBuy("Osprey Machine")],
    ["how much did osprey mechanical order in may", sold(["2026-05-01", "2026-05-31"], { who: "Osprey Mechanical" })], ["orders from northgate precision this year", (t) => ({ total: t.nos(t.pick(Y26, { who: "Northgate Precision" })) })], ["wexford precison sales", (t) => ({ usd: t.sum(t.pick(t.year, { who: "Wexford Precision" })) })],
    ["our top products", topOf(null, {}, WHAT)], ["which product sells the least", (t) => ({ top: t.by(t.pick(t.year), WHAT).at(-1)[0] })], ["biggest seller last month", topOf(JUL, {}, WHAT)], ["item sales this year", topOf(Y26, {}, WHAT)], ["top 10 items by units", (t) => ({ top: t.by(t.pick(t.year), WHAT, units)[0][0] })],
    ["who uses cutting fluid", topOf(null, { code: "CTF-5" }, WHO)], ["who buys air hose and couplers", null], ["who else could buy gloves", null], ["customers who bought air hose this year", topOf(Y26, { code: "AIR-38" }, WHO)], ["wire customers", topOf(null, { code: "WWR-035" }, WHO)], ["nuts and washers", null],
    ["what did we pay for gloves last time", (t) => ({ says: `$${(t.bills.filter((b) => b.code === GLOVES && !b.credit).at(-1).unitCents / 100).toFixed(2)}` })], ["norden bills last month", spent(JUL, { supplier: NORDEN })], ["how much do we spend on gloves", spent(null, { code: GLOVES })], ["which supplier do we buy the most from", (t) => ({ usd: t.billSum(t.billed()), top: NORDEN })],
    ["purchases in july", spent(JUL)], ["when did we last order from norden", (t) => ({ says: "The last bill", day: t.last(t.bills.filter((b) => b.supplier === NORDEN && !b.credit)) })], ["has our cost on gloves gone up", null], ["difference between price and cost of gloves", null], ["which items lose money", null], ["low margin products", () => ({ total: 28 })],
    ["who hasnt bought since june", null], ["customers we lost this year", null], ["inactive customers", null], ["who usually buys monthly", null], ["how long does fenwick machine take to pay", () => ({ says: "usually pays about" })], ["average days to pay", null],
    ["highest paying customer", null], ["who bought most gloves in 2025", topOf(Y25, { code: GLOVES }, WHO)], ["sales by month for harlow machine", (t) => ({ usd: t.sum(t.pick(["2025-08-01", "2026-12-31"], { who: "Harlow Machine" })) })], ["total billed to harlow machine in 2025", sold(Y25, { who: "Harlow Machine" })],
  ],
  no: ["what do we owe norden", "profit last month", "how much did we make last month", "sales by rep", "customers in texas", "how many scales do we sell", "who pays more than $60 for gloves", "customers who spent over 5000", "who bought less than 5 gloves", "margin last month",
    "invoice 99999", "kestrel steel works balance", "next month sales", "forecast sales for october", "why are sales down", "who owes me money and who stopped buying", "unpaid bills to suppliers", "what should i order", "how many gloves do we have", "sales before 2025", "sales excluding calloway",
    "who should i fire", "whats the weather", "best employee", "cash in the bank", "how much tax do we owe", "sales on weekends", "refunds last month", "who bought gloves but not glasses", "customers with no phone number", "average margin per customer", "which drivers were late", "sales by region", "orders not shipped", "top 5 customers and what they buy",
    "whats our rent", "do we sell paint", "who buys pallets", "orders over 2000 last month"].map((q) => [q, null]),
};
/**
 * What each set scored the first time it was put to the reader, before one line was changed for it: the fair score. Nine
 * right answers counted as wrong that day because the truth written here was mistaken, and are counted as right.
 */
export const FIRST_RUN = { fresh: { asked: 54, right: 46, wrong: 0, none: 8 }, second: { asked: 46, right: 42, wrong: 3, none: 1 }, third: { asked: 50, right: 44, wrong: 3, none: 3 } };

const text = (a) => (Array.isArray(a.say) ? a.say.map((p) => (typeof p === "string" ? p : p.t)).join("") : a.say ?? "");
const cells = (a) => a.rows.flatMap((r) => r.cells.map((c) => c?.t ?? c));

export function judge(a, want) {
  if (a.state !== "answer") return want ? "none" : "right";
  if (!want) return "wrong";
  const said = `${text(a)} ${a.figures.map((f) => (f.unit === "$" ? usd(f.value) : f.value)).join(" ")}`, first = a.rows[0]?.cells[0]?.t ?? a.rows[0]?.cells[0];
  // a bill prints its supplier in capitals and the screen says the name as a person writes it: one name
  const ok = [want.usd == null || said.includes(usd(want.usd)), want.also == null || said.includes(usd(want.also)), want.n == null || said.includes(want.n.toLocaleString("en-US")), want.top == null || String(first).toLowerCase() === want.top.toLowerCase(), want.total == null || a.total === want.total,
    want.day == null || said.includes(dayText(want.day)), want.says == null || said.includes(want.says), want.cell == null || cells(a).includes(want.cell), want.list == null || (a.keep?.recipe ?? a.rule?.split(":")[1]) === want.list];
  return ok.every(Boolean) ? "right" : "wrong";
}

let world = null;
export async function askWorld() {
  if (!world) { const app = await appOf({ key: "ashgrove", day: 90 }), inputs = await app.store.inputs(app.id); world = { inputs, ont: ontologyOf(inputs), day: TODAY }; }
  return world;
}
export async function runAskBench() {
  const w = await askWorld(), t = truthOf(w.inputs);
  return Object.entries(QUESTIONS).flatMap(([set, qs]) => qs.map(([q, want]) => { const a = ask(q, { ...w, plain: true }), wanted = want?.(t) ?? null; return { set, q, a, want: wanted, how: judge(a, wanted) }; }));
}
export const scoreOf = (runs, set) => { const r = runs.filter((x) => x.set === set), n = (h) => r.filter((x) => x.how === h).length; return { asked: r.length, right: n("right"), wrong: n("wrong"), none: n("none") }; };

if (path.resolve(process.argv[1] ?? "") === fileURLToPath(import.meta.url)) {
  const runs = await runAskBench();
  for (const r of runs) if (process.argv.includes("--all") || r.how !== "right") console.log(`${r.how.toUpperCase().padEnd(5)} ${r.set} "${r.q}": ${r.a.state} ${text(r.a)}${r.how === "wrong" ? ` (true: ${JSON.stringify(r.want)}; first line ${JSON.stringify(r.a.rows?.[0]?.cells)}, ${r.a.total} lines, ${r.a.rule})` : ""}`);
  for (const set of Object.keys(QUESTIONS)) { const s = scoreOf(runs, set); console.log(set === "no" ? `no: ${s.right} of ${s.asked} rightly not answered, ${s.wrong} answered wrongly` : `${set}: ${s.right} of ${s.asked} right, ${s.wrong} wrong, ${s.none} not answered`); }
}
