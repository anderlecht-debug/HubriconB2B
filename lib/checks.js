/**
 * The checks: the money checks from the operations and pricing books Hagen chose (docs/offer/CHECKS.md
 * maps all forty), each run on the files Hubricon already reads: the bank statement, the invoices, and,
 * when the owner's AI passes it, the invoicing export with customer names. A check that needs a file or a
 * number the owner has not given says which, and runs nothing.
 *
 *   runChecks({ statement, invoices, customers, given })
 *     statement  lib/bank.js readStatement(...)      or null
 *     invoices   lib/bank.js readInvoices(...)       or null
 *     customers  { read: lib/money.js readCustomers(...), csv } or null (the export with names)
 *     given      { materials: ["PAYEE", ...], payroll: ["PAYEE", ...], leadJobs: { "PAYEE": jobs a month } }  optional
 *   -> { found, facts, quiet, cannot }
 *
 *   found   a finding with dollars: { id, idea, title, what, usd: { low, high, per }, estimate, from,
 *           lines, ask, grade, call } . `call` is set only when the finding can be graded on the owner's
 *           own later files; `grade` then says how. Ranked by the high end, a year for a year, a one-off once.
 *   facts   a number worth knowing with no dollars to win on its own (each job's share of fixed costs).
 *   quiet   a check that ran and found nothing, with what it looked for.
 *   cannot  a check that did not run, with the file or number it needs.
 *
 * Pure: no DOM, no storage, no network, so it runs in Node and in the owner's browser. Every figure names
 * its file's line numbers. An estimate says so. No figure here comes from the books: each check uses only
 * the book's idea, on the owner's own numbers.
 */
import * as bank from "./bank.js";
import { money } from "./start.js";

const MONTH_DAYS = 365.25 / 12;
const median = (xs) => {
  const s = [...xs].sort((a, b) => a - b);
  if (!s.length) return 0;
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : Math.round((s[m - 1] + s[m]) / 2);
};
const quantile = (xs, q) => {
  const s = [...xs].sort((a, b) => a - b);
  if (!s.length) return 0;
  const i = (s.length - 1) * q, lo = Math.floor(i), hi = Math.ceil(i);
  return Math.round(s[lo] + (s[hi] - s[lo]) * (i - lo));
};
const weekday = (iso) => new Date(`${iso}T00:00:00Z`).getUTCDay();
const yearOf = (cents, months) => Math.round((cents * 12) / Math.max(months, 1));
const plural = (k, one, many = `${one}s`) => `${k.toLocaleString("en-US")} ${k === 1 ? one : many}`;
/** An estimate is shown to the $10, never to the cent. */
const est = (cents) => Math.round(cents / 1000) * 1000;
/** "a, b and c" */
const and = (xs) => (xs.length < 2 ? xs.join("") : `${xs.slice(0, -1).join(", ")} and ${xs[xs.length - 1]}`);
/**
 * A figure from part of a year: from 3 months of file on, a year at the file's pace (an estimate); under that,
 * the file's own span only, since a few weeks say too little about a year.
 */
function atPace(cents, months) {
  if (months >= 3) return { usd: { low: 0, high: est(yearOf(cents, months)) / 100, per: "year" }, words: `about ${money(est(yearOf(cents, months)))} a year at this pace` };
  const weeks = Math.max(1, Math.round((months * MONTH_DAYS) / 7));
  return { usd: { low: 0, high: est(cents) / 100, per: "span", span: `in the file's ${plural(weeks, "week")}` }, words: `about ${money(est(cents))} in the file's ${plural(weeks, "week")} (too short a file to say a year)` };
}
// a share under a tenth of a percent keeps two places, so a real share never reads as 0.0%
const pct = (x) => (x > 0 && x < 0.001 ? `${(Math.round(x * 10000) / 100).toFixed(2)}%` : `${(Math.round(x * 1000) / 10).toFixed(1)}%`);
const MON = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const monthName = (ym) => `${MON[+ym.slice(5, 7) - 1]} ${ym.slice(0, 4)}`;
const dayName = (iso) => `${MON[+iso.slice(5, 7) - 1].slice(0, 3)} ${+iso.slice(8, 10)}, ${iso.slice(0, 4)}`;

/** The idea each check uses, and where it is from. */
export const IDEAS = {
  double_paid: "Three-way match: pay a bill once (Joseph Wells, Occupational Fraud and Abuse, 1997)",
  overhead_per_job: "Spread fixed costs over the work they carry (A. Hamilton Church, The Proper Distribution of Expense Burden, 1908; Kaplan and Anderson, Time-Driven Activity-Based Costing, 2007)",
  one_price: "One set price per job, not a new number each time (Jonathan Stark, Hourly Billing Is Nuts, 2018; Dunn and Baker, The Firm of the Future, 2003)",
  weekend_price: "Charge for urgency (Alan Weiss, Value-Based Fees, 2008)",
  credits_given: "Find what money is given away, and why (Jack Stack, The Great Game of Business, 1992; Sam Carpenter, Work the System, 2008)",
  payroll_per_dollar: "Gross profit per payroll dollar, month by month (Greg Crabtree, Simple Numbers, Straight Talk, Big Profits!, 2011)",
  lead_cost: "What a customer costs to win, against what the first job brings (Alex Hormozi, $100M Money Models, 2025)",
  slow_months: "Sell the idle months (Jay Abraham, Getting Everything You Can Out of All You've Got, 2000)",
  best_customers: "Find the customers who carry the business (Mike Michalowicz, The Pumpkin Plan, 2012; Kaplan and Cooper, Cost and Effect, 1998)",
  repeat_customers: "Turn customers who come back on their own into a standing visit (John Warrillow, The Automatic Customer, 2015)",
  slow_payers: "Credit terms by how each customer pays (Theodore Beckman, Credits and Collections in Theory and Practice, 1924)",
  bills_rose: "Ask about every bill that went up before it is paid again (the bank reading Hubricon runs on every statement)",
  two_tools: "Pay for one tool for each job the business needs done (the bank reading Hubricon runs on every statement)",
};
export const TITLES = {
  double_paid: "Paid twice", overhead_per_job: "What each job carries before parts and labor", one_price: "One price per job",
  weekend_price: "Weekend jobs at the weekday price", credits_given: "Credits given away", payroll_per_dollar: "What each payroll dollar brings",
  lead_cost: "What the lead services cost", slow_months: "The slow months", best_customers: "The customers who carry the business",
  repeat_customers: "Customers who come back on their own", slow_payers: "Customers who pay late every time", bills_rose: "Bills that rose", two_tools: "Paying for two of one tool",
};

// ------------------------------------------------------------------ bank --
/** Payees that sell parts and materials to the trades; the owner's AI can name others (given.materials). */
export const SUPPLIER = /\b(?:SUPPLY|SUPPLIES|SUPPLIER|SUPP|SUPPL|SUPPLS|DIST|DISTRIBUT\w*|WHSL|WHOLESALE|WHOLESALERS?|FERGUSON|JOHNSTONE|WATSCO|GEMAIRE|CARRIER ENTERPRISE|BAKER DISTRIB\w*|UNITED REFRIGERATION|RE MICHEL|WINSUPPLY|WINNELSON|GRAINGER|HOME DEPOT|HOMEDEPOT|LOWES|LOWE S|MENARDS|GRAYBAR|LUMBER|PARTS|CED|CONSOLIDATED ELEC\w*|REXEL|CRESCENT ELEC\w*|MAYER ELEC\w*|BORDER STATES|WESCO|CITY ELECTRIC|KIRBY RISK|VAN METER|ELLIOTT ELEC\w*|SUMMIT ELEC\w*|PLATT ELEC\w*|STATE ELECTRIC|HAJOCA|MORRISON SUPPLY|HUGHES SUPPLY|MURRAY SUPPLY|FW WEBB|F W WEBB|LOCKE SUPPLY|SHEARER|LENNOX|TRANE SUPPLY|GOODMAN|US AIR ?CONDITIONING|CLOPAY|AMARR|WAYNE DALTON|CHAMBERLAIN|LIFTMASTER|DDM|DOOR DISTRIBUTORS|TARGET SPECIALTY|UNIVAR|VESERIS|BWI|SITEONE|SITE ONE|EWING|JOHN DEERE LANDSCAPES|HORIZON DISTRIBUTION|LESLIE S|LESLIES|SCP|POOLCORP|HERITAGE POOL|POOL ELECTRICAL|NURSERY|HELENA|LIVING EARTH|LESCO|PENNINGTON|SCOTTS|POOL SUPPLY|SHERWIN\w*|SHERWIN WILLIAMS|BENJAMIN MOORE|PPG|KELLY MOORE|DUNN EDWARDS|BEHR|ABC SUPPLY|BEACON|SRS DISTRIBUTION|ALLIED BUILDING|TEXAS AIR SYSTEMS)\b/;
/** Lead services and ad platforms, as banks print them. */
export const LEADS = /\b(?:ANGI|ANGIES|ANGI LEADS|HOMEADVISOR|HOME ADVISOR|THUMBTACK|YELP|GOOGLE ?\*? ?ADS|GOOGLE ADWORDS|ADWORDS|GOOGLE LSA|LOCAL SERVICES|NEXTDOOR|FACEBK|FACEBOOK ADS|META ADS|PORCH|NETWORX|BARK COM|HOUZZ|ELOCAL|SERVICE DIRECT|MODERNIZE)\b/;
/** Ad platforms whose bank line keys to the company alone: "GOOGLE *ADS4417735561" is keyed as Google. */
const LEAD_LINE = /GOOGLE ?\*? ?ADS|GOOGLE ADWORDS|FACEBK|META ?\*? ?ADS|YELP ?\*? ?ADS/;
export const isLead = (r) => LEADS.test(r.key) || LEAD_LINE.test(String(r.description ?? "").toUpperCase());
/** Taxes paid to a government: they move with sales and profit, so they are never a fixed cost. */
export const TAXES = /\b(?:IRS|EFTPS|USATAXPYMT|US TREASURY|COMPTROLLER|DEPT OF REVENUE|DEPARTMENT OF REVENUE|FRANCHISE TAX|SALES TAX|TAX PAYMENT|TAX PMT|STATE TAX|TAXATION|WORKFORCE COMMISSION|WORKFORCE COMM|TWC|UNEMPLOYMENT|SUTA|FUTA|EDD)\b/;
/** A payment to a person by Zelle, Venmo, Cash App or cheque. On a schedule, most often a tech's pay outside a payroll service. */
export const PERSON_PAY = /^(?:ZELLE|VENMO|CASH ?APP|CHECK|CHK|CHEQUE)\b/;
/** Lenders: two truck notes of the same amount are two loans, never one bill paid twice. */
const LENDER = /\b(?:FORD MOTOR CREDIT|AUTO DEBIT|AUTO LOAN PMT|ONDECK|ON DECK|BLUEVINE|KABBAGE|FUNDBOX|CREDIBLY|LENDIO|NATIONAL FUNDING|LIBERTAS|RAPID FINANCE|FORWARD FINANCING|CAN CAPITAL|WORKING CAPITAL|SHOPIFY CAPITAL|SQUARE CAPITAL|CAPITAL PMT|CAPITAL PAYMENT|FORD CREDIT|ALLY|GM FINANCIAL|TOYOTA|HONDA|NISSAN|CHASE AUTO|AUTO PYMT|AUTO PMT|AUTO LOAN|LOAN|LN PMT|NAVITAS|BALBOA|DE LAGE|DLL|ENGS|MERCEDES|DAIMLER|KUBOTA|DEERE)\b/;
/** A truck or equipment note: the cost of the trucks, carried by the work like rent. */
const VEHICLE = /\b(?:FORD CREDIT|FORD MOTOR CREDIT|ALLY|GM FINANCIAL|TOYOTA|HONDA|NISSAN|CHASE AUTO|AUTO PYMT|AUTO PMT|AUTO LOAN|KUBOTA|DEERE|CAT FINANCIAL|NAVITAS|BALBOA|DE LAGE|DLL|ENGS|MERCEDES|DAIMLER|TRUCK|VAN|EQUIPMENT|LEASE)\b/;
const FUEL_CARD = /\b(?:WEX|FLEETCOR|FUELMAN|FLEET ?CARD)\b/;
/** A city, county or state: two permits of the same fee are two jobs. */
export const GOVERNMENT = /\b(?:CITY OF|COUNTY|PERMITS?|STATE OF|TOWN OF|VILLAGE OF|INSPECTIONS?|DEPT OF|DEPARTMENT OF)\b/;
/** The payee's own account number on an ACH line ("ID:XXXXX04471"): two numbers, two accounts. */
const accountId = (r) => (String(r.description ?? "").toUpperCase().match(/\bID:?\s*[X*]{2,}\d{3,}/) ?? [""])[0].replace(/\s/g, "");

/**
 * The same payee, the same amount to the cent, twice within 5 days, when that amount is not one it pays
 * on a schedule. Small and round amounts (a $50 fill-up) are left out: they repeat honestly.
 */
export const DOUBLE_RULE = "The same named payee (a trace code or a cut-off name never splits one) and the same amount to the cent, twice within 5 days (within 20 days for $1,000 or more) (a supply house: from $250, the same day under $500), when the statement shows that amount at most three times, or more often on a regular cycle of 20 days or longer (a monthly bill charged twice in one cycle), and no credit of that amount from that payee came back within 30 days. Payroll, loans and lenders, lead services (they bill per lead), cities and counties (a permit per job), fuel, card fees, moves between the owner's own accounts, cheques, cash and transfers with no payee's name, amounts under $25, round amounts under $100, and two payments that name two different account numbers at the payee are left out.";
/** A payee key that names no one: two cheques, two Zelles or two ATM withdrawals are different payments. */
export const NAMELESS = /^(?:CHECK|CHK|CHEQUE|CHECK PAID|CHECK CARD|DEBIT|DEBIT CARD|POS|PURCHASE|ZELLE|ZELLE PAYMENT|VENMO|CASH APP|CASHAPP|ATM|ATM WITHDRAWAL|WITHDRAWAL|CASH|WIRE|WIRE OUT|TRANSFER|ONLINE TRANSFER|ACH|ACH DEBIT|BILL PAY|BILLPAY|ONLINE PAYMENT|PAYMENT|MOBILE PAYMENT|EXTERNAL WITHDRAWAL|NO DESCRIPTION)?$/;
function doublePaid(read, given = {}) {
  // a payee the owner put in a group (a loan, a fixed bill, wages, their draw) is never a payment made twice
  const out = read.rows.filter((r) => r.cents < 0 && !r.transfer && !r.payroll && !r.financing && !r.fuel && !r.cardFee && !NAMELESS.test(String(r.key).trim())
    && !LENDER.test(r.key) && !LENDER.test(String(r.description ?? "").toUpperCase())
    // a lead service bills per lead at set prices, and a city bills a permit per job: the same amount twice is two of them
    && !isLead(r) && !GOVERNMENT.test(r.key) && !GOVERNMENT.test(String(r.description ?? "").toUpperCase())
    // the owner paying themself twice loses nothing
    && !toHolder(r.key, given.holder ?? holderOf(read)));
  const back = read.rows.filter((r) => r.cents > 0);
  const groups = new Map();
  for (const r of out) {
    const k = `${r.key}|${r.cents}`;
    if (!groups.has(k)) groups.set(k, []);
    groups.get(k).push(r);
  }
  const found = [];
  for (const g of groups.values()) {
    if (g.length < 2) continue;
    const c = -g[0].cents;
    // an amount paid more than three times is a regular bill: only two charges inside one of its cycles count
    const gaps = g.slice(1).map((r, i) => bank.dayOf(r.date) - bank.dayOf(g[i].date));
    // a steady cycle: most gaps within a quarter of the usual one. A supply house's repeat orders are never a cycle
    const long = gaps.filter((x) => x > 5), cycle = g.length > 3 ? median(long) : null;
    const steady = cycle >= 20 && long.filter((x) => Math.abs(x - cycle) <= cycle / 4).length >= (long.length * 2) / 3;
    // a round amount under $100 is most often two like purchases; on a steady monthly cycle it is a subscription,
    // and two inside one cycle are one charged twice
    if (c < 2500 || (c % 100 === 0 && c < 10000 && !(g.length > 3 && steady))) continue;
    if (g.length > 3 && (!steady || SUPPLIER.test(g[0].key))) continue;
    // three or more on one even gap of a week or more (a draw or a wage every two weeks) are a cycle, never a payment
    // made twice, however short the file
    const even = g.length >= 3 && Math.min(...gaps) >= 6 && Math.max(...gaps) - Math.min(...gaps) <= 3;
    if (even) continue;
    // a supply house sells the same small part twice in a week honestly: under $250 never counts, under $500 only the
    // same day, from $500 within 5 days like any payee
    const supply = SUPPLIER.test(g[0].key);
    if (supply && c < 25000) continue;
    // a person or crew paid by Zelle or cheque four times or more is paid per job: two like jobs pay the same; only the
    // same day counts. So is a set price in whole $25s under $1,000 (a dumpster, an inspection) to a payee paid often
    const paidTimes = out.filter((r) => r.key === g[0].key).length;
    const perJob = (PERSON_PAY.test(g[0].key) && paidTimes >= 4) || (c < 100000 && c % 2500 === 0 && paidTimes >= 2 && !supply);
    // a person paid the same twice, 10 to 16 days apart, is paid twice a month (a draw on the 1st and 15th, a wage):
    // on a file too short to show the cycle, never a payment made twice
    const twiceMonthly = PERSON_PAY.test(g[0].key) && g.length === 2 && read.days < 60 && (() => { const d = bank.dayOf(g[1].date) - bank.dayOf(g[0].date); return d >= 10 && d <= 16; })();
    if (twiceMonthly) continue;
    // the same amount on the same day in two or more cycles is a set of like bills (three truck notes), never one bill
    // paid twice
    const sameDay = new Map();
    for (const r of g) sameDay.set(r.date, (sameDay.get(r.date) ?? 0) + 1);
    if ([...sameDay.values()].filter((k) => k >= 2).length >= 2) continue;
    // a statement of $1,000 or more paid twice is often paid again weeks later (a bill-pay copy beside an ACH copy):
    // within 20 days (under a month, so a monthly bill never reads as paid twice) for such an amount seen at most three times; within 5 days for anything else
    const near = perJob || (supply && c < 50000) ? 0 : c >= 100000 && g.length <= 3 ? 20 : 5;
    for (let i = 1; i < g.length; i++) {
      const gap = bank.dayOf(g[i].date) - bank.dayOf(g[i - 1].date);
      if (gap > near) continue;
      const a = g[i - 1], b = g[i];
      // two account numbers at the payee (two vans with one lender), unless its lines show the field is a reference
      // that changes every time: three or more lines, never the same twice
      const ids = out.filter((r) => r.key === a.key).map(accountId).filter(Boolean);
      const traceOnly = ids.length >= 3 && new Set(ids).size === ids.length;
      if (!traceOnly && accountId(a) && accountId(b) && accountId(a) !== accountId(b)) continue;
      // already sent back: a credit of the same amount from the same payee within 30 days
      // already sent back: a credit of the same amount from the same company within 30 days, under any of its names
      const first = a.key.split(" ")[0];
      if (back.some((r) => r.cents === c && (r.key === a.key || r.key.split(" ")[0] === first || String(r.description ?? "").toUpperCase().includes(first)) && bank.dayOf(r.date) >= bank.dayOf(a.date) && bank.dayOf(r.date) - bank.dayOf(b.date) <= 30)) break;
      found.push({
        id: "double_paid", payee: a.payee, cents: c,
        what: `${a.payee}: ${money(c)} on ${dayName(a.date)} and ${money(c)} again on ${dayName(b.date)}${gap === 0 ? ", the same day" : `, ${plural(gap, "day")} apart`}.`,
        usd: { low: 0, high: c / 100, per: "once" }, estimate: false, from: "your bank statement", lines: [a.line, b.line],
        ask: `Ask ${a.payee} whether these two paid one bill twice; two purchases of the same thing a day or two apart look the same on a statement, and so does a pending charge beside its posted copy. If one bill was paid twice, ask for the ${money(c)} back as a credit or a refund.`,
        call: { kind: "cost", grade: "direct", on: `your next statement: ${money(c)} back from ${a.payee}, as a refund or a credit` },
      });
      break;
    }
  }
  return found.sort((x, y) => y.cents - x.cents);
}

/** Money in that is earned: not a move from the owner's own accounts and not a loan landing. */
export const earnedIn = (r) => r.cents > 0 && !r.transfer && (r.asIn ? r.asIn === "earned"
  : !r.financing && !/\b(?:LOAN|ADVANCE|CAPITAL)\b/.test(r.key) && !LENDER_IN.test(r.key) && !LENDER_IN.test(String(r.description ?? "").toUpperCase()) && !notWork(r));
/** Money a lender pays in: a line of credit drawn, an advance, a loan landing. */
const LENDER_IN = /\b(?:LOC|LOC DRAW|DRAW|LINE OF CREDIT|LOAN|ADVANCE|ONDECK|ON DECK|BLUEVINE|KABBAGE|FUNDBOX|CREDIBLY|LENDIO|NATIONAL FUNDING|LIBERTAS|SBA|EIDL)\b/;
/** A deposit that came back unpaid: it is taken off what was earned. */
export const RETURNED = /\b(?:NSF|RETURNED ITEM|RETURN ITEM|RETURNED DEPOSIT\w*(?: ITEM)?|DEPOSITED ITEM RETURNED|DEP ITEM RET\w*|RETURNED CHECK|RETURNED CHEQUE|CHARGEBACK|CHGBK|CHBK)\b/;
/** Insurers: a roofer or a restoration shop is paid by them for the work, again and again. */
const INSURER = /\b(?:ALLSTATE|STATE FARM|FARMERS|USAA|TRAVELERS|LIBERTY MUTUAL|NATIONWIDE|GEICO|AMERICAN FAMILY|CHUBB|ERIE|SAFECO|MERCURY|KEMPER|AMICA|METLIFE|HOMESITE|ASSURANT|CITIZENS|UNITED PROPERTY|UNIVERSAL PROPERTY|HOMEOWNERS OF AMERICA)\b/;
/**
 * The statement ready for the checks: the owner's word on money in (reclassify as earned, loan or other), an insurer
 * that pays again and again read as paying for work, and a bounced deposit marked to be taken off what was earned.
 */
export function prepare(read, given = {}) {
  if (!read || read._prepared) return read;
  given = { ...given, holder: given.holder ?? holderOf(read) };
  const say = (list, r) => (list ?? []).some((g) => r.key.includes(String(g).toUpperCase()) || String(r.description ?? "").toUpperCase().includes(String(g).toUpperCase()));
  const insurerPays = new Map();
  for (const r of read.rows) if (r.cents > 0 && !r.transfer && (INSURER.test(r.key) || INSURER.test(String(r.description ?? "").toUpperCase()))) insurerPays.set(r.key, (insurerPays.get(r.key) ?? 0) + 1);
  const rows = read.rows.map((r) => {
    if (r.cents > 0) {
      if (say(given.earned, r)) return { ...r, asIn: "earned" };
      // the account holder's own money in (a Zelle from themself) is a move between their accounts, never earned
      if (toHolder(r.key, given.holder)) return { ...r, asIn: "moved" };
      if (say(given.loans, r)) return { ...r, asIn: "loan_in" };
      if (say(given.notWorkIn, r)) return { ...r, asIn: "not_work" };
      if ((insurerPays.get(r.key) ?? 0) >= 3) return { ...r, asIn: "earned", insurer: true };
      return r;
    }
    return RETURNED.test(r.key) || RETURNED.test(String(r.description ?? "").toUpperCase()) ? { ...r, returned: true } : r;
  });
  return { ...read, rows, _prepared: true };
}
/** Money in that is not paid for work: an insurance claim, a rebate, a tax refund. */
const NOT_WORK = /\b(?:CLAIMS?|CLAIM PMT|REBATES?|TAX REF\w*|IRS TREAS|TREAS 310|INS PMT|INSURANCE PMT|REFUNDS?|REVERSAL|RETURN|RETURNED)\b/;
const notWork = (r) => (r.asIn ? r.asIn === "not_work" : NOT_WORK.test(r.key) || NOT_WORK.test(String(r.description ?? "").toUpperCase()));
/** A parts or materials supplier: the built-in list, and any the owner names besides (never instead). */
const isMaterial = (r, given) => SUPPLIER.test(r.key) || (given ?? []).some((g) => r.key.includes(String(g).toUpperCase()) || String(r.description ?? "").toUpperCase().includes(String(g).toUpperCase()));

/**
 * A series of payments spread over the days each one covers: a payment covers the days since the one before
 * it (the first, the usual gap), so a month with three biweekly payroll runs, or five weekly card payouts,
 * is not read as a month that paid or earned more. -> Map(month -> { cents, lines })
 */
function spread(payments, fileLast = null) {
  const byDate = new Map();
  for (const r of payments) {
    const x = byDate.get(r.date) || { date: r.date, cents: 0, lines: [] };
    x.cents += Math.abs(r.cents); x.lines.push(r.line);
    byDate.set(r.date, x);
  }
  const list = [...byDate.values()].sort((a, b) => (a.date < b.date ? -1 : 1));
  const gaps = list.slice(1).map((x, i) => bank.dayOf(x.date) - bank.dayOf(list[i].date));
  const usual = gaps.length ? median(gaps) : 30;
  const out = new Map();
  // the days the series speaks for: from the first payment's span to the last payment
  out.coveredFrom = list.length ? bank.dayOf(list[0].date) - Math.max(1, usual) + 1 : null;
  out.coveredTo = list.length ? bank.dayOf(list[list.length - 1].date) : null;
  list.forEach((x, i) => {
    const span = Math.max(1, i ? gaps[i - 1] : usual);
    const end = bank.dayOf(x.date);
    for (let d = end - span + 1; d <= end; d++) {
      const ym = new Date(d * 86400000).toISOString().slice(0, 7);
      const m = out.get(ym) || { cents: 0, lines: new Set() };
      m.cents += x.cents / span;
      for (const l of x.lines) m.lines.add(l);
      out.set(ym, m);
    }
  });
  // a series still paying at the file's end: the days after its last payment are paid in the next one, at the same
  // rate (an estimate, like every spread figure), up to one usual gap and never past the file's end
  if (fileLast && list.length) {
    const last = list[list.length - 1], lastDay = bank.dayOf(last.date), span = Math.max(1, gaps.length ? gaps[gaps.length - 1] : usual);
    const tail = Math.min(bank.dayOf(fileLast), lastDay + Math.max(1, usual) - 1);
    for (let d = lastDay + 1; d <= tail; d++) {
      const ym = new Date(d * 86400000).toISOString().slice(0, 7);
      const m = out.get(ym) || { cents: 0, lines: new Set() };
      m.cents += last.cents / span;
      for (const l of last.lines) m.lines.add(l);
      out.set(ym, m);
    }
    out.coveredTo = Math.max(out.coveredTo, tail);
  }
  return out;
}
const addInto = (total, part) => {
  for (const [k, v] of part) {
    const m = total.get(k) || { cents: 0, lines: new Set() };
    m.cents += v.cents;
    for (const l of v.lines) m.lines.add(l);
    total.set(k, m);
  }
  return total;
};
const settled = (m) => Object.assign(new Map([...m].map(([k, v]) => [k, { cents: Math.round(v.cents), lines: [...v.lines] }])), { coveredFrom: m.coveredFrom ?? null, coveredTo: m.coveredTo ?? null });

/** A payroll line that is a run: not a payroll service's fee, and not a tax deposit to the IRS or the state. */
const isRun = (r) => r.cents < 0 && !r.transfer && r.payroll && (r.payrollTax || (!TAXES.test(r.key) && !TAXES.test(String(r.description ?? "").toUpperCase()))) && !/\bFEES?\b/.test(r.key) && !/\bFEES?\b|DES:\s*FEE/.test(String(r.description ?? "").toUpperCase());
/**
 * Payroll as earned: each payroll payee's runs, spread over the days since that payee's run before, so a payroll
 * service's monthly fee or a second payee's day never shortens a run's span. A fee (a line under a tenth of the
 * payee's middle line, or a payee named a fee) and a tax deposit to the IRS or the state are not runs.
 */
function payrollEarned(read) {
  const by = new Map();
  for (const r of read.rows) {
    if (!isRun(r)) continue;
    const k = r.payKey ?? r.key;
    if (!by.has(k)) by.set(k, []);
    by.get(k).push(r);
  }
  const total = new Map();
  const end = bank.dayOf(read.last);
  let from = null, to = null;
  for (const rows of by.values()) {
    const mid = median(rows.map((r) => -r.cents));
    const runs = rows.filter((r) => -r.cents > mid * 0.1);
    if (!runs.length) continue;
    const sp = spread(runs, read.last);
    addInto(total, sp);
    // a payee still paid at the statement's end limits the months that can be read whole
    // a payee hired since (a seasonal crew) was simply not paid before: the months are covered from the earliest payee on
    if (end - sp.coveredTo <= 20) { to = to == null ? sp.coveredTo : Math.min(to, sp.coveredTo); from = from == null ? sp.coveredFrom : Math.min(from, sp.coveredFrom); }
  }
  total.coveredFrom = from; total.coveredTo = to;
  return settled(total);
}

/**
 * Money earned in, as earned: a card processor's payouts (4 or more, a usual gap of 16 days or less) are spread
 * over the days each covers; any other deposit (a cheque deposit, a financing company's funding) counts on the
 * day it lands, since it pays for the work it names, not for the days before it.
 */
function earnedByMonth(read) {
  const by = new Map();
  const all = read.rows.filter(earnedIn);
  for (const r of all) {
    if (!by.has(r.key)) by.set(r.key, []);
    by.get(r.key).push(r);
  }
  // an insurance claim, a rebate or a refund is never earned, and is named. A deposit far bigger than its payer's usual
  // stays in (a batch of customers' cheques looks the same as a truck sold) and is named, so the owner can say which
  const oneOffs = read.rows.filter((r) => r.cents >= 100000 && !r.transfer && notWork(r));
  const big = [];
  for (const rows of by.values()) {
    if (rows[0].processor) continue;
    const own = median(rows.map((r) => r.cents));
    big.push(...rows.filter((r) => r.cents >= 500000 && r.cents >= own * 3));
  }
  const total = new Map();
  const end = bank.dayOf(read.last);
  let from = null, to = null;
  for (const rows of by.values()) {
    const dates = [...new Set(rows.map((r) => r.date))].sort();
    const gaps = dates.slice(1).map((d, i) => bank.dayOf(d) - bank.dayOf(dates[i]));
    if (rows[0].processor && dates.length >= 4 && median(gaps) <= 16) {
      const sp = spread(rows, read.last);
      addInto(total, sp);
      // a payer still paying at the statement's end limits the months that can be read whole
      if (end - sp.coveredTo <= 20) { to = to == null ? sp.coveredTo : Math.min(to, sp.coveredTo); from = from == null ? sp.coveredFrom : Math.max(from, sp.coveredFrom); }
    } else addInto(total, lump(rows));
  }
  // a deposit that came back unpaid is taken off what was earned, on the day it came back
  addInto(total, lump(read.rows.filter((r) => r.returned && r.cents < 0)));
  total.coveredFrom = from; total.coveredTo = to;
  return Object.assign(settled(total), { oneOffs, big: big.sort((x, y) => y.cents - x.cents) });
}
function lump(rows) {
  const out = new Map();
  for (const r of rows) {
    const ym = r.date.slice(0, 7);
    const m = out.get(ym) || { cents: 0, lines: new Set() };
    m.cents += r.cents; m.lines.add(r.line);
    out.set(ym, m);
  }
  return out;
}

/** Each whole month on the statement: money earned in and payroll as earned, materials as bought, with the lines. */
function monthsOf(read, given, skip = new Set()) {
  const months = new Map();
  const whole = new Set(wholeMonthsOf(read));
  const pay = payrollEarned(read);
  const earned = earnedByMonth(read);
  // a month the spread series do not cover end to end is left out: its share of the next payment is not on the statement
  const from = Math.max(...[pay.coveredFrom, earned.coveredFrom].filter((x) => x != null), -Infinity);
  const to = Math.min(...[pay.coveredTo, earned.coveredTo].filter((x) => x != null), Infinity);
  for (const ym of [...whole]) {
    const y = +ym.slice(0, 4), m = +ym.slice(5, 7);
    // two days of grace at the start, as for a whole month: a first daily payout on the 2nd still opens its month
    if (bank.dayOf(`${ym}-01`) < from - 2 || Date.UTC(y, m, 0) / 86400000 > to) whole.delete(ym);
  }
  for (const ym of whole) {
    const p = pay.get(ym), e = earned.get(ym);
    months.set(ym, { month: ym, inCents: e?.cents ?? 0, inLines: e?.lines ?? [], materialsCents: 0, payrollCents: p?.cents ?? 0, payrollLines: p?.lines ?? [], materialsLines: [] });
  }
  for (const r of read.rows) {
    const m = months.get(r.date.slice(0, 7));
    if (!m) continue;
    if (r.cents < 0 && !r.transfer && !r.payroll && !skip.has(r.line) && isMaterial(r, given)) { m.materialsCents -= r.cents; m.materialsLines.push(r.line); }
  }
  return Object.assign([...months.values()].sort((a, b) => (a.month < b.month ? -1 : 1)), { oneOffs: earned.oneOffs ?? [], big: (earned.big ?? []).filter((r) => months.has(r.date.slice(0, 7))) });
}
/** The calendar months a file covers end to end (two days' grace at each end). */
export function wholeMonthsOf(read) {
  const out = [];
  let y = +read.first.slice(0, 4), m = +read.first.slice(5, 7);
  for (;;) {
    const ym = `${y}-${String(m).padStart(2, "0")}`;
    if (ym > read.last.slice(0, 7)) break;
    const start = bank.dayOf(`${ym}-01`), end = Date.UTC(y, m, 0) / 86400000;
    if (bank.dayOf(read.first) - start <= 2 && end - bank.dayOf(read.last) <= 2) out.push(ym);
    m++; if (m > 12) { m = 1; y++; }
  }
  return out;
}

export const PAYROLL_RULE = "Gross profit is the money earned into the account in a whole month (not moves from the owner's own accounts, not loans) less what was paid to parts and materials suppliers that month (a payment made twice counted once); it is divided by the payroll earned that month. Payroll runs, and a card processor's payouts, are each spread over the days since the one before, so a month with three biweekly runs or five weekly payouts is not read as a month that paid or earned more; any other deposit counts on the day it lands. The yardstick is the owner's middle month, never the best.";
/** A whole month on average: money earned in, materials and payroll as earned. -> { inCents, materialsCents, payrollCents, months } */
export function averages(read, given = {}) {
  const months = monthsOf(withPayroll(read, given.payroll), given.materials).filter((m) => m.payrollCents > 0 && m.inCents > 0);
  const avg = (k) => (months.length ? Math.round(months.reduce((s, m) => s + m[k], 0) / months.length) : 0);
  return { inCents: avg("inCents"), materialsCents: avg("materialsCents"), payrollCents: avg("payrollCents"), months: months.length };
}
/** Payroll a month as earned, over the whole months the statement covers end to end; 0 when it shows none. */
export function payrollPerMonth(read) {
  const months = monthsOf(read).filter((m) => m.payrollCents > 0);
  return months.length ? Math.round(months.reduce((s, m) => s + m.payrollCents, 0) / months.length) : 0;
}
/** Payees paid on a schedule by Zelle, Venmo or cheque: on a statement with no payroll service, most often the techs. */
const CREW = /\b(?:CREWS?|LABOU?R|INSTALLERS?|SUBCONTRACT\w*|SUBS)\b/;
export function peoplePaid(read) {
  const by = new Map();
  for (const r of read.rows) {
    // a named person: "ZELLE TO JUAN CARLOS MENDEZ", never a bare CHECK or ZELLE, whose payees cannot be told apart
    if (!(r.cents < 0 && !r.transfer && !r.payroll && PERSON_PAY.test(r.key) && r.key.split(" ").length >= 3)) continue;
    if (!by.has(r.key)) by.set(r.key, []);
    by.get(r.key).push(r);
  }
  const out = [];
  for (const [key, rows] of by) {
    const dates = [...new Set(rows.map((r) => r.date))].sort();
    if (dates.length < 4) continue;
    const gap = median(dates.slice(1).map((d, i) => bank.dayOf(d) - bank.dayOf(dates[i])));
    // a crew paid by the job ("HERNANDEZ ROOFING CREW") is labor whenever it is paid
    const crew = CREW.test(key);
    if (!crew && !(gap >= 5 && gap <= 16)) continue;
    const cents = rows.reduce((s, r) => s - r.cents, 0);
    const span = Math.max(1, (bank.dayOf(dates[dates.length - 1]) - bank.dayOf(dates[0]) + Math.min(gap, 30)) / MONTH_DAYS);
    out.push({ key, payee: rows[0].payee, every: crew && !(gap >= 5 && gap <= 16) ? "by the job" : gap <= 9 ? "every week" : "every 2 weeks", perMonthCents: Math.round(cents / span), firstDate: dates[0], lastDate: dates[dates.length - 1], count: dates.length });
  }
  return out.sort((a, b) => b.perMonthCents - a.perMonthCents);
}
/**
 * The statement with wages read as payroll: the payees the owner names, and every named person paid by Zelle or the
 * like every week or two, unless the owner says one is not wages (their own draw). -> { read, auto }
 */
/** The account holder's name, as the bank prints it on ACH lines ("INDN:RYAN KESSLER"): a person, never a company. */
const COMPANY_WORD = /\b(?:LLC|INC|CO|CORP|COMPANY|SERV\w*|PLUMB\w*|ELECTR\w*|HVAC|AIR|HEAT\w*|COOL\w*|PEST|LAWN\w*|ROOF\w*|PAINT\w*|CLEAN\w*|LANDSC\w*|POOL\w*|CONSTR\w*|CONTRACT\w*|HOME\w*|REMODEL\w*|RESTOR\w*|ENTERPR\w*|GROUP|HOLDINGS?|SOLUTIONS?|SYSTEMS?|MECHAN\w*|EXTERM\w*|GUTTER\w*|FENC\w*|CONCRETE|TREE\w*|PROPERT\w*)\b/;
export function holderOf(read) {
  const by = new Map(), companies = new Set();
  for (const r of read?.rows ?? []) {
    // the name, never the entry class the bank prints after it (CCD, PPD, WEB) or an ID
    const m = String(r.description ?? "").toUpperCase().match(/\bIND(?:N| NAME):\s*([A-Z]+ [A-Z]+(?: (?!CCD\b|PPD\b|WEB\b|TEL\b|ID\b|CO\b|TRN\b|TRACE\b|REF\b|SEC\b|EED\b)[A-Z]+)?)\b/);
    if (!m) continue;
    if (COMPANY_WORD.test(m[1])) companies.add(m[1]);
    else by.set(m[1], (by.get(m[1]) ?? 0) + 1);
  }
  // a name that only ever starts the business's own name ("BOYD RIDGELINE" of "BOYD RIDGELINE ROOFIN") is the business
  const best = [...by].filter(([n]) => ![...companies].some((x) => x.startsWith(`${n} `))).sort((a, b) => b[1] - a[1])[0];
  if (best && best[1] >= 3) return best[0];
  // a business named for its owner ("INDN:BOYD RIDGELINE ROOFING"): the first word is the family name a draw carries
  const biz = new Map();
  for (const r of read?.rows ?? []) {
    const m = String(r.description ?? "").toUpperCase().match(/\bIND(?:N| NAME):\s*([A-Z]{3,})\s+[A-Z]/);
    if (m && !NOT_A_SURNAME.test(m[1])) biz.set(m[1], (biz.get(m[1]) ?? 0) + 1);
  }
  const top = [...biz].sort((a, b) => b[1] - a[1])[0];
  return top && top[1] >= 3 ? top[0] : null;
}
const NOT_A_SURNAME = /^(?:THE|AMERICAN|ALL|PRO|BEST|FIRST|PREMIER|ELITE|TOTAL|ACE|ABC|AAA|PRECISION|QUALITY|RELIABLE|CITY|COUNTY|STATE|NORTH|SOUTH|EAST|WEST|TEXAS|GREEN|BLUE|RED|SUN|SUNSHINE|STAR|EAGLE|SUMMIT|RIDGE|ACTION|EXPRESS|SUPERIOR|ADVANCED|COMPLETE|PERFECT|GENERAL|NATIONAL|UNITED|CUSTOM|MODERN|CLASSIC|ROYAL|PRIME|ALPHA|APEX|ATLAS|LONE|GULF|COASTAL|METRO|URBAN|DALLAS|HOUSTON|AUSTIN|PHOENIX|DENVER|ATLANTA|MIAMI|ORLANDO|TAMPA|CHICAGO)$/;
/**
 * A payment to the account holder: their whole name in it, or, when only the family name is known (the business is
 * named for it), a person paid by Zelle or cheque whose last word is that name.
 */
export function toHolder(key, holder) {
  if (!holder || !PERSON_PAY.test(key)) return false;
  if (holder.includes(" ") && key.includes(holder)) return true;
  // the family name: the holder's last name (a spouse paid by Zelle is a draw too), or the one the business carries
  const family = holder.split(" ").pop();
  const words = key.split(/\s+/).filter((w) => w && !/\d/.test(w));
  return words.length >= 4 && words[words.length - 1] === family;
}
/** Cheques with no payee at about one amount (within 12%) on an even weekly or two-week cycle, 4 times or more: a payroll by cheque. */
function chequePayroll(read) {
  const cheques = read.rows.filter((r) => r.cents < 0 && !r.transfer && /^(?:CHECK|CHEQUE|CHK)\b/.test(r.key) && r.key.split(" ").filter((w) => !/\d/.test(w)).length < 3);
  const lines = new Set();
  let cents = 0, every = null, first = null, last = null;
  // by amount band: an hourly payroll moves a few percent from run to run, a rent cheque sits apart
  const byAmount = new Map();
  for (const r of [...cheques].sort((a, b) => a.cents - b.cents)) {
    const band = [...byAmount.keys()].find((k) => Math.abs(r.cents - k) <= Math.abs(k) * 0.12);
    if (band != null) byAmount.get(band).push(r); else byAmount.set(r.cents, [r]);
  }
  for (const rows of byAmount.values()) {
    const ds = rows.map((r) => bank.dayOf(r.date)).sort((a, b) => a - b);
    if (ds.length < 4) continue;
    const gaps = ds.slice(1).map((x, i) => x - ds[i]);
    const g = median(gaps);
    // most gaps on the cycle; a pause while another amount was paid is a whole number of cycles
    if (!((g >= 13 && g <= 15) || (g >= 6 && g <= 8)) || gaps.filter((x) => Math.abs(x - g) <= 2).length < gaps.length * 0.7 || gaps.some((x) => Math.abs(x - Math.round(x / g) * g) > 3)) continue;
    for (const r of rows) lines.add(r.line);
    cents += rows.reduce((s, r) => s - r.cents, 0);
    every = g <= 8 ? "every week" : "every 2 weeks";
    first = first == null || ds[0] < first ? ds[0] : first; last = last == null || ds[ds.length - 1] > last ? ds[ds.length - 1] : last;
  }
  if (!lines.size) return null;
  return { lines, every, perMonthCents: Math.round(cents / Math.max(1, (last - first + 14) / MONTH_DAYS)) };
}
export function wagesOf(read, given = {}) {
  if (!read) return { read, auto: [] };
  // a person paid by Zelle who is the account holder is the owner's own draw: never wages, never a fixed bill. Only a
  // payment to the person counts: the holder's name is on every ACH line the bank prints for the account
  const holder = given.holder ?? holderOf(read);
  const not = (given.notPayroll ?? []).map((g) => String(g).toUpperCase());
  const auto = peoplePaid(read).filter((p) => !not.some((g) => p.key.includes(g)) && !toHolder(p.key, holder) && !(given.payroll ?? []).some((g) => p.key.includes(String(g).toUpperCase())));
  let out = withPayroll(prepare(read, given), [...(given.payroll ?? []), ...auto.map((p) => p.key)]);
  // wages by cheque: cheques with no payee, one amount, every week or two weeks on an even cycle, 4 times or more
  const chequeRun = !not.some((g) => /^(?:CHECK|CHEQUE|CHK)/.test(g)) ? chequePayroll(read) : null;
  if (chequeRun) {
    out = { ...out, rows: out.rows.map((r) => (chequeRun.lines.has(r.line) ? { ...r, payroll: true, payKey: "WAGES BY CHEQUE" } : r)) };
    auto.push({ key: "WAGES BY CHEQUE", payee: "Cheques of one amount", every: chequeRun.every, perMonthCents: chequeRun.perMonthCents, byCheque: true });
  }
  // no payroll service: an IRS or state payment every week or two is the payroll tax on those wages, and is payroll
  const service = read.rows.some((r) => r.payroll && !r.payKey);
  if (!service && auto.length) {
    // payroll tax only: never sales tax or a franchise tax (the state's own money), never one the owner named as not
    // payroll, and never the owner's own estimated income tax (an IRS line in the holder's name, or one paid on an
    // estimated-tax date: the 15th of January, April, June or September)
    const said = (r) => `${r.key} ${String(r.description ?? "").toUpperCase()}`;
    const estimated = (r) => { const d = +r.date.slice(8, 10), m = +r.date.slice(5, 7); return [1, 4, 6, 9].includes(m) && d >= 12 && d <= 18; };
    const holderName = holder && holder.includes(" ") ? holder : null;
    const taxAll = out.rows.filter((r) => r.cents < 0 && (TAXES.test(r.key) || TAXES.test(String(r.description ?? "").toUpperCase()))
      && !/\b(?:COMPTROLLER|SALES TAX|SALES AND USE|SALES & USE|FRANCHISE|DEPT OF REVENUE SALES|DOR SALES)\b/.test(said(r))
      && !not.some((g) => said(r).includes(g)) && !(holderName && said(r).includes(holderName)));
    // a payment on an estimated-tax date half again the usual deposit or more is the owner's income tax
    const usualDeposit = median(taxAll.map((r) => -r.cents));
    for (let i = taxAll.length - 1; i >= 0; i--) if (estimated(taxAll[i]) && -taxAll[i].cents >= usualDeposit * 1.5) taxAll.splice(i, 1);
    // a payment three times the usual tax deposit (estimated income tax each quarter) is not payroll tax
    const usualTax = median(taxAll.map((r) => -r.cents));
    const tax = taxAll.filter((r) => -r.cents <= usualTax * 3);
    const dates = [...new Set(tax.map((r) => r.date))].sort();
    const gap = dates.length >= 4 ? median(dates.slice(1).map((d, i) => bank.dayOf(d) - bank.dayOf(dates[i]))) : 99;
    if (gap <= 16) {
      const lines = new Set(tax.map((r) => r.line));
      return { read: { ...out, rows: out.rows.map((r) => (lines.has(r.line) ? { ...r, payroll: true, payrollTax: true, payKey: "PAYROLL TAXES" } : r)) }, auto, taxes: tax.length };
    }
  }
  return { read: out, auto };
}
function payrollPerDollar(read, given, inv, skip) {
  const all = monthsOf(read, given.materials, skip);
  const months = all.filter((m) => m.payrollCents > 0 && m.inCents > 0);
  const people = peoplePaid(read), auto = given.autoWages ?? [];
  const peopleWords = people.length ? `${and(people.slice(0, 8).map((s) => `${s.payee} (${s.every})`))}${people.length > 8 ? ` and ${people.length - 8} more` : ""}` : "";
  const autoWords = auto.length ? ` Counted as payroll, as likely wages: ${and(auto.slice(0, 10).map((s) => `${s.payee} (${s.every}, about ${money(est(s.perMonthCents))} a month)`))}${auto.length > 10 ? ` and ${auto.length - 10} more` : ""}, paid by ${auto.some((s) => s.byCheque) ? (auto.every((s) => s.byCheque) ? "cheque" : "Zelle, cheque or the like") : "Zelle or the like"}; name any that is not wages (your own draw) as not_payroll_payees${auto.some((s) => s.byCheque) ? ' ("CHECK" for the cheques)' : ""}.` : "";
  // payroll under a tenth of money in is a partial payroll (a tax deposit, one tech), never the crew's
  const payTotal = months.reduce((s, m) => s + m.payrollCents, 0), inTotal = months.reduce((s, m) => s + m.inCents, 0);
  if (months.length >= 2 && payTotal < inTotal * 0.1) {
    return { cannot: `the whole payroll on the statement: the payroll lines found come to ${pct(payTotal / inTotal)} of money in, too little to be a crew's wages${people.length ? `. This statement pays ${peopleWords}: if those are wages, name them as payroll_payees` : ""}` };
  }
  if (months.length < 2) {
    if (read.rows.some(isRun)) return { cannot: `two whole months the statement covers end to end, payroll and card payouts included (this statement has payroll, but ${months.length ? "only one such month" : "no such month"}: send a longer one)` };
    return { cannot: `payroll on the statement: wages paid through a payroll service (Gusto, ADP, Paychex, QuickBooks Payroll and the like), or the payees who are wages named as payroll_payees${people.length ? `. This statement pays ${peopleWords}: if ${people.length === 1 ? "that is" : "those are"} wages, name ${people.length === 1 ? "it" : "them"} as payroll_payees (one that is your own draw is neither)` : ""}${people.some((s) => /^(?:CHECK|CHK|CHEQUE)\b/.test(s.key)) ? ". Cheques carry no payee on a statement, so cheques to techs and a rent cheque cannot be told apart: name CHECK only if every cheque is wages" : ""}` };
  }
  for (const m of months) { m.gpCents = m.inCents - m.materialsCents; m.ratio = m.gpCents / m.payrollCents; }
  const byRatio = [...months].sort((a, b) => a.ratio - b.ratio);
  const best = byRatio[byRatio.length - 1], worst = byRatio[0];
  // the middle month: half the months did better, half worse; the best month (a peak) is never the yardstick
  const mid = byRatio[Math.floor((byRatio.length - 1) / 2)];
  // a file of invoice lines counts lines, not jobs: no job count from it
  const invByMonth = new Map((inv && !invoiceShape(inv)?.lineItems ? bank.analyseInvoices(visitsOf(inv)).byMonth : []).map((x) => [x.month, x.count]));
  const rows = months.map((m) => ({ month: m.month, in_usd: m.inCents / 100, materials_usd: m.materialsCents / 100, payroll_usd: m.payrollCents / 100,
    gross_profit_per_payroll_dollar: Math.round(m.ratio * 100) / 100, jobs: invByMonth.get(m.month) ?? null,
    payroll_per_job_usd: invByMonth.get(m.month) ? Math.round(m.payrollCents / invByMonth.get(m.month)) / 100 : null }));
  // payroll beyond what the owner's own middle month would carry on that month's gross profit
  const over = months.filter((m) => m.ratio < mid.ratio * 0.8).map((m) => ({ m, cents: Math.max(0, Math.round(m.payrollCents - m.gpCents / mid.ratio)) }));
  // said by whichever side moved, against the middle month
  const moved = (o) => {
    const pay = o.m.payrollCents / mid.payrollCents - 1, gp = o.m.gpCents / mid.gpCents - 1;
    const p = pay > 0.05 ? "payroll rose" : pay < -0.05 ? "payroll fell" : "payroll held";
    const g = gp > 0.05 ? "gross profit rose" : gp < -0.05 ? "gross profit fell" : "gross profit held";
    return `${monthName(o.m.month)}, ${money(Math.round(o.m.ratio * 100))} (${p} and ${g})`;
  };
  const overCents = over.reduce((s, o) => s + o.cents, 0);
  const lines = [...new Set(months.flatMap((m) => [...m.payrollLines, ...m.materialsLines]))];
  const noMaterials = months.every((m) => m.materialsCents === 0);
  // say what was counted, so the owner can see a supplier or a tech left out
  const used = new Set(months.flatMap((m) => m.materialsLines));
  const supp = new Map();
  for (const r of read.rows) if (used.has(r.line)) supp.set(r.payee, (supp.get(r.payee) ?? 0) - r.cents);
  const suppliers = [...supp].sort((a, b) => b[1] - a[1]).map(([p]) => p);
  // a supplier paid once a month pays for the month before's deliveries
  const monthly = [...new Set(read.rows.filter((r) => used.has(r.line)).map((r) => r.key))].filter((k) => {
    const ds = [...new Set(read.rows.filter((r) => r.key === k && r.cents < 0).map((r) => r.date))].sort();
    return ds.length >= 4 && median(ds.slice(1).map((d, i) => bank.dayOf(d) - bank.dayOf(ds[i]))) >= 25;
  }).map((k) => read.rows.find((r) => r.key === k).payee);
  // what the statement cannot show by payee: cheques and card bills, and the one-off deposits left out
  const span = Math.max(1, read.months);
  const chequeCents = read.rows.filter((r) => r.cents < 0 && !r.transfer && !r.payroll && /^(?:CHECK|CHK|CHEQUE)\b/.test(r.key)).reduce((s, r) => s - r.cents, 0);
  const cardCents = read.rows.filter((r) => r.cents < 0 && r.cardBill).reduce((s, r) => s - r.cents, 0);
  const unseen = [chequeCents ? `${money(est(chequeCents / span))} a month in cheques` : "", cardCents ? `${money(est(cardCents / span))} a month in card bills` : ""].filter(Boolean);
  const oneOffs = all.oneOffs ?? [];
  const counted = ` Counted as parts and materials: ${suppliers.length ? `${and(suppliers.slice(0, 6))}${suppliers.length > 6 ? ` and ${suppliers.length - 6} more` : ""}` : "no payee"}; a supplier missing from it can be named as materials_payees.${monthly.length ? ` ${and(monthly.slice(0, 3))} ${monthly.length === 1 ? "is" : "are"} paid about once a month, so a month's materials can be the month before's deliveries.` : ""}${unseen.length ? ` Parts paid by cheque or credit card are not in it (this statement pays about ${and(unseen)}): where they are, gross profit is lower than shown.` : ""}${autoWords} Money earned in includes any sales tax you collect.${oneOffs.length ? ` Left out of money earned, as not paid for work (a claim, a rebate, a refund): ${and(oneOffs.slice(0, 4).map((r) => `${money(r.cents)} on ${dayName(r.date)} (line ${r.line})`))}.` : ""}${(all.big ?? []).length ? ` Counted as earned, the deposits far bigger than their payer's usual: ${and(all.big.slice(0, 4).map((r) => `${money(r.cents)} on ${dayName(r.date)} (line ${r.line})`))}; if one was not paid for work (a truck sold, a loan from the owner), its month is lower than shown.` : ""}`;
  const fact = {
    id: "payroll_per_dollar",
    what: `Each payroll dollar brought ${money(Math.round(best.ratio * 100))} of gross profit in ${monthName(best.month)} and ${money(Math.round(worst.ratio * 100))} in ${monthName(worst.month)}.${counted}`,
    from: "your bank statement", lines, table: rows,
    note: `${PAYROLL_RULE}${noMaterials ? " No parts supplier was found on the statement, so materials count as $0 here: name them as materials_payees to count them." : ""} Wages paid any other way (cash, Zelle to a tech) are not in it.`,
  };
  if (!over.length || overCents < 10000) return { fact };
  const head = `Each payroll dollar brought ${money(Math.round(mid.ratio * 100))} of gross profit in your middle month, ${monthName(mid.month)} (best ${monthName(best.month)}, ${money(Math.round(best.ratio * 100))})`;
  // payroll that rose above the middle month's is a cost that moved; gross profit falling under a crew that held is the
  // season, which keeping the crew through is a choice the statement cannot judge: worth knowing, never ranked as money
  // a month that invoiced a fifth or more over what came into the bank: money that came in late (a builder on terms),
  // never payroll that rose; said, with no dollars at stake
  const invCents = new Map((inv && !invoiceShape(inv)?.lineItems ? bank.analyseInvoices(visitsOf(inv)).byMonth : []).map((x) => [x.month, x.cents]));
  const lateMoney = over.filter((o) => (invCents.get(o.m.month) ?? 0) >= o.m.inCents * 1.2);
  const rose = over.filter((o) => !lateMoney.includes(o) && o.m.payrollCents > mid.payrollCents * 1.05);
  const season = over.filter((o) => !lateMoney.includes(o) && !rose.includes(o));
  const lateWords = lateMoney.length ? ` ${and(lateMoney.map((o) => `${monthName(o.m.month)} invoiced ${money(est(invCents.get(o.m.month)))} but ${money(est(o.m.inCents))} came in`))}: money that came in late, not payroll, so ${lateMoney.length === 1 ? "it is" : "they are"} left out of the figure.` : "";
  const roseCents = rose.reduce((s, o) => s + o.cents, 0), seasonCents = season.reduce((s, o) => s + o.cents, 0);
  // "the work fell away" only when the invoices show the jobs fell; with the jobs held, the cause is elsewhere
  const jobsOf = (ym) => invByMonth.get(ym);
  const fell = (o) => jobsOf(o.m.month) == null || jobsOf(mid.month) == null || jobsOf(o.m.month) < jobsOf(mid.month) * 0.9;
  const quiet = season.filter(fell), held = season.filter((o) => !fell(o));
  const short = (list) => list.reduce((s, o) => s + Math.max(0, o.m.payrollCents - o.m.gpCents), 0);
  const seasonWords = season.length ? `${quiet.length ? `${and(quiet.map(moved))}: months where the work fell away and the crew stayed` : ""}${quiet.length && held.length ? "; and " : ""}${held.length ? `${and(held.map(moved))}: months whose jobs held, so the cause is elsewhere (materials paid for an earlier month's work, money that came in late, or work priced low)` : ""}. Held to your middle month's rate, their payroll was about ${money(est(seasonCents))} more than their gross profit carries${short(season) ? `; it was more than their gross profit itself by ${money(est(short(season)))}` : ""}` : "";
  const seasonAsk = "If these are your off-season months, that is the price of a crew sized for the busy season: a choice, not a leak. Price it into the busy season, book work that can wait for a date into these months ahead (inspections, upgrades, replacements, maintenance; see the slow months), or plan the paid hours for them before they come.";
  const note = `An estimate: your middle month is the yardstick, and a month's deposits can belong to the month before. ${fact.note}`;
  if (!rose.length || roseCents < 10000) {
    return { fact: { ...fact, what: `${head}${season.length ? `, and under four fifths of that in ${seasonWords}` : ""}.${lateWords}${counted}`, lines: season.flatMap((o) => o.m.payrollLines), ask: seasonAsk, note } };
  }
  // the finding carries the month table; the same numbers are not said twice
  return {
    found: {
      id: "payroll_per_dollar", table: rows,
      what: `${head}, and under four fifths of that in ${and(rose.map(moved))}, each said against ${monthName(mid.month)}. Held to your middle month's rate, their payroll was about ${money(est(roseCents))} more than their gross profit carries${short(rose) ? `; it was more than their gross profit itself by ${money(est(short(rose)))}` : ""}.${season.length ? ` Also under it: ${seasonWords}.` : ""}${lateWords}${counted}`,
      usd: { low: 0, high: est(roseCents) / 100, per: "span", span: `in ${plural(rose.length, "month")} of the ${months.length} read` }, estimate: true, from: "your bank statement", lines: rose.flatMap((o) => o.m.payrollLines),
      ask: `Look at what the payroll that rose bought: a new tech still ramping up, overtime, or hours with no work behind them. A crew that grew ahead of the work is paid for by the work it wins next; one that did not is the cost to cut first.${season.length ? ` ${seasonAsk}` : ""}`,
      note,
    },
  };
}

export const ROSE_RULE_CHECKS = "A charge that came at one amount at least twice, then stepped up and held at least twice (bank.ROSE_RULE); bills that move with use, payroll and loans never count.";
/** Workers' comp is priced off payroll: it rises when the crew is re-hired, not as a price. */
const PRICED_OFF_PAYROLL = /\b(?:BWC|WORKERS COMP\w*|WORKERS COMPENSATION|WORK COMP|WC PREM\w*|PAYROLL INS)\b/;
function billsRose(read) {
  // a person paid by Zelle is wages (a crew re-hired at full hours), and a lead service's spend is a budget the owner
  // sets: neither is a price that rose
  const leadKeys = new Set(read.rows.filter((r) => r.cents < 0 && isLead(r)).map((r) => r.key));
  const rose = bank.analyseStatement(read).rose.filter((x) => x.toCents > x.fromCents && !PERSON_PAY.test(x.key) && !leadKeys.has(x.key) && !LEADS.test(x.key) && !TAXES.test(x.key) && !PRICED_OFF_PAYROLL.test(x.key));
  if (!rose.length) return { quiet: "no bill stepped up and held" };
  // a year of the rise: the step times how often the bill comes
  // the rise a month is the step times how often the bill comes (bank.analyseStatement's rose.perMonthCents)
  const yearOfRise = (x) => Math.round(x.perMonthCents * 12);
  const total = rose.reduce((s, x) => s + yearOfRise(x), 0);
  return {
    found: {
      id: "bills_rose",
      what: `${plural(rose.length, "bill")} rose and held: ${and(rose.slice(0, 5).map((x) => `${x.payee} from ${money(x.fromCents)} to ${money(x.toCents)} ${x.every} since ${dayName(x.since)} (${money(yearOfRise(x))} a year)`))}. The rise is ${money(total)} a year at today's amounts.`,
      usd: { low: 0, high: total / 100, per: "year" }, estimate: false, from: "your bank statement", lines: rose.flatMap((x) => x.lines ?? []),
      ask: "Ask each why it rose and for the old price; for insurance, software or a phone plan, get a quote from another as well (rent and a lease are asked about, not shopped mid-term). money_moves drafts a proposal for each. An insurer can say no: the cover stays either way.",
      note: ROSE_RULE_CHECKS,
    },
  };
}
/** Tools a shop needs one of: two still billed at once is one to ask about. */
const TOOLS = [
  ["phone systems", /\b(?:RINGCENTRAL|VONAGE|DIALPAD|NEXTIVA|OOMA|GRASSHOPPER|8X8|GOTO CONNECT|AIRCALL|OPENPHONE)\b/],
  ["field-service apps", /\b(?:JOBBER|HOUSECALL|SERVICETITAN|FIELDEDGE|FIELDROUTES|WORKIZ|SERVICE FUSION|PESTPAC|GORILLADESK|SKIMMER|ZENMAID|ACCULYNX|JOBNIMBUS|ROOFR)\b/],
  // a job-photo app sits beside a field-service app; two photo apps are the doubled tool
  ["job-photo apps", /\b(?:COMPANYCAM|FIELDLENS)\b/],
  ["payroll services", /\b(?:GUSTO|ADP|PAYCHEX|QBOOKS PAYROLL|QUICKBOOKS PAYROLL|INTUIT PAYROLL|ONPAY|PATRIOT PAYROLL|RIPPLING)\b/],
  ["accounting software", /\b(?:QUICKBOOKS ONLINE|QBOOKS ONLINE|XERO|FRESHBOOKS|WAVE)\b/],
  ["GPS and fleet trackers", /\b(?:FLEETSHARP|SAMSARA|VERIZON CONNECT|LINXUP|AZUGA|GPS TRACKIT|FORCE BY MOJIO|BOUNCIE)\b/],
];
export const TWO_TOOLS_RULE = "Two payees of one kind of tool (phone systems, field-service apps, payroll services, accounting software, GPS trackers), each charged at least twice and each charged in the last 45 days of the statement.";
function twoTools(read) {
  const end = bank.dayOf(read.last);
  const found = [];
  for (const [kind, rx] of TOOLS) {
    const by = new Map();
    for (const r of read.rows) {
      if (!(r.cents < 0) || r.transfer || !(rx.test(r.key) || rx.test(String(r.description ?? "").toUpperCase()))) continue;
      const brand = (r.key.match(rx) ?? String(r.description ?? "").toUpperCase().match(rx))[0];
      const x = by.get(brand) || { brand, payee: r.payee, rows: [] };
      x.rows.push(r); by.set(brand, x);
    }
    // still paid: at least twice, and in the statement's last 45 days
    const live = [...by.values()].filter((x) => x.rows.length >= 2 && x.rows.some((r) => end - bank.dayOf(r.date) <= 45));
    if (live.length < 2) continue;
    const a = live.map((x) => ({ ...x, perMonthCents: Math.round(-x.rows.reduce((s, r) => s + r.cents, 0) / Math.max(1, (end - bank.dayOf(x.rows[0].date) + 30) / MONTH_DAYS)) })).sort((p, q) => q.perMonthCents - p.perMonthCents);
    const smaller = a.slice(1).reduce((s, x) => s + x.perMonthCents, 0);
    found.push({ kind, a, smaller });
  }
  if (!found.length) return { quiet: "no two payees of one kind of tool are both still billed" };
  return {
    found: found.map((f) => ({
      id: "two_tools",
      what: f.kind === "payroll services"
        ? `Two ${f.kind} are both still billed: ${and(f.a.map((x) => x.payee))}; the second, ${and(f.a.slice(1).map((x) => `${x.payee} about ${money(x.perMonthCents)} a month`))}, may be a plan no longer used.`
        : `Two ${f.kind} are both still billed: ${and(f.a.map((x) => `${x.payee} (about ${money(x.perMonthCents)} a month)`))}.`,
      usd: { low: 0, high: Math.round(f.smaller * 12) / 100, per: "year" }, estimate: false, from: "your bank statement", lines: f.a.flatMap((x) => x.rows.map((r) => r.line)),
      ask: `Ask whether both are in use; if one does what the other does, cancel it. The figure is the smaller one's year, at the statement's own amounts.`,
      note: TWO_TOOLS_RULE,
    })),
  };
}
export const LEAD_RULE = "Payees whose names are lead services or ad platforms (Angi, HomeAdvisor, Thumbtack, Yelp, Google Ads, Nextdoor, Facebook and the like), summed by month.";
function leadCost(read, inv, given) {
  const rows = read.rows.filter((r) => r.cents < 0 && !r.transfer && isLead(r));
  if (!rows.length) return { quiet: "no payee on the statement is a lead service or ad platform" };
  const by = new Map();
  for (const r of rows) {
    const p = by.get(r.key) || { payee: r.payee, key: r.key, cents: 0, lines: [] };
    p.cents -= r.cents; p.lines.push(r.line);
    by.set(r.key, p);
  }
  const months = read.months;
  // a charge that comes on a schedule is said at its own amount a month (one monthly charge in a short file is not
  // spread over the file's weeks); any other spend over the file's months
  const recurring = new Map(bank.analyseStatement(read).recurring.map((s) => [s.key, s.perMonthCents]));
  // a service charged the same amount on a steady cycle is that amount a month; any other, its average over the months paid
  const steady = new Set(bank.analyseStatement(read).recurring.filter((s) => new Set((s.amounts ?? []).map((x) => x.cents)).size === 1).map((s) => s.key));
  const onlyOne = (k) => new Set(rows.filter((r) => r.key === k).map((r) => r.cents)).size === 1;
  // a service last charged over 45 days before the statement ends has stopped: said apart, never in the monthly figure
  const lastOf = (p) => rows.filter((r) => r.key === p.key).reduce((m, r) => (r.date > m ? r.date : m), "");
  const all = [...by.values()].sort((a, b) => b.cents - a.cents).map((p) => {
    const since = rows.filter((r) => r.key === p.key).reduce((m, r) => (r.date < m ? r.date : m), read.last);
    const span = bank.dayOf(since) - bank.dayOf(read.first) <= 45 ? Math.max(1, months) : Math.max(1, (bank.dayOf(read.last) - bank.dayOf(since) + 1) / MONTH_DAYS);
    // the file's own average a month, over the months the service was paid; today's rate (the last 90 days) beside it
    const recent = rows.filter((r) => r.key === p.key && bank.dayOf(read.last) - bank.dayOf(r.date) < 90).reduce((s, r) => s - r.cents, 0);
    const fixed = steady.has(p.key) && onlyOne(p.key) ? recurring.get(p.key) : null;
    return { ...p, last: lastOf(p), perMonthCents: fixed ?? (read.days >= 90 ? Math.round(p.cents / span) : recurring.get(p.key) ?? Math.round(p.cents / Math.max(span, Math.min(months, 1)))), nowCents: read.days >= 90 ? (fixed ?? Math.round(recent / (90 / MONTH_DAYS))) : null };
  });
  const stoppedLeads = read.days >= 60 ? all.filter((p) => bank.dayOf(read.last) - bank.dayOf(p.last) > 45) : [];
  const list = all.filter((p) => !stoppedLeads.includes(p));
  if (!list.length) return { quiet: `no lead service is still paid: ${and(stoppedLeads.map((p) => `${p.payee} (last ${dayName(p.last)})`))} stopped` };
  const total = list.reduce((s, p) => s + p.cents, 0);
  const perMonth = list.reduce((s, p) => s + p.perMonthCents, 0);
  // one row per invoice, or the count of jobs is wrong: a file of invoice lines gives no ticket and no count
  const byInvoice = inv && !invoiceShape(inv)?.lineItems;
  const a = byInvoice ? bank.analyseInvoices(visitsOf(inv)) : null;
  // the average invoice, installs included: the most generous test of what a job won brings in
  // the average of the middle 80% of invoices: a builder's stage invoices and the smallest add-ons left out, as a lead
  // service sends neither
  const tickets = a?.count ? visitsOf(inv).rows.filter((r) => r.cents > 0).map((r) => r.cents).sort((x, y) => x - y) : [];
  const trimmed = tickets.slice(Math.floor(tickets.length * 0.1), Math.ceil(tickets.length * 0.9));
  const avgTicket = trimmed.length ? Math.round(trimmed.reduce((s, x) => s + x, 0) / trimmed.length) : null;
  const leadJobs = given?.leadJobs ?? {};
  // the owner's name for a lead service, or a longer one that holds the payee's every word ("Google Ads" for Google)
  const matches = (g, p) => { const G = String(g).toUpperCase().replace(/\s*\*\s*/g, " *").trim(); const gw = G.split(/[^A-Z0-9]+/).filter(Boolean); const pw = p.key.split(/[^A-Z0-9]+/).filter((w) => w.length >= 3 && !/\d/.test(w)); return p.key.includes(G) || p.payee.toUpperCase().includes(G) || (pw.length > 0 && pw.every((w) => gw.includes(w))) || rows.some((r) => r.key === p.key && String(r.description ?? "").toUpperCase().replace(/\s*\*\s*/g, " *").includes(G)); };
  const won = list.map((p) => {
    const k = Object.keys(leadJobs).find((g) => matches(g, p));
    const jobs = k ? Number(leadJobs[k]) : null;
    return { ...p, jobsAMonth: jobs, perJobCents: jobs ? Math.round(p.perMonthCents / jobs) : null };
  });
  const unmatched = Object.keys(leadJobs).filter((g) => !list.some((p) => matches(g, p)));
  // one the owner named that is on the statement but stopped: said so, never "no service matches"
  const toStopped = unmatched.map((g) => [g, stoppedLeads.find((p) => matches(g, p))]).filter(([, p]) => p);
  // a file under 2 months cannot say a month of a charge that comes monthly: it says what the file holds
  const short = read.days < 60;
  const what = short
    ? `${money(total)} went to ${won.map((p) => `${p.payee} (${money(p.cents)})`).join(", ")} in the file's ${plural(Math.max(1, Math.round(read.days / 7)), "week")}: too short a file to say a month or a year.`
    : `${money(perMonth)} a month goes to ${won.map((p) => `${p.payee} (${money(p.perMonthCents)})`).join(", ")}, on average over the months each was paid: ${money(total)} in the file${list.every((p) => p.nowCents != null) ? `; at the last 90 days' rate, ${money(list.reduce((s, p) => s + p.nowCents, 0))} a month` : ""}.${stoppedLeads.length ? ` Stopped, so left out: ${and(stoppedLeads.map((p) => `${p.payee} (last ${dayName(p.last)})`))}.` : ""}${a?.perMonthCount ? ` Spread over every job you invoice, ${money(Math.round(perMonth / a.perMonthCount))} a job, repeat customers included.` : ""}`;
  const perJob = won.filter((p) => p.perJobCents != null);
  const fact = {
      id: "lead_cost", what: `${what}${perJob.length ? ` By the jobs you say each sends: ${perJob.map((p) => `${p.payee} ${money(p.perJobCents)} a job won${avgTicket ? ` (${pct(p.perJobCents / avgTicket)} of an average invoice${p.perJobCents > avgTicket ? ": more than the job brings in" : p.perJobCents > avgTicket / 3 ? ": a third or more of it, before parts and labor" : ""})` : ""}`).join(", ")}${avgTicket ? `, against a typical invoice of ${money(avgTicket)} (the average of the middle 80%)` : ""}.` : ""}${toStopped.length ? ` ${and(toStopped.map(([g, p]) => `"${g}" is ${p.payee}, which stopped (last ${dayName(p.last)})`))}, so ${toStopped.length === 1 ? "its count is" : "their counts are"} not used.` : ""}${unmatched.length > toStopped.length ? ` No lead service on the statement matches ${and(unmatched.filter((g) => !toStopped.some(([x]) => x === g)).map((g) => `"${g}"`))}, so ${unmatched.length - toStopped.length === 1 ? "its count is" : "their counts are"} not used: the services on the statement are ${and(list.map((p) => p.payee))}.` : ""}`,
      from: "your bank statement", lines: rows.map((r) => r.line),
      ask: perJob.length ? "Keep the services whose job won leaves money after parts and labor on the first visit, or brings a customer who comes back; cut the rest and watch the next month's jobs." : `Ask each service for the jobs it sent last month and how many you won. At ${short ? `${money(total)} in ${plural(Math.max(1, Math.round(read.days / 7)), "week")}` : `${money(perMonth)} a month`}, a service pays for itself only when the jobs it sends keep more than it costs.`,
      note: `This is what the services cost, read from the statement: what they are worth is the jobs they send, which the owner knows and the statement does not. Give jobs a month per service as lead_jobs to price a job won.${avgTicket ? " The average invoice is of the middle 80% of invoices, so a builder's stage invoices and the smallest add-ons do not move it." : ""}`,
      services: won.map((p) => ({ payee: p.payee, usd_a_month: p.perMonthCents / 100, jobs_a_month: p.jobsAMonth, usd_per_job_won: p.perJobCents != null ? p.perJobCents / 100 : null, lines: p.lines })),
  };
  // money to win only where the owner's own count shows a job won costs more than an average invoice brings in
  // at all, before parts and labor
  const losing = avgTicket ? perJob.filter((p) => p.perJobCents > avgTicket) : [];
  if (!losing.length) return { fact };
  const lost = losing.reduce((sum, p) => sum + (p.perJobCents - avgTicket) * p.jobsAMonth * 12, 0);
  return {
    found: {
      id: "lead_cost", services: fact.services,
      what: `${and(losing.map((p) => `${p.payee} costs ${money(p.perJobCents)} a job won (${money(p.perMonthCents)} a month over the ${p.jobsAMonth} jobs you count)`))}, more than a typical invoice of ${money(avgTicket)} (the average of the middle 80%) brings in before parts or labor.`,
      usd: { low: 0, high: est(lost) / 100, per: "year" }, estimate: true, from: "your bank statement and the jobs you counted", lines: losing.flatMap((p) => p.lines),
      ask: `Cut the spend to what a job won can carry, or stop ${losing.length === 1 ? "it" : "them"}, and count the jobs the next month. A first job that brings a customer back for years, or leads to an install, can be worth more than it cost: count those before cutting.`,
      note: "An estimate: what the spend costs above what those jobs bring in, before parts and labor, a year at the count given. Stopping a service also stops the jobs it sends; the jobs that came back or led to bigger work are what to count first.",
    },
    fact,
  };
}

// ----------------------------------------------------------- the invoices' shape --
/** Words a line of an invoice carries, never a whole job: a file full of them lists lines, not invoices. */
export const LINE_ITEM = /^(?:LABOR|LABOUR|LABOR HOURS?|TRIP CHARGE|TRIP FEE|SERVICE FEE|DISPATCH|DISPATCH FEE|DIAGNOSTIC FEE|PARTS?|MATERIALS?|SALES TAX|TAX|DISCOUNT|FUEL SURCHARGE|SHIPPING|FREIGHT|MISC|MISCELLANEOUS|DISPOSAL|DISPOSAL FEE|PERMIT|PERMIT FEE)$/;
export const SHAPE_RULE = "Checks that count or price jobs need one row per invoice, named by the job. A file is read as invoice lines when a tenth or more of its rows are words a line carries (Labor, Trip charge, Parts, Tax); as naming customers or one-off notes when it came with a customer column, when over half its rows (of 20 or more) differ from every other, or when over half its rows read like a person's or a business's name and under a fifth name any work.";
/** Words that name work in the trades. */
const WORK = /\b(?:TUNE|TUNEUP|REPAIR|REPLACE\w*|INSTALL\w*|SERVICE|CALL|CLEAN\w*|INSPECT\w*|MAINT\w*|DIAG\w*|LEAK|DRAIN|HEATER|CAPACITOR|COMPRESSOR|COIL|FILTER|THERMOSTAT|FURNACE|AC|A C|HVAC|DUCT\w*|PANEL|OUTLET|WIRING|PUMP|VALVE|TOILET|FAUCET|SEWER|RECHARGE|REFRIGERANT|MEMBERSHIP|PLAN|VISIT|CHECK|FIX|UNIT|SYSTEM|LABOR|PARTS?|ESTIMATE|QUOTE|JOB|WORK)\b/;
const PERSON_NAME = /^[A-Z][a-z'’-]+(?: [A-Z]\.?)?(?: [A-Z][a-z'’-]+){1,2}$/;
const BUSINESS_NAME = /\b(?:LLC|INC|CORP|CO|COMPANY|HOMES|BUILDERS?|CONSTRUCTION|CHURCH|PLAZA|DISTRICT|MUD|APARTMENTS|PROPERTIES|MANAGEMENT|SCHOOL|HOA|ASSOCIATION|LP|LTD|LUTHERAN|BAPTIST|METHODIST|COUNTY|CITY OF|ISD)\b/;
/** A description that names a person or a business, not work. */
export const looksLikeName = (d) => { const s = String(d ?? "").trim(); return !WORK.test(bank.jobKey(s)) && (PERSON_NAME.test(s) || BUSINESS_NAME.test(bank.jobKey(s))); };
/** Why a file cannot be counted or priced by job, or null when it can. */
export function invoiceShape(inv) {
  const sold = inv.rows.filter((r) => r.cents > 0);
  const keys = sold.map((r) => bank.jobKey(r.description));
  const lineShare = keys.length ? keys.filter((k) => LINE_ITEM.test(k)).length / keys.length : 0;
  if (lineShare >= 0.1) return { lineItems: true, why: "an export with one row per invoice (this one lists the lines of each invoice: labor, trip charges, parts)" };
  if (inv.descriptionKind !== "job") return { lineItems: false, why: "invoices that name the job (this file names the customer)" };
  const names = sold.filter((r) => looksLikeName(r.description)).length, work = keys.filter((k) => WORK.test(k)).length;
  if (sold.length >= 10 && names / sold.length > 0.5 && work / sold.length < 0.2) return { lineItems: false, why: "invoices that name the job (this file's descriptions read like customer names)" };
  if (keys.length >= 20 && new Set(keys).size / keys.length > 0.5) return { lineItems: false, why: `invoices that name the job by a name used again (${new Set(keys).size} different descriptions in ${keys.length} rows read like customer names or one-off notes)` };
  return null;
}

// -------------------------------------------------------- bank and invoices --
/**
 * The charges that come whatever is sold: those that came back on their own at a regular interval, at their last
 * amount a month, with payroll, parts and materials suppliers and lead services left out (they move with the work,
 * and the payroll and lead checks count them). -> { cents, series }
 */
export function fixedCosts(read, given = {}) {
  // the owner's family is never wages nor a bill, whichever tool asks
  given = { ...given, holder: given.holder ?? holderOf(read) };
  const leadKeys = new Set(read.rows.filter((r) => r.cents < 0 && isLead(r)).map((r) => r.key));
  const end = bank.dayOf(read.last);
  const gapOf = (s) => { const d = (s.amounts ?? []).map((a) => bank.dayOf(a.date)); return d.length > 1 ? median(d.slice(1).map((x, i) => x - d[i])) : 30; };
  // one matcher everywhere: the payee as the checks name it, or any of its lines' own words
  const said = new Map();
  for (const r of read.rows) { if (!said.has(r.key)) said.set(r.key, ""); said.set(r.key, `${said.get(r.key)} ${String(r.description ?? "").toUpperCase()}`); }
  const named = (list, s) => (list ?? []).some((g) => s.key.includes(String(g).toUpperCase()) || (said.get(s.key) ?? "").includes(String(g).toUpperCase()));
  // a payee's price level that ended (the old amount before a step up) is not a second charge; two levels still paid
  // side by side (three truck notes to one lender) are each a charge. Every live level, or the latest when none is live
  const byKey = new Map();
  for (const s of bank.analyseStatement(read).recurring) byKey.set(s.key, [...(byKey.get(s.key) ?? []), s]);
  const recurring = [...byKey.values()].flatMap((list) => {
    const live = list.filter((s) => end - bank.dayOf(s.lastDate) <= gapOf(s) * 1.5 + 3);
    return live.length ? live : [list.reduce((x, y) => (y.lastDate > x.lastDate ? y : x))];
  });
  // the owner's word wins over every rule: a payee they call a fixed bill is one, one they call anything else is not
  const forced = recurring.filter((s) => named(given.fixed, s));
  const isHolder = (s) => toHolder(s.key, given.holder);
  const any = recurring
    .filter((s) => !named(given.fixed, s) && !named(given.notFixed, s) && !named(given.notPayroll, s) && !named(given.payroll, s) && !isHolder(s))
    .filter((s) => !s.payroll && !SUPPLIER.test(s.key) && !leadKeys.has(s.key) && !LEADS.test(s.key) && !TAXES.test(s.key) && !named(given.materials, s));
  // a series whose last payment is over one and a half of its gaps before the file ends has stopped (a loan paid off)
  // a payee still paid at the end under another amount has not stopped: only a payee with no line since has
  const lastByKey = new Map();
  for (const r of read.rows) if (r.cents < 0 && (!lastByKey.has(r.key) || r.date > lastByKey.get(r.key))) lastByKey.set(r.key, r.date);
  const stopped = any.filter((s) => end - bank.dayOf(lastByKey.get(s.key) ?? s.lastDate) > gapOf(s) * 1.5 + 3 && !PERSON_PAY.test(s.key));
  // a loan or a credit line pays down debt, not the cost of running: said apart, never in the price of a job
  const loans = any.filter((s) => !stopped.includes(s) && (named(given.loans, s) || s.financing || LENDER.test(s.key) || /\b(?:LOC|LINE OF CREDIT|SBA|EIDL)\b|\bCAPITAL\b(?! ONE)/.test(s.key)));
  // two payments of different amounts are not yet a fixed charge: a supplier's bills vary, a fixed charge does not
  const unsure = (s) => s.count < 3 && Math.max(...(s.amounts ?? []).map((a) => a.cents)) > 1.05 * Math.min(...(s.amounts ?? []).map((a) => a.cents));
  const all = any.filter((s) => !stopped.includes(s) && !loans.includes(s) && !unsure(s));
  // a person paid weekly or every two weeks by Zelle or cheque is most often a tech: wages move with the work, so not
  // a fixed cost. One paid once a month (a rent cheque) reads as a bill, and stays
  const paid = peoplePaid(read).filter((p) => !isHolder(p)), paidKeys = new Set(paid.map((p) => p.key));
  const wages = (s) => paidKeys.has(s.key) || (PERSON_PAY.test(s.key) && !/month|quarter|year/.test(String(s.every)));
  const people = [...paid, ...all.filter((s) => wages(s) && !paidKeys.has(s.key))].filter((s) => !named(given.owner, s) && !named(given.notPayroll, s));
  // a payee the owner calls fixed that the statement shows on no steady cycle: its average a month
  const forcedKeys = new Set(forced.map((s) => s.key));
  const extra = [];
  for (const g of given.fixed ?? []) {
    const G = String(g).toUpperCase();
    if ([...forcedKeys].some((k) => k.includes(G))) continue;
    const rows = read.rows.filter((r) => r.cents < 0 && !r.transfer && r.key.includes(G));
    if (rows.length) extra.push({ key: rows[0].key, payee: rows[0].payee, perMonthCents: Math.round(rows.reduce((s, r) => s - r.cents, 0) / Math.max(1, read.months)), every: "as the owner says", amounts: rows.map((r) => ({ date: r.date, cents: -r.cents })), lastDate: rows[rows.length - 1].date, count: rows.length });
  }
  // a truck or equipment note is what the trucks cost, so it is in the price of a job; a working-capital loan is not
  const vehicles = loans.filter((s) => VEHICLE.test(s.key) || VEHICLE.test(said.get(s.key) ?? ""));
  const fuelCents = read.rows.filter((r) => r.cents < 0 && !r.transfer && (r.fuel || FUEL_CARD.test(r.key))).reduce((t, r) => t - r.cents, 0);
  const fuel = fuelCents && read.days >= 60 ? [{ key: "FUEL", payee: "Fuel and vehicle running costs", perMonthCents: Math.round(fuelCents / Math.max(1, read.months)), every: "as bought", amounts: [], count: 0, lastDate: read.last }] : [];
  // what winning the work costs a month (lead services and ads) is carried by every job, like rent
  // only lead services still paid: one last paid over 45 days before the file ends has stopped
  const leadLast = new Map();
  for (const r of read.rows) if (r.cents < 0 && !r.transfer && isLead(r) && (!leadLast.has(r.key) || r.date > leadLast.get(r.key))) leadLast.set(r.key, r.date);
  const leadLive = (r) => end - bank.dayOf(leadLast.get(r.key)) <= 45;
  const leadCents = read.days >= 60 ? read.rows.filter((r) => r.cents < 0 && !r.transfer && isLead(r) && leadLive(r)).reduce((t, r) => t - r.cents, 0) : 0;
  const leads = leadCents ? [{ key: "LEADS", payee: "Lead services and ads", perMonthCents: Math.round(leadCents / Math.max(1, read.months)), every: "as bought", amounts: [], count: 0, lastDate: read.last }] : [];
  const series = [...all.filter((s) => !wages(s)), ...forced, ...extra, ...vehicles, ...fuel, ...leads].sort((a, b) => b.perMonthCents - a.perMonthCents);
  return { cents: series.reduce((sum, x) => sum + x.perMonthCents, 0), series, people, loans: loans.filter((s) => !vehicles.includes(s)), vehicles, fuel, stopped };
}
/** Under 60 days, a monthly bill (rent, insurance, a truck note) shows once and is never read as recurring. */
export const FIXED_MIN_DAYS = 60;
export const fixedTooShort = (read) => (read.days < FIXED_MIN_DAYS ? `a bank statement of 2 months or more (this one covers ${plural(Math.max(1, Math.round(read.days / 7)), "week")}: rent, insurance and truck notes that come once a month show once, and are never read as fixed)` : null);
export const loanNote = (loans, stopped = [], vehicles = [], fuel = []) => ` Not counted: anything paid once a year or bought on a card (the card bill shows no payee); add it with overhead_per_hour in check_a_deal if it matters.${vehicles.length || fuel.length ? ` Counted, as what the trucks cost: ${and([...vehicles.slice(0, 4).map((s) => `${s.payee} ${money(s.perMonthCents)}`), ...fuel.map((s) => `fuel ${money(s.perMonthCents)}`)])} a month.` : ""}${loans.length ? ` Loan and credit-line payments, ${money(loans.reduce((s, x) => s + x.perMonthCents, 0))} a month (${and(loans.slice(0, 4).map((s) => s.payee))}), are left out: they pay down debt, not the cost of running.` : ""}${stopped.length ? ` Stopped before the statement ends, so left out: ${and(stopped.slice(0, 4).map((s) => `${s.payee} (last ${dayName(s.lastDate)})`))}.` : ""}`;
const peopleNote = (people) => (people.length ? ` Left out as likely wages: ${and(people.slice(0, 8).map((s) => `${s.payee} (${money(s.perMonthCents)} a month)`))}${people.length > 8 ? ` and ${people.length - 8} more` : ""}, paid by Zelle or cheque every week or two; if one is a bill, add it with overhead_per_hour in check_a_deal, and if one is your own draw, it is neither.` : "");
export const OVERHEAD_RULE = "Fixed costs are the charges that came back on their own at a regular interval (rent, insurance, phone, software and the like), at their last amount a month, plus what the trucks cost (truck and equipment notes, fuel) and what winning the work costs (lead services and ads, their average a month), each named; payroll, people paid by Zelle or cheque every week or two (most often techs), parts and materials suppliers, taxes, working-capital loan and credit-line payments (debt, said apart) and charges that stopped before the statement ends are left out. Needs 2 months of statement. Jobs a month are counted from the invoices over the months the two files share, or over the whole invoices file when they share under four weeks. Spread by the count of jobs, a short job carries the same as a long one: give hours per job to spread it by time.";
function overheadPerJob(read, all, given) {
  const shape = invoiceShape(all);
  // a plan's own billing is no visit: the visits carry the fixed costs, and the plans are said apart
  const inv = visitsOf(all), plans = inv.plans ?? [];
  if (shape?.lineItems) return { cannot: shape.why };
  if (fixedTooShort(read)) return { cannot: fixedTooShort(read) };
  const { cents: fixedCents, series: fixed, people, loans, stopped, vehicles, fuel } = fixedCosts(read, given);
  if (!fixedCents) return { quiet: "no charge on the statement comes back on its own at a regular interval" };
  const from = read.first > inv.first ? read.first : inv.first;
  const to = read.last < inv.last ? read.last : inv.last;
  const shared = bank.dayOf(to) - bank.dayOf(from) + 1;
  let jobs, months, span;
  if (shared >= 28) {
    jobs = inv.rows.filter((r) => r.cents > 0 && r.date >= from && r.date <= to).reduce((s, r) => s + visitsIn(r), 0);
    months = shared / MONTH_DAYS; span = `${dayName(from)} to ${dayName(to)}, the dates both files cover`;
  } else {
    jobs = inv.rows.filter((r) => r.cents > 0).reduce((s, r) => s + visitsIn(r), 0);
    months = inv.months; span = "the whole invoices file (the two files share under four weeks)";
  }
  if (!jobs) return { quiet: "no invoice falls in the months the statement covers" };
  const perMonth = jobs / months;
  const perJob = Math.round(fixedCents / perMonth);
  const fixedLines = fixed.flatMap((s) => (s.amounts ?? []).map((o) => read.rows.find((r) => r.date === o.date && r.cents === -o.cents && r.key === s.key)?.line)).filter(Boolean);
  const fact = {
    id: "overhead_per_job",
    what: `Each job you invoice carries ${money(perJob)} of fixed costs before parts or labor: ${money(fixedCents)} a month of charges that come whatever you sell, over ${Math.round(perMonth * 10) / 10} jobs a month (${span}).${plans.length ? ` Plan and membership billings (${plural(plans.length, "line")}, ${money(Math.round(plans.reduce((s, r) => s + r.cents, 0) / Math.max(1, all.months)))} a month) are not counted as jobs: they send no truck, and pay for the visits they bring.` : ""}${peopleNote(people)}${loanNote(loans, stopped, vehicles, fuel)}`,
    from: "your bank statement and invoices", lines: fixedLines, perJobCents: perJob, fixedPerMonthCents: fixedCents, jobsAMonth: Math.round(perMonth * 10) / 10,
    note: OVERHEAD_RULE,
  };
  // by the hour when the crew's billable hours are given: a one-hour call carries an hour's share, an install its own.
  // Spread over a count of jobs, a short job would be loaded like a long one, so no job is judged by it
  const hours = Number(given.billableHours ?? 0);
  if (hours > 0) {
    const perHour = Math.round(fixedCents / hours);
    return { fact: { ...fact, perHourCents: perHour,
      what: `${fact.what.replace(/^Each job you invoice carries [^:]*: /, `Fixed costs come to ${money(perHour)} an hour of the ${hours} billable hours a month given: `)}`,
      ask: `Every job carries ${money(perHour)} for each hour it takes, before parts and labor; check_a_deal prices any job with it.` } };
  }
  return { fact: { ...fact,
    ask: `That is an average over every job, short and long alike: a one-hour call carries far less than an install. Give billable_hours_a_month to see fixed costs by the hour, the way check_a_deal prices a job.` } };
}

// --------------------------------------------------------------- invoices --
export const ONE_PRICE_RULE = "A job done 6 or more times whose invoices show 3 or more different prices, and a usual price: the most common price on over a third of them, under half the prices one-offs, and the highest price no more than 2.5 times the lowest. A job with no usual price (an install quoted per house, refrigerant by the pound) or with work of very different sizes under one name is left out and named. The money is what billing every one below the middle price at the middle price would have added, a year at the file's pace.";
function onePrice(inv, customers = null) {
  const a = bank.analyseInvoices(inv);
  const shape = invoiceShape(inv);
  if (shape) return { cannot: shape.why };
  const out = [], quoted = [], payers = [], raisedOn = new Map();
  for (const j of a.jobs) {
    if (j.count < 6 || j.key === "NO DESCRIPTION") continue;
    let rows = inv.rows.filter((r) => r.cents > 0 && bank.jobKey(r.description) === j.key);
    // the owner raised this job's prices: only the bills since are held to its price, never the ones before the raise
    const sorted = [...rows].sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : a.line - b.line));
    const raised = bank.tierChange(sorted);
    if (raised) { rows = sorted.slice(raised.i); raisedOn.set(j.key, raised.since); }
    const prices = rows.map((r) => r.cents);
    if (new Set(prices).size < 3) continue;
    // no usual price to hold to: quoted per house, or priced by the unit (refrigerant by the pound)
    const counts = [...prices.reduce((m, p) => m.set(p, (m.get(p) ?? 0) + 1), new Map()).values()];
    if (Math.max(...counts) / prices.length <= 1 / 3 || counts.filter((k) => k === 1).length / prices.length > 0.5 || Math.max(...prices) > 2.5 * Math.min(...prices)) { quoted.push(j.name); continue; }
    // prices on one even step ($294, $439, $584: a call fee and $145 an hour) are priced by the hour or the unit: a
    // floor at the middle would bill a one-hour job as two
    const usual = [...new Set(prices)].filter((p) => prices.filter((x) => x === p).length >= 2).sort((a, b) => a - b);
    const steps = usual.slice(1).map((p, i) => p - usual[i]);
    // ...a step of a third of the lowest price or more (an hour on a call fee), never a discount's few dollars, and no
    // one price on most of the bills
    const kept = usual.map((p) => prices.filter((x) => x === p).length);
    if (usual.length >= 3 && Math.max(...kept) <= Math.min(...kept) * 2.5 && Math.max(...kept) < prices.length / 2 && steps[0] >= usual[0] * 0.35 && steps.every((s) => Math.abs(s - steps[0]) <= Math.max(100, steps[0] * 0.01)) && usual.filter((p) => prices.filter((x) => x === p).length >= 2).reduce((t, p) => t + prices.filter((x) => x === p).length, 0) >= prices.length * 0.8) { quoted.push(`${j.name} (steps of ${money(steps[0])}: by the hour or the unit)`); continue; }
    // since a raise, the middle and the pace are the bills since it, over the months since it
    const mid = raised ? median(prices) : j.medianCents;
    // a year of a seasonal job is the months it is billed in a year (mowing nine, not twelve): the gap a month it was
    // billed, times the months of the last year it was
    const all = inv.rows.filter((r) => r.cents > 0 && bank.jobKey(r.description) === j.key);
    const inYear = new Set(all.filter((r) => bank.dayOf(inv.last) - bank.dayOf(r.date) < 365).map((r) => r.date.slice(0, 7))).size;
    const used = new Set(rows.map((r) => r.date.slice(0, 7))).size;
    const seasonal = inv.days >= 330 && inYear >= 1 && inYear <= 10;
    const months = seasonal ? (used * 12) / inYear : raised ? Math.max(1, (bank.dayOf(inv.last) - bank.dayOf(raised.since) + 1) / MONTH_DAYS) : inv.months;
    // a payer whose every invoice for this job is below the middle (a warranty company's contract rate) sets its own
    // price: its jobs are left out of the figure, and named
    const own = new Map();
    for (const r of customers?.rows ?? []) {
      if (r.credit || !(r.cents > 0) || bank.jobKey(r.job ?? "") !== j.key) continue;
      const k = String(r.customer).trim();
      const x = own.get(k) || { customer: k, rows: [] };
      x.rows.push(r); own.set(k, x);
    }
    const rate = [...own.values()].filter((x) => x.rows.length >= 3 && x.rows.every((r) => r.cents < mid));
    const theirs = new Set(rate.flatMap((x) => x.rows.map((r) => `${r.date}|${r.cents}`)));
    if (rate.length) payers.push(...rate.map((x) => `${x.customer} (${x.rows.length} ${j.name} at its own rate)`));
    const under = rows.filter((r) => r.cents < mid && !theirs.has(`${r.date}|${r.cents}`));
    const gap = under.reduce((s, r) => s + (mid - r.cents), 0);
    const year = yearOf(gap, months);
    if (year < 25000) continue;
    out.push({ j, mid, months, gap, since: raised?.since ?? null, season: seasonal ? inYear : null, rows, under, year, pace: atPace(gap, months), low: quantile(prices, 0.25), high: quantile(prices, 0.75), min: Math.min(...prices), max: Math.max(...prices), distinct: new Set(prices).size });
  }
  const left = quoted.length ? `; left out as quoted, priced by the unit or work of very different sizes under one name: ${and(quoted.slice(0, 6))}` : "";
  if (!out.length) return { quiet: `no job billed 6 or more times at 3 or more prices around a usual price, with $250 a year or more below its middle${left}` };
  // one finding: a floor at each job's own middle price. Only the jobs below it move; the higher prices stay, so the
  // figure is what the move as worded adds, never a middle that also lowers the bigger jobs
  const list = out.sort((x, y) => y.year - x.year).slice(0, 8);
  // each job at its own pace (a job raised in April counts the months since), brought to the file's months
  const gap = list.reduce((s, o) => s + (o.gap * inv.months) / o.months, 0);
  const pace = atPace(gap, inv.months);
  const top = list[0];
  return {
    found: {
      id: "one_price",
      what: `${plural(list.length, "job was", "jobs were")} billed below ${list.length === 1 ? "its" : "their"} own middle price: ${and(list.map((o) => `${o.j.name} (${o.under.length} of ${o.rows.length} below ${money(o.mid)}${o.since ? `, counted since your raise on ${dayName(o.since)}` : ""}${o.season ? `, billed ${o.season} months of the year` : ""})`))}. Raising only those to the middle, as a floor, with the higher prices kept, would have added ${pace.words}.`,
      usd: pace.usd, estimate: true, from: "your invoices", lines: list.flatMap((o) => o.under.map((r) => r.line)),
      jobs: list.map((o) => ({ job: o.j.name, done: o.rows.length, prices: o.distinct, lowest_usd: o.min / 100, highest_usd: o.max / 100, floor_usd: o.mid / 100, below_floor: o.under.length, since_raise: o.since, adds: o.pace.words, usd: o.pace.usd })),
      ask: `Set a floor for each: no ${top.j.name} under ${money(top.mid)}${list.length > 1 ? ", and the same for the others at the floor in the table" : ""}. Keep the higher prices for bigger work, and put extra work on its own line.`,
      note: `An estimate: some of the lower prices may be smaller work under the same name.${payers.length ? ` Left out, as kept at their own price (a contract, a warranty company, or a customer kept at an old price): ${and(payers.slice(0, 4))}.` : ""}${quoted.length ? ` Left out as quoted, priced by the unit or work of very different sizes under one name: ${and(quoted.slice(0, 6))}.` : ""}`,
      call: { kind: "price", grade: "price_realised", on: `invoices: what customers paid for ${top.j.name} and how many were done, 6 weeks after against 6 weeks before`, job: top.j, newCents: top.mid, usd: top.pace.usd },
    },
  };
}

/** A job already sold as the premium: after hours, emergency, overtime. */
const PREMIUM_JOB = /\b(?:AFTER ?HOURS?|AFTERHOURS|EMERGENCY|OVERTIME|WEEKEND|HOLIDAY|NIGHT|24 ?HR|24 ?HOUR|URGENT|RUSH)\b/;
const PLAN_JOB = /\b(?:MEMBERSHIP|MEMBER|CLUB|PLAN|AGREEMENT|SUBSCRIPTION|RENEWAL|AUTOPAY|AUTO PAY)\b/;
/** Visits an invoice stands for: "Weekly mowing (4 visits)" is four. */
export const visitsIn = (r) => { const m = bank.jobKey(r.description).match(/\b(\d{1,2}) VISITS?\b/); return m ? Math.max(1, +m[1]) : 1; };
/** The invoices that are visits: a plan's or membership's own billing (an autopay charge) is no truck sent. */
function visitsOf(inv) {
  const rows = inv.rows.filter((r) => !(r.cents > 0 && PLAN_JOB.test(bank.jobKey(r.description))));
  return rows.length === inv.rows.length ? inv : { ...inv, rows, plans: inv.rows.filter((r) => r.cents > 0 && PLAN_JOB.test(bank.jobKey(r.description))) };
}
export const WEEKEND_RULE = "Jobs dated on a Saturday or Sunday against the same job on a weekday, for each job with 3 or more of each whose weekday middle is service-sized (no more than three quarters of all invoices), by the invoice's date. A weekend job is said to be at the weekday price when its middle price is within 2% of the weekday middle.";
function weekendPrice(inv) {
  const shape = invoiceShape(inv);
  if (shape) return { cannot: shape.why };
  // a membership or plan is sold, not worked: its date says nothing about a weekend call
  const sold = inv.rows.filter((r) => r.cents > 0 && !PLAN_JOB.test(bank.jobKey(r.description)) && !PREMIUM_JOB.test(bank.jobKey(r.description)));
  // a shop that works Saturdays like a weekday (half a weekday's jobs or more) bills a Saturday as a weekday:
  // only its Sundays are read
  const days = new Map();
  for (const r of sold) days.set(r.date, (days.get(r.date) ?? 0) + 1);
  const perDay = (w) => { const ds = [...days].filter(([d]) => weekday(d) === w); return ds.length ? ds.reduce((s, [, n]) => s + n, 0) / ds.length : 0; };
  const weekdayAvg = [1, 2, 3, 4, 5].reduce((s, w) => s + perDay(w), 0) / 5;
  const saturdayWorks = perDay(6) >= weekdayAvg / 2 && weekdayAvg > 0;
  const off = saturdayWorks ? [0] : [0, 6];
  const premiumSundays = inv.rows.filter((r) => r.cents > 0 && weekday(r.date) === 0 && PREMIUM_JOB.test(bank.jobKey(r.description))).length;
  // a job billed on a set day each month (the month's first or last), or whose name counts its visits, is a bill's date,
  // never a day worked
  const edge = (d) => +d.slice(8, 10) === 1 || bank.dayOf(d) + 1 === bank.dayOf(`${new Date((bank.dayOf(d) + 1) * 86400000).toISOString().slice(0, 7)}-01`);
  const billed = new Map();
  for (const r of sold) { const k = bank.jobKey(r.description); const x = billed.get(k) || { name: r.description.slice(0, 60), n: 0, edge: 0 }; x.n++; if (edge(r.date)) x.edge++; billed.set(k, x); }
  // a round billed in one batch (ten fertilizer visits issued on one Sunday) is the day the bills went out, not the work
  const batch = new Map();
  for (const r of sold) { const k = `${bank.jobKey(r.description)}|${r.date}`; batch.set(k, (batch.get(k) ?? 0) + 1); }
  for (const [k, x] of billed) { const days = [...batch].filter(([b]) => b.startsWith(`${k}|`)); x.batched = days.filter(([, n]) => n >= 5).reduce((s, [, n]) => s + n, 0); }
  const setDay = new Set([...billed].filter(([k, x]) => /\b\d+ VISITS?\b/.test(k) || (x.n >= 4 && x.edge / x.n >= 0.6) || (x.n >= 10 && x.batched / x.n >= 0.6)).map(([k]) => k));
  const datedBills = [...billed].filter(([k]) => setDay.has(k)).map(([, x]) => x.name);
  const weekend = sold.filter((r) => off.includes(weekday(r.date)) && !setDay.has(bank.jobKey(r.description)));
  if (!weekend.length) return { quiet: saturdayWorks ? "your Saturdays run like a weekday, so only Sundays are read, and no invoice is dated on a Sunday" : "no invoice is dated on a Saturday or Sunday" };
  const by = new Map();
  for (const r of sold) {
    const k = bank.jobKey(r.description);
    if (setDay.has(k)) continue;
    const g = by.get(k) || { name: r.description.slice(0, 60), we: [], wd: [] };
    (off.includes(weekday(r.date)) ? g.we : weekday(r.date) === 6 ? [] : g.wd).push(r);
    by.set(k, g);
  }
  // service-sized work only: a scheduled install or repipe dated on a Saturday is not an urgent call
  const big = quantile(sold.map((r) => r.cents), 0.75);
  const same = [...by.values()].filter((g) => g.we.length >= 3 && g.wd.length >= 3 && median(g.wd.map((r) => r.cents)) <= big)
    .map((g) => ({ ...g, weMid: median(g.we.map((r) => r.cents)), wdMid: median(g.wd.map((r) => r.cents)) }))
    .filter((g) => g.weMid <= g.wdMid * 1.02);
  const premiumLeft = [...new Set(inv.rows.filter((r) => r.cents > 0 && PREMIUM_JOB.test(bank.jobKey(r.description))).map((r) => r.description.slice(0, 40)))];
  if (!same.length) return { quiet: `every job done 3 or more times on weekends is already billed above its weekday price${premiumLeft.length ? `; jobs sold as emergency or after-hours work (${and(premiumLeft.slice(0, 3))}) are left out, as they are priced for urgency, not the day` : ""}` };
  const weCents = same.reduce((s, g) => s + g.we.reduce((t, r) => t + r.cents, 0), 0);
  const perTen = atPace(Math.round(weCents * 0.1), inv.months);
  const count = same.reduce((s, g) => s + g.we.length, 0);
  return {
    found: {
      id: "weekend_price",
      what: `${plural(count, saturdayWorks ? "Sunday job" : "weekend job")} (${same.map((g) => `${g.name}: ${money(g.weMid)} on weekends, ${money(g.wdMid)} on weekdays`).join("; ")}) ${count === 1 ? "was" : "were"} billed at the weekday price or less. Each 10% added to them is ${perTen.words}.`,
      usd: perTen.usd, estimate: true, from: "your invoices", lines: same.flatMap((g) => g.we.map((r) => r.line)),
      ask: "Set a weekend and after-hours price, said before the truck rolls, and keep the weekday price for weekdays. The 10% is arithmetic for sizing, not a forecast: some customers will wait for Monday.",
      note: `Read by the invoice's date: if your software dates an invoice on a later day than the job, this reads that day instead.${saturdayWorks ? " Your Saturdays run like a weekday, so only Sundays are read." : ""}${datedBills.length ? ` Left out as billed on a set day each month, not worked on it: ${and(datedBills.slice(0, 4))}.` : ""}${premiumSundays ? ` ${plural(premiumSundays, "Sunday job")} already ${premiumSundays === 1 ? "carries" : "carry"} an after-hours or emergency charge; these did not.` : ""}`,
    },
  };
}

/** What the credits' own descriptions say, most common first, when they say anything. */
function reasons(credits) {
  const by = new Map();
  for (const r of credits) {
    const k = String(r.description ?? "").replace(/^Written off as bad debt: .*/, "Written off as bad debt").trim();
    if (!k || /^no description$/i.test(k) || /^Invoice \(customer name not kept\)$/.test(k)) continue;
    by.set(k, (by.get(k) ?? 0) + 1);
  }
  if (!by.size) return "";
  const list = [...by].sort((a, b) => b[1] - a[1]).slice(0, 5);
  return `Their descriptions: ${and(list.map(([k, n]) => `${k}${n > 1 ? ` ×${n}` : ""}`))}. `;
}
export const CREDITS_RULE = "Invoices and lines below zero in the invoices file: credits, refunds and write-downs given back to customers.";
function creditsGiven(inv) {
  const credits = inv.rows.filter((r) => r.cents < 0);
  const off = credits.filter((r) => r.writtenOff || String(r.description).startsWith(bank.WRITTEN_OFF));
  const offCents = off.reduce((s, r) => s - r.cents, 0);
  const disc = credits.filter((r) => String(r.description).startsWith(bank.DISCOUNT));
  const discCents = disc.reduce((s, r) => s - r.cents, 0);
  if (!credits.length) return { quiet: "the invoices file shows no credit or refund (a file that lists payments and credits separately may keep them out of the copy on file)" };
  const total = credits.reduce((s, r) => s - r.cents, 0);
  const sales = inv.rows.filter((r) => r.cents > 0).reduce((s, r) => s + r.cents, 0);
  const big = [...credits].sort((a, b) => a.cents - b.cents).slice(0, 5);
  return {
    found: {
      id: "credits_given",
      what: `${off.length || disc.length ? `${[disc.length ? `${plural(disc.length, "discount")} (${money(discCents)})` : "", off.length ? `${plural(off.length, "invoice")} written off as bad debt (${money(offCents)})` : "", `${plural(credits.length - off.length - disc.length, "credit")} (${money(total - offCents - discCents)})`].filter(Boolean).join(", ")}: ` : ""}${plural(credits.length, off.length || disc.length ? "line" : "credit")} gave back ${money(total)} in the file (${pct(total / Math.max(sales, 1))} of what was invoiced)${inv.months >= 3 ? `: ${atPace(total, inv.months).words}` : ""}. The biggest: ${big.map((r) => `${r.description.slice(0, 60)} ${money(-r.cents)} (line ${r.line})`).join("; ")}.`,
      usd: inv.months >= 3 ? atPace(total, inv.months).usd : { low: 0, high: total / 100, per: "span", span: "in the file" }, estimate: inv.months >= 3, from: "your invoices", lines: credits.map((r) => r.line),
      ask: `${off.length ? "For each write-off: was a deposit taken, and was the customer reminded before it was written off? " : ""}For each credit: who gave it, and which job went wrong. The reason that comes up most is the one to fix first, with a check before the job is closed out; give the person who issues credits a dollar limit to ask above.`,
      note: `The file's ${money(total)} is read from it${inv.months >= 3 ? "; a year of it is an estimate" : ""}. ${reasons(credits)}How much can be kept depends on why each was given.`,
    },
  };
}

export const SLOW_RULE = "Whole months on the invoices file, by dollars invoiced (one invoice can be a month of visits). A month is slow when it invoiced under three quarters of the middle month. Needs 6 or more whole months.";
function slowMonths(inv, months, from = "your invoices", trade = null) {
  const whole = new Set(wholeMonthsOf(inv));
  if (invoiceShape(inv)?.lineItems) return { cannot: invoiceShape(inv).why };
  // the file's last month, when it ends before the month's last day and a job billed on the last day of every month
  // before carried a sixth or more of a month, is not billed yet (the month's mowing billed on the 30th): left out, said
  const ordered = [...whole].sort();
  const lastM = ordered[ordered.length - 1];
  const monthEnd = (d) => bank.dayOf(d) + 1 === bank.dayOf(`${new Date((bank.dayOf(d) + 1) * 86400000).toISOString().slice(0, 7)}-01`);
  const endsEarly = lastM && !monthEnd(inv.last) && inv.last.slice(0, 7) === lastM;
  const prior = ordered.slice(-7, -1);
  const atEnd = new Map();
  for (const r of inv.rows) if (r.cents > 0 && prior.includes(r.date.slice(0, 7)) && monthEnd(r.date)) atEnd.set(r.date.slice(0, 7), (atEnd.get(r.date.slice(0, 7)) ?? 0) + r.cents);
  const priorTotal = (m) => inv.rows.filter((r) => r.cents > 0 && r.date.slice(0, 7) === m).reduce((s, r) => s + r.cents, 0);
  const notYet = endsEarly && prior.length >= 3 && prior.every((m) => (atEnd.get(m) ?? 0) >= priorTotal(m) * 0.15) ? lastM : null;
  const by = bank.analyseInvoices(visitsOf(inv)).byMonth.filter((m) => whole.has(m.month) && m.month !== notYet);
  if (by.length < 6) return { cannot: "6 or more whole months of invoices" };
  // by dollars invoiced: one invoice can be a month of visits, so a count of invoices misreads a month
  const busiest = by.reduce((a, b) => (b.cents > a.cents ? b : a));
  // slow against the owner's own middle month, never against the peak: a month above the middle is not slow
  const middle = median(by.map((m) => m.cents));
  const slow = by.filter((m) => m.cents < middle * 0.75);
  if (!slow.length) return { quiet: "no whole month invoiced under three quarters of your middle month" };
  const payroll = new Map((months ?? []).map((m) => [m.month, m.payrollCents]));
  const withPay = slow.filter((m) => payroll.get(m.month));
  return {
    fact: {
      id: "slow_months",
      what: `${slow.map((m) => `${monthName(m.month)} (${money(est(m.cents))} invoiced)`).join(", ")} invoiced under three quarters of your middle month's ${money(est(middle))} (the busiest, ${monthName(busiest.month)}, ${money(est(busiest.cents))}; plan and membership billings and credits are not counted${notYet ? `; ${monthName(notYet)} is left out: the file ends before its last day, and a sixth or more of every month before was billed on that day, so it is not billed yet` : ""}).${withPay.length && payroll.get(busiest.month) ? ` Payroll as a share of what was invoiced: ${withPay.map((m) => `${pct(payroll.get(m.month) / m.cents)} in ${monthName(m.month)}`).join(", ")}, against ${pct(payroll.get(busiest.month) / busiest.cents)} in ${monthName(busiest.month)}.` : ""}`,
      from, lines: slow.flatMap((m) => m.lines),
      ask: `Sell the slow months ahead, in the busy ones: work that can wait for a date (${trade?.slow ?? "an inspection, an upgrade, a replacement, a maintenance visit"}) booked for a slow-month day at the price you set, so the crew you already pay has the work.`,
      note: SLOW_RULE,
    },
  };
}

// ---------------------------------------------------- invoices with names --
/** The export with names, read as invoices: each billed line with its date and amount. */
function asInvoices(read) {
  const rows = read.rows.filter((r) => !r.credit && r.cents > 0).map((r) => ({ line: r.line, date: r.date, description: r.job ?? "", cents: r.cents }));
  const days = bank.dayOf(read.last) - bank.dayOf(read.first) + 1;
  return { rows, descriptionKind: "customer", first: read.first, last: read.last, days, months: days / MONTH_DAYS };
}
function customerTotals(read) {
  const by = new Map();
  for (const r of read.rows) {
    if (r.credit || !(r.cents > 0)) continue;
    const k = String(r.customer ?? "").trim().toUpperCase();
    if (!k) continue;
    const c = by.get(k) || { customer: r.customer, cents: 0, visits: [], lines: [] };
    c.cents += r.cents; c.visits.push(r.date); c.lines.push(r.line);
    by.set(k, c);
  }
  return [...by.values()].sort((a, b) => b.cents - a.cents);
}

export const BEST_RULE = "Customers ranked by what they were invoiced in the file; the top fifth of them, and their share of everything invoiced.";
function bestCustomers(read) {
  const list = customerTotals(read);
  if (list.length < 10) return { cannot: "10 or more customers on the export" };
  const total = list.reduce((s, c) => s + c.cents, 0);
  const top = list.slice(0, Math.max(1, Math.round(list.length / 5)));
  const topCents = top.reduce((s, c) => s + c.cents, 0);
  return {
    fact: {
      id: "best_customers",
      what: `Your top ${top.length} of ${list.length} customers brought ${pct(topCents / total)} of everything invoiced (${money(topCents)}). The first five: ${top.slice(0, 5).map((c) => `${c.customer} ${money(c.cents)} (${plural(c.visits.length, "invoice")})`).join(", ")}.`,
      from: "the export you passed", lines: top.flatMap((c) => c.lines),
      ask: "The ones with more than one invoice are the ones to call first and book before anyone else when the schedule is full; a one-off job, however big, is not a customer who comes back.",
      note: BEST_RULE,
    },
  };
}

export const REPEAT_RULE = "Customers billed on 2 or more visits at least 60 days apart whose jobs do not already say plan, membership, agreement, PM, preventive or contract, who were not billed for one job in 4 or more months (already on a schedule), and whose names are not a business's (a builder or a commercial account is an account, not a standing visit).";
function repeatCustomers(read, months, trade = null) {
  const list = customerTotals(read);
  const onPlan = new Set(read.rows.filter((r) => /\b(?:plan|membership|member|agreement|club|pm|preventive|preventative|contract|quarterly)\b/i.test(r.job ?? "")).map((r) => String(r.customer).trim().toUpperCase()));
  const accounts = list.filter((c) => BUSINESS_NAME.test(bank.jobKey(c.customer)));
  // billed for the same job in 4 or more months: already on a schedule, whatever the job is called
  const monthsOfJob = new Map();
  for (const r of read.rows) {
    if (r.credit || !(r.cents > 0)) continue;
    const k = `${String(r.customer).trim().toUpperCase()}|${bank.jobKey(r.job ?? "")}`;
    if (!monthsOfJob.has(k)) monthsOfJob.set(k, new Set());
    monthsOfJob.get(k).add(r.date.slice(0, 7));
  }
  const named = onPlan.size, onSchedule = new Set();
  for (const [k, ms] of monthsOfJob) if (ms.size >= 4 && !onPlan.has(k.split("|")[0])) { onSchedule.add(k.split("|")[0]); onPlan.add(k.split("|")[0]); }
  // a supplement or a depreciation release is the same claim job, never a customer coming back
  const claimOnly = new Set();
  for (const c of list) {
    const later = read.rows.filter((r) => String(r.customer).trim().toUpperCase() === String(c.customer).trim().toUpperCase() && r.cents > 0 && !r.credit).sort((a, b) => (a.date < b.date ? -1 : 1)).slice(1);
    if (later.length && later.every((r) => INSURANCE_JOB.test(bank.jobKey(r.job ?? "")))) claimOnly.add(String(c.customer).trim().toUpperCase());
  }
  const claims = [...claimOnly].filter((k) => !onPlan.has(k)).length;
  for (const k of claimOnly) onPlan.add(k);
  const back = list.filter((c) => !onPlan.has(String(c.customer).trim().toUpperCase()) && !BUSINESS_NAME.test(bank.jobKey(c.customer)))
    .filter((c) => { const d = [...new Set(c.visits)].sort(); return d.length >= 2 && bank.dayOf(d[d.length - 1]) - bank.dayOf(d[0]) >= 60; });
  if (!back.length) return { quiet: "no customer off a plan came back 60 or more days after a first visit" };
  const cents = back.reduce((s, c) => s + c.cents, 0);
  return {
    fact: {
      id: "repeat_customers",
      what: `${plural(back.length, "customer")} not on a plan came back on their own, ${back.length === 1 ? "a customer" : "customers"} who called again without being asked (${money(cents)} invoiced to them in the file, every visit counted: what they already spend, not money to win).${onPlan.size ? ` Left out: ${and([named ? `${plural(named, "customer")} on a plan or contract` : "", onSchedule.size ? `${plural(onSchedule.size, "customer")} billed the same job in 4 months or more, already on a schedule` : "", claims ? `${plural(claims, "customer")} whose later bills were the same insurance claim` : ""].filter(Boolean))}.` : ""}${accounts.length ? ` ${plural(accounts.length, "business account")} (builders, commercial customers) ${accounts.length === 1 ? "is" : "are"} left out.` : ""}`,
      from: "the export you passed", lines: back.flatMap((c) => c.lines),
      ask: `Offer each a standing visit (${trade?.standing ?? "a set visit on a set schedule at a set price"}), paid by card on file, of the work they already call you for. The visits they already make become booked work you can plan the crew around.`,
      note: REPEAT_RULE,
    },
  };
}

/** An insurer's release on a claim job: depreciation, a supplement, the rest of a claim. */
const INSURANCE_JOB = /\b(?:DEPRECIATION|SUPPLEMENT\w*|RCV|ACV|HOLDBACK|RECOVERABLE|CLAIM)\b/;
const PAID_DATE = ["datepaid", "paiddate", "paidon", "paymentdate", "lastpaymentdate", "paidat", "datefullypaid", "fullypaiddate", "markedpaiddate", "markedpaid", "paymentreceiveddate", "datepaymentreceived", "paymentreceived", "paymentreceivedon", "paiddatetime"];
const DUE_DATE = ["duedate", "datedue", "due", "dueon", "paymentdue"];
export const SLOW_PAYERS_RULE = "From an export with a paid date on each invoice. With a due date: the days past it, and a customer pays late every time when 2 or more of their invoices were paid a middle of over 14 days past due, or 5 or more were, 4 in 5 of them late, a middle of over 3 days. Without one: the days from the invoice's date, and late is a middle of over 30 days and over twice the middle across all customers.";
function slowPayers(csv, read, trade = null) {
  const records = bank.parseCsv(csv);
  const norm = (h) => String(h ?? "").toLowerCase().replace(/[^a-z0-9]/g, "");
  let at = -1, paidCol = -1;
  for (let r = 0; r < Math.min(records.length, 40); r++) {
    const h = records[r].cells.map(norm);
    const i = h.findIndex((x) => PAID_DATE.includes(x));
    if (i >= 0) { at = r; paidCol = i; break; }
  }
  if (at < 0) return { cannot: "an export with the date each invoice was paid (a column named Paid date, Date paid or Payment date)" };
  const dueCol = records[at].cells.map(norm).findIndex((x) => DUE_DATE.includes(x));
  const paidByLine = new Map(), dueByLine = new Map();
  for (const r of records.slice(at + 1)) {
    const d = bank.parseDate(r.cells[paidCol]); if (d) paidByLine.set(r.line, d);
    const due = dueCol >= 0 ? bank.parseDate(r.cells[dueCol]) : null; if (due) dueByLine.set(r.line, due);
  }
  const byDue = dueByLine.size > 0;
  const by = new Map();
  const all = [];
  // an insurer's release (depreciation, a supplement) is paid when the carrier says, not when the customer does
  const releases = read.rows.filter((r) => r.cents > 0 && !r.credit && INSURANCE_JOB.test(bank.jobKey(r.job ?? "")) && paidByLine.has(r.line));
  for (const r of read.rows) {
    const p = paidByLine.get(r.line);
    if (!p || r.credit || !(r.cents > 0) || releases.includes(r)) continue;
    const days = byDue ? Math.max(0, bank.dayOf(p) - bank.dayOf(dueByLine.get(r.line) ?? r.date)) : bank.dayOf(p) - bank.dayOf(r.date);
    if (days < 0) continue;
    all.push(days);
    const k = String(r.customer).trim().toUpperCase();
    const c = by.get(k) || { customer: r.customer, days: [], cents: 0, lateCents: 0, lines: [] };
    c.days.push(days); c.cents += r.cents; c.lines.push(r.line);
    if (byDue ? days > 0 : days > 30) c.lateCents += r.cents;
    by.set(k, c);
  }
  if (all.length < 10) return { cannot: "10 or more paid invoices with a paid date" };
  const mid = median(all);
  const slow = [...by.values()].filter((c) => c.days.length >= 2).map((c) => ({ ...c, mid: median(c.days) }))
    .filter((c) => (byDue ? c.mid > 14 || (c.days.length >= 5 && c.mid > 3 && c.days.filter((d) => d > 0).length >= c.days.length * 0.8) : c.mid > 30 && c.mid > mid * 2))
    // the most cash kept waiting first: the dollars paid late times the middle days late, so an HOA 42 days late on
    // $127,000 comes before a homeowner 20 days late on $260 a month
    .map((c) => ({ ...c, lateShare: c.days.filter((d) => (byDue ? d > 0 : d > 30)).length / c.days.length }))
    .sort((a, b) => b.lateCents * b.mid - a.lateCents * a.mid || b.lateShare - a.lateShare || b.days.length - a.days.length);
  if (!slow.length) return { quiet: byDue ? "no customer with 2 or more invoices pays a middle of over 14 days past the due date" : `no customer with 2 or more invoices pays in over 30 days and over twice the middle (${plural(mid, "day")})` };
  const cents = slow.reduce((s, c) => s + c.lateCents, 0);
  const relNote = releases.length ? ` ${plural(releases.length, "insurance release")} (depreciation, supplements; ${money(releases.reduce((s, r) => s + r.cents, 0))}) are left out: the carrier sets when they are paid, so send the completion paperwork to the carrier the day the job is done.` : "";
  return {
    fact: {
      id: "slow_payers",
      what: byDue
        ? `${plural(slow.length, "customer")} paid a middle of ${slow.map((c) => `${plural(c.mid, "day")} past due (${c.customer}, ${c.days.filter((d) => d > 0).length} of ${c.days.length} late)`).slice(0, 5).join(", ")}, against ${plural(mid, "day")} past due for everyone: ${money(cents)} of their invoices were paid after the due date.${relNote}`
        : `${plural(slow.length, "customer")} took a middle of ${slow.map((c) => `${c.mid} days (${c.customer})`).slice(0, 5).join(", ")} to pay, against ${plural(mid, "day")} for everyone: ${money(cents)} of your work waited on them. The export has no due date, so a customer on 30-day terms can look late here: give the export with its Due date column to count days past due.`,
      from: "the export you passed", lines: slow.flatMap((c) => c.lines),
      ask: `Before their next job: for a homeowner, a card on file charged when the job is done, or a deposit up front; for an account on terms (a builder, a business, a public body), a reminder a week before the due date and a late fee written into the terms.${trade?.name === "roofing" ? " For a roof an insurer pays, the carrier's cheque sets the date, not the homeowner: send the carrier the completion paperwork and photos the day the job is done, and collect the deductible at signing." : ""} Everyone who pays on time keeps the terms they have.`,
      note: SLOW_PAYERS_RULE,
    },
  };
}

// ------------------------------------------------------ how the statement was read --
/**
 * The owner's corrections, from the connector's arguments: { payee, as } with as one of payroll, materials, fixed,
 * loan, owner (the owner's own draw: not wages, not a cost of running) or other. -> the lists the checks read.
 */
export function givenFrom(args = {}) {
  const list = (x) => (x ?? []).map(String).filter(Boolean);
  const as = (k) => (args.reclassify ?? []).filter((x) => x.as === k).map((x) => String(x.payee)).filter(Boolean);
  return {
    materials: [...list(args.materials_payees), ...as("materials")],
    payroll: [...list(args.payroll_payees), ...as("payroll")],
    notPayroll: [...list(args.not_payroll_payees), ...as("owner"), ...as("other"), ...as("materials"), ...as("fixed"), ...as("loan")],
    fixed: as("fixed"), loans: as("loan"), owner: [...as("owner"), ...list(args.not_payroll_payees)], leads: as("leads"), billableHours: args.billable_hours_a_month, notFixed: [...as("other"), ...as("owner"), ...as("payroll"), ...as("materials")],
    earned: as("earned"), notWorkIn: as("other"), named: (args.reclassify ?? []).map((x) => String(x.payee)).filter(Boolean),
    leadJobs: Object.fromEntries((args.lead_jobs ?? []).map((x) => [String(x.payee), Number(x.jobs_a_month)])),
  };
}

export const READING_RULES = {
  earned: "money in from customers, card payouts and insurers paying for work",
  returned: "deposits that came back unpaid, taken off what was earned",
  loan_in: "money a lender paid in",
  moved_in: "moves from your own accounts",
  not_work: "refunds, claims and rebates paid to you",
  payroll: "a payroll service's runs, and people paid by Zelle or the like every week or two",
  materials: "supply houses and parts suppliers",
  fixed: "charges that come back on a steady cycle whatever you sell, and truck and equipment notes",
  loans: "loan, credit-line and lender payments",
  leads: "lead services and ad platforms",
  taxes: "the IRS, the state and sales tax",
  card_bills: "card bills paid from this account (what was bought on the card is not seen)",
  card_fees: "what the card processor kept, where the statement shows it",
  owner: "your own draws (a Zelle to the account holder, or to someone with the family name on the account), and others you named as not wages",
  moved_out: "moves to your own accounts",
  fuel: "fuel, fuel cards and vehicle repair",
  cheques: "cheques (a statement shows no payee for them)",
  other: "everything else, not put in any group",
};
const READING_NAMES = {
  earned: "Earned in", returned: "Deposits returned", loan_in: "Loans in", moved_in: "Moved in from your accounts", not_work: "Refunds and claims in",
  payroll: "Payroll", materials: "Parts and materials", fixed: "Fixed bills", loans: "Loan payments", leads: "Lead services",
  taxes: "Taxes", fuel: "Fuel and vehicles", card_bills: "Card bills", card_fees: "Card fees", owner: "Your draws", moved_out: "Moved to your accounts", cheques: "Cheques", other: "Not classified",
};
/**
 * Every line of the statement in one group, as the checks read it, with what each group comes to a month and its
 * biggest payees: the assumptions every figure built on the statement rests on, shown so the owner can correct any
 * (reclassify). -> [{ group, name, rule, direction, cents, perMonthCents, payees: [{ payee, cents }] }]
 */
export function statementReading(read, given = {}) {
  if (!read) return [];
  read = prepare(read, given);
  // fixed bills by line: a payee key shared by many lines (CHECK) is fixed only on the lines of its fixed series
  const fx = fixedCosts(read, given);
  const fixedLines = new Set(fx.series.flatMap((s) => (s.amounts ?? []).map((a) => `${s.key}|${a.date}|${a.cents}`)));
  const fuelKey = fx.fuel?.length ? true : false;
  const named = (list, r) => (list ?? []).some((g) => r.key.includes(String(g).toUpperCase()) || String(r.description ?? "").toUpperCase().includes(String(g).toUpperCase()));
  const groupOf = (r) => {
    if (r.cents > 0) return r.transfer || r.asIn === "moved" ? "moved_in" : earnedIn(r) ? "earned" : notWork(r) ? "not_work" : "loan_in";
    if (r.returned) return "returned";
    if (named(given.owner, r) || toHolder(r.key, given.holder)) return "owner";
    if (named(given.loans, r)) return "loans";
    if (named(given.fixed, r)) return "fixed";
    if (r.cardBill) return "card_bills";
    if (r.cardFee || /\b(?:BANKCARD|MERCHANT FEE|MERCH FEE|MTHLY DISC|DISCOUNT FEE|PROCESSING FEE|INTERCHANGE)\b/.test(r.key) || /\b(?:BANKCARD|MTHLY DISC|MERCHANT FEE)\b/.test(String(r.description ?? "").toUpperCase())) return "card_fees";
    if (r.transfer) return "moved_out";
    if (r.payroll) return "payroll";
    if (TAXES.test(r.key) || TAXES.test(String(r.description ?? "").toUpperCase())) return "taxes";
    if (r.financing || LENDER.test(r.key) || /\b(?:LOC|LINE OF CREDIT|SBA|EIDL)\b|\bCAPITAL\b(?! ONE)/.test(r.key)) return "loans";
    if (isMaterial(r, given.materials)) return "materials";
    if (isLead(r) || named(given.leads, r)) return "leads";
    if (fixedLines.has(`${r.key}|${r.date}|${-r.cents}`) || (named(given.fixed, r))) return "fixed";
    if (r.fuel || /\b(?:WEX|FLEETCOR|FUELMAN|FLEET ?CARD|FLEET SVC|DIESEL|TIRES?|AUTO REPAIR|JIFFY LUBE)\b/.test(r.key)) return "fuel";
    if (/^(?:CHECK|CHK|CHEQUE)\b/.test(r.key)) return "cheques";
    return "other";
  };
  const by = new Map();
  for (const r of read.rows) {
    const g = groupOf(r);
    const x = by.get(g) || { group: g, name: READING_NAMES[g], rule: READING_RULES[g], direction: r.cents > 0 ? "in" : "out", cents: 0, payees: new Map() };
    x.cents += Math.abs(r.cents);
    x.payees.set(r.payee, (x.payees.get(r.payee) ?? 0) + Math.abs(r.cents));
    by.set(g, x);
  }
  const order = Object.keys(READING_NAMES);
  return [...by.values()].sort((a, b) => order.indexOf(a.group) - order.indexOf(b.group)).map((x) => ({
    ...x, perMonthCents: Math.round(x.cents / Math.max(1, read.months)),
    payees: [...x.payees].sort((a, b) => b[1] - a[1]).slice(0, 4).map(([payee, cents]) => ({ payee, cents })),
  }));
}

// ------------------------------------------------------------------------ the trade --
/** The trade, from what the invoices name, so an example fits it. */
const TRADES = [
  ["lawn", /\b(?:MOW\w*|LAWN|LANDSCAP\w*|IRRIGATION|FERTILI\w*|SOD|MULCH|AERATION|HEDGE)\b/, "a spring cleanup, an aeration or mulch booked for a date", "a set visit every week or two, or a seasonal round"],
  ["pool", /\b(?:POOL|SPA|CHLORINE|FILTER CLEAN|PUMP)\b/, "an opening, a filter clean or an equipment check booked for a date", "a set weekly service at a set price"],
  ["pest", /\b(?:PEST|TERMITE|ROACH|RODENT|MOSQUITO|ANT|BED BUG|WILDLIFE)\b/, "a perimeter treatment or an inspection booked for a date", "a quarterly treatment at a set price"],
  ["cleaning", /\b(?:CLEAN\w*|MAID|MOVE OUT|MOVE IN|DEEP CLEAN|JANITORIAL)\b/, "a deep clean or a move-out clean booked for a date", "a set clean every week or two"],
  ["garage door", /\b(?:GARAGE|SPRING|OPENER|TORSION|SECTION|DOOR)\b/, "a tune-up or an opener upgrade booked for a date", "a yearly tune-up and safety check at a set price"],
  ["roofing", /\b(?:ROOF\w*|SHINGLE|GUTTER|FLASHING)\b/, "an inspection or gutter work booked for a date", "a yearly roof inspection at a set price"],
  ["electrical", /\b(?:PANEL|BREAKER|OUTLET|WIRING|EV CHARGER|ELECTRIC\w*|SURGE|GENERATOR)\b/, "a panel upgrade, a surge protector or a safety inspection booked for a date", "a yearly safety inspection at a set price"],
  ["plumbing", /\b(?:DRAIN|PIPE|WATER HEATER|TOILET|FAUCET|SEWER|LEAK|PLUMB\w*|REPIPE)\b/, "a water heater flush, a drain clean or a camera inspection booked for a date", "a yearly water heater flush and inspection at a set price"],
  ["HVAC", /\b(?:AC|A C|FURNACE|HVAC|HEAT PUMP|DUCT\w*|CONDENSER|COIL|TUNE UP|TUNEUP|REFRIGERANT)\b/, "a tune-up or a replacement booked for a date", "a tune-up each spring and fall at a set price"],
  ["painting", /\b(?:PAINT\w*|REPAINT|PRIMER|STAIN\w*|CABINET REFINISH\w*|DRYWALL|COLOR CONSULT\w*)\b/, "a cabinet refinish, an interior room or a deck stain booked for a winter date", "a touch-up visit or a deck stain every year at a set price"],
];
export function tradeOf(inv) {
  if (!inv?.rows?.length) return null;
  const score = TRADES.map(([name, rx, slow, standing]) => ({ name, slow, standing, n: inv.rows.filter((r) => rx.test(bank.jobKey(r.description))).length }));
  const best = score.sort((a, b) => b.n - a.n)[0];
  return best.n >= Math.max(3, inv.rows.length * 0.2) ? best : null;
}

// ------------------------------------------------------------------- run --
/** What a figure that is not read straight off the files rests on. */
const RESTS_ON = {
  payroll_per_dollar: "an estimate that rests on how your statement was read: who is payroll and who is a supplier, in the table above",
  weekend_price: "arithmetic for sizing, not money found: some customers will wait for Monday",
  lead_cost: "an estimate that rests on the jobs you say each service sends",
};
const usdWords = (u, isEst) => {
  if (!u) return "";
  const v = (x) => `${isEst ? "about " : ""}${money(Math.round(x * 100))}`;
  return u.per === "once" ? `up to ${v(u.high)}, once` : u.per === "span" ? `up to ${v(u.high)} ${u.span}` : `up to ${v(u.high)} a year`;
};
/** The statement with the payees the owner names as wages read as payroll (techs paid by Zelle or cheque). */
export function withPayroll(read, names) {
  const list = (names ?? []).map((g) => String(g).toUpperCase().trim()).filter(Boolean);
  if (!read || !list.length) return read;
  const hit = (r) => list.some((g) => r.key.includes(g) || String(r.description ?? "").toUpperCase().includes(g));
  const nameOf = (r) => list.find((g) => r.key.includes(g) || String(r.description ?? "").toUpperCase().includes(g));
  return { ...read, rows: read.rows.map((r) => (r.cents < 0 && !r.transfer && hit(r) ? { ...r, payroll: true, payKey: nameOf(r) } : r)) };
}
/**
 * Every check on the files given. Each check lands in exactly one of found, facts, quiet or cannot, so
 * the owner sees every check: what it found, the number it gives, that it ran clean, or what it needs.
 */
export function runChecks({ statement = null, invoices = null, customers = null, given = {} } = {}) {
  const found = [], facts = [], quiet = [], cannot = [];
  given = { ...given, holder: holderOf(statement) };
  const wages = wagesOf(statement, given);
  statement = wages.read;
  given = { ...given, autoWages: wages.auto };
  const trade = tradeOf(invoices) ?? (customers?.read ? tradeOf({ rows: customers.read.rows.map((r) => ({ description: r.job ?? "" })) }) : null);
  const put = (id, r) => {
    if (!r) return;
    const base = { id, title: TITLES[id], idea: IDEAS[id] };
    if (r.cannot) cannot.push({ ...base, needs: r.cannot });
    else if (r.quiet) quiet.push({ ...base, looked_for: r.quiet });
    else {
      for (const f of [r.found].flat().filter(Boolean)) found.push({ ...base, ...f });
      // a lead service the owner named is one
      if (r.fact) facts.push({ ...base, ...r.fact });
    }
  };
  const need = (id, what) => cannot.push({ id, title: TITLES[id], idea: IDEAS[id], needs: what });

  let twice = new Set();
  if (statement) {
    const d = doublePaid(statement, given);
    if (d.length) put("double_paid", { found: d.slice(0, 8) });
    else put("double_paid", { quiet: "no named payee was paid the same amount twice within 5 days (20 for $1,000 or more); payroll, loans, lead services, cheques and transfers with no payee's name are not checked" });
    // the second of each payment made twice is not a month's materials: it is counted once, in paid twice
    twice = new Set(d.map((x) => x.lines[1]));
    put("payroll_per_dollar", payrollPerDollar(statement, given, invoices, twice));
    put("lead_cost", leadCost(statement, invoices, given));
    // a bill stepping up, or two tools both still billed, takes two months of statement to see
    put("bills_rose", statement.days < 60 ? { cannot: "a bank statement of 2 months or more: a monthly bill shows once in a shorter one" } : billsRose(statement));
    put("two_tools", statement.days < 60 ? { cannot: "a bank statement of 2 months or more: a monthly bill shows once in a shorter one" } : twoTools(statement));
  } else for (const id of ["double_paid", "payroll_per_dollar", "lead_cost", "bills_rose", "two_tools"]) need(id, "a bank statement");

  if (statement && invoices) put("overhead_per_job", overheadPerJob(statement, invoices, given));
  else need("overhead_per_job", !statement && !invoices ? "a bank statement and the invoices" : !statement ? "a bank statement" : "the invoices");

  if (invoices) {
    put("one_price", onePrice(invoices, customers?.read ?? null));
    put("weekend_price", weekendPrice(invoices));
    put("credits_given", creditsGiven(invoices));
    const sm = slowMonths(invoices, statement ? monthsOf(statement, given.materials, twice) : null, "your invoices", trade);
    // a short copy on file: the export with names, when passed, often holds more months
    put("slow_months", sm.cannot && customers?.read ? slowMonths(asInvoices(customers.read), statement ? monthsOf(statement, given.materials, twice) : null, "the export you passed", trade) : sm);
  } else for (const id of ["one_price", "weekend_price", "credits_given", "slow_months"]) need(id, "the invoices");

  if (customers?.error) for (const id of ["best_customers", "repeat_customers", "slow_payers"]) need(id, `an invoicing export it can read, one row per invoice with the customer's name (the one passed: ${customers.error})`);
  else if (customers?.read) {
    put("best_customers", bestCustomers(customers.read));
    put("repeat_customers", repeatCustomers(customers.read, customers.read.rows.length ? Math.max(1, (bank.dayOf(customers.read.last) - bank.dayOf(customers.read.first) + 1) / MONTH_DAYS) : 1, trade));
    put("slow_payers", customers.csv ? slowPayers(customers.csv, customers.read, trade) : { cannot: "the export's text" });
  } else for (const id of ["best_customers", "repeat_customers", "slow_payers"]) need(id, "the invoicing export with the customer's name on each invoice");

  // the same invoices in two findings: said, so the two figures are never added
  const we = found.find((f) => f.id === "weekend_price");
  const both = we ? we.lines.filter((n) => found.some((f) => f.id === "one_price" && f.lines.includes(n))) : [];
  if (both.length) we.note = `${we.note} ${plural(both.length, "of these jobs is", "of these jobs are")} also in one price per job's figure: the two overlap, so do not add them.`;
  // money found is only what is read off the files: a payment made twice, prices on the invoices, credits given back.
  // A figure that rests on how the statement was read (who is payroll, what is fixed) or on a yardstick (10% on the
  // weekend jobs, the jobs a lead service sends) is worth knowing, said with what it rests on, never ranked as found
  for (const f of found.filter((x) => RESTS_ON[x.id])) {
    found.splice(found.indexOf(f), 1);
    facts.push({ ...f, rests_on: RESTS_ON[f.id], what: `${f.what} (${usdWords(f.usd, f.estimate)}; ${RESTS_ON[f.id]}.)` });
  }
  // a one-off counts once, a year's figure once: ranked by the most each could bring in the next 12 months
  // the firmest first: a payment made twice, a bill that rose and what was given back are read off the files; a floor
  // on the prices is what the invoices would have brought, a what-if
  const FIRM = { double_paid: 0, bills_rose: 0, two_tools: 0, credits_given: 1, one_price: 2 };
  found.sort((a, b) => (FIRM[a.id] ?? 3) - (FIRM[b.id] ?? 3) || (b.usd?.high ?? 0) - (a.usd?.high ?? 0));
  // a correction that matched no line on the statement is said, never dropped
  const hit = (g, r) => r.key.includes(String(g).toUpperCase()) || String(r.description ?? "").toUpperCase().includes(String(g).toUpperCase());
  const unmatched = (given.named ?? []).filter((g) => statement && !statement.rows.some((r) => hit(g, r)));
  // a card bill pays for many things at once: a correction on it cannot say which part was what, and is said so
  const cardOnly = (given.named ?? []).filter((g) => statement && statement.rows.some((r) => hit(g, r)) && statement.rows.filter((r) => hit(g, r)).every((r) => r.cardBill || r.transfer));
  return { found, facts, quiet, cannot, reading: statementReading(statement, given), trade: trade?.name ?? null, unmatched, cardOnly };
}
